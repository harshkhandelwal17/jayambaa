import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db';
import { createApp } from '../src/app';
import { seedDatabase } from '../src/scripts/seed';
import { Product } from '../src/models/Product';
import { CapColour } from '../src/models/CapColour';

let mongodProc: ChildProcess | null = null;
const testDbDir = `/tmp/amba_vitest_db_${process.pid}`;
const testPort = 27199;
let app: ReturnType<typeof createApp>;

function waitForPortOrReady(proc: ChildProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('mongod startup timeout')), 15000);
    proc.stdout?.on('data', (chunk) => {
      if (chunk.toString().includes('Waiting for connections')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    proc.stderr?.on('data', (chunk) => {
      const s = chunk.toString();
      if (s.includes('Waiting for connections')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timeout);
      if (code !== 0) reject(new Error(`mongod exited with code ${code}`));
    });
  });
}

function extractCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

beforeAll(async () => {
  fs.mkdirSync(testDbDir, { recursive: true });
  mongodProc = spawn('mongod', ['--dbpath', testDbDir, '--port', String(testPort), '--bind_ip', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForPortOrReady(mongodProc);
  await connectDB(`mongodb://127.0.0.1:${testPort}/amba_plastolite_test`);
  await mongoose.connection.dropDatabase();
  await seedDatabase();
  app = createApp();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await disconnectDB();
  if (mongodProc && mongodProc.exitCode === null) {
    await new Promise<void>((resolve) => {
      mongodProc!.once('exit', () => resolve());
      mongodProc!.kill('SIGTERM');
      setTimeout(resolve, 3000);
    });
  }
  fs.rmSync(path.resolve(testDbDir), { recursive: true, force: true });
});

describe('Amba Plastolite B2B API Integration Suite', () => {
  it('supports login, refresh rotation, and blocks disabled accounts', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CUST-0001', password: 'Customer@123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('CUSTOMER');
    const cookies = extractCookies(loginRes);
    expect(cookies.some((c) => c.startsWith('apl_access='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('apl_refresh='))).toBe(true);

    // Refresh rotates token
    const refreshRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(refreshRes.status).toBe(200);
    const rotatedCookies = extractCookies(refreshRes);
    expect(rotatedCookies.some((c) => c.startsWith('apl_refresh='))).toBe(true);

    // Replay of old refresh cookie triggers revocation
    const replayRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(replayRes.status).toBe(401);
  });

  it('enforces regional out-of-MP restrictions and customer isolation', async () => {
    // M.P. customer (CUST-0001) cannot access Star
    const mpLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9826011111', password: 'Customer@123' });
    const mpCookies = extractCookies(mpLogin);

    const starBlocked = await request(app).get('/api/v1/catalogue/products/star').set('Cookie', mpCookies);
    expect(starBlocked.status).toBe(403);

    // Customer cannot access admin routes
    const adminForbidden = await request(app).get('/api/v1/admin/orders').set('Cookie', mpCookies);
    expect(adminForbidden.status).toBe(403);

    // Out-of-MP customer (CUST-0002, Pune) CAN access Star
    const mhLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CUST-0002', password: 'Customer@123' });
    const mhCookies = extractCookies(mhLogin);

    const starAllowed = await request(app).get('/api/v1/catalogue/products/star').set('Cookie', mhCookies);
    expect(starAllowed.status).toBe(200);
    expect(starAllowed.body.product.name).toBe('Star');
  });

  it('validates cap removal, accessory compatibility, and packing quantities', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CUST-0001', password: 'Customer@123' });
    const cookies = extractCookies(login);

    const flair = await Product.findOne({ slug: 'flair-regular' }).lean();
    const nutra = await Product.findOne({ slug: 'nutra-box' }).lean();
    const capCol = await CapColour.findOne({ code: 'D_BLUE' }).lean();

    expect(flair).toBeTruthy();
    expect(nutra).toBeTruthy();
    expect(capCol).toBeTruthy();

    // Invalid quantity returns nearest valid suggestions
    const badQty = await request(app)
      .post('/api/v1/catalogue/validate-config')
      .set('Cookie', cookies)
      .send({
        productId: flair!._id.toString(),
        variantKey: '1000-ml-White',
        capRequired: true,
        capColourId: capCol!._id.toString(),
        quantityMode: 'PIECES',
        quantityValue: 300,
      });
    expect(badQty.status).toBe(400);
    expect(badQty.body.details.nearestLower).toBe(250);
    expect(badQty.body.details.nearestUpper).toBe(500);

    // Powder box cap is mandatory (cannot remove)
    const badCapRemove = await request(app)
      .post('/api/v1/catalogue/validate-config')
      .set('Cookie', cookies)
      .send({
        productId: nutra!._id.toString(),
        variantKey: '1-kg-White-WithDom',
        capRequired: false,
        quantityMode: 'PIECES',
        quantityValue: 150,
      });
    expect(badCapRemove.status).toBe(400);
    expect(badCapRemove.body.code).toBe('CAP_MANDATORY');

    // Incompatible accessory rejected
    const badAcc = await request(app)
      .post('/api/v1/catalogue/validate-config')
      .set('Cookie', cookies)
      .send({
        productId: flair!._id.toString(),
        variantKey: '1000-ml-White',
        capRequired: true,
        capColourId: capCol!._id.toString(),
        selectedAccessories: [{ code: 'SPOON' }],
        quantityMode: 'PIECES',
        quantityValue: 250,
      });
    expect(badAcc.status).toBe(400);
    expect(badAcc.body.code).toBe('INCOMPATIBLE_ACCESSORY');
  });

  it('executes full order -> idempotency -> admin edit/concurrency -> production release -> supersede -> PDF flow', async () => {
    const cust1Login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CUST-0001', password: 'Customer@123' });
    const cust1Cookies = extractCookies(cust1Login);

    const cust2Login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CUST-0002', password: 'Customer@123' });
    const cust2Cookies = extractCookies(cust2Login);

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin', password: 'AmbaAdmin@2026' });
    const adminCookies = extractCookies(adminLogin);

    const prodLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'production', password: 'AmbaProd@2026' });
    const prodCookies = extractCookies(prodLogin);

    const flair = await Product.findOne({ slug: 'flair-regular' }).lean();
    const capCol = await CapColour.findOne({ code: 'D_GREEN' }).lean();

    // Add to draft (persists on server)
    const addDraft = await request(app)
      .post('/api/v1/draft/items')
      .set('Cookie', cust1Cookies)
      .send({
        productId: flair!._id.toString(),
        variantKey: '1000-ml-White',
        capRequired: true,
        capColourId: capCol!._id.toString(),
        selectedAccessories: [{ code: 'MEASUREMENT_CAP' }],
        quantityMode: 'PACKS',
        quantityValue: 2,
      });
    expect(addDraft.status).toBe(200);
    expect(addDraft.body.addedLine.quantityPieces).toBe(500);

    // Submit order with Idempotency-Key
    const idemKey = 'idem-test-001';
    const submit1 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cust1Cookies)
      .set('Idempotency-Key', idemKey)
      .send({ customerNote: 'Urgent dispatch' });
    expect(submit1.status).toBe(201);
    const orderId = submit1.body.order._id;

    // Duplicate retry returns same order without creating a second one
    const submit2 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cust1Cookies)
      .set('Idempotency-Key', idemKey)
      .send({ customerNote: 'Urgent dispatch' });
    expect(submit2.status).toBe(200);
    expect(submit2.body.deduplicated).toBe(true);
    expect(submit2.body.order._id).toBe(orderId);

    // Customer 2 isolation: cannot view Customer 1's order
    const isolated = await request(app).get(`/api/v1/orders/${orderId}`).set('Cookie', cust2Cookies);
    expect(isolated.status).toBe(404);

    // Cannot release to production before CONFIRMED
    const invalidRelease = await request(app)
      .post(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .send({ status: 'RELEASED_TO_PRODUCTION' });
    expect(invalidRelease.status).toBe(400);

    // Confirm then Release
    const confirmRes = await request(app)
      .post(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .send({ status: 'CONFIRMED' });
    expect(confirmRes.status).toBe(200);

    const releaseRes = await request(app)
      .post(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .send({ status: 'RELEASED_TO_PRODUCTION' });
    expect(releaseRes.status).toBe(200);

    // Optimistic concurrency conflict check (stale version = 1 instead of 3)
    const staleEdit = await request(app)
      .put(`/api/v1/admin/orders/${orderId}`)
      .set('Cookie', adminCookies)
      .send({
        version: 1,
        changeReason: 'Stale edit test',
        items: [
          {
            productId: flair!._id.toString(),
            variantKey: '1000-ml-White',
            capRequired: true,
            capColourId: capCol!._id.toString(),
            quantityMode: 'PIECES',
            quantityValue: 750,
          },
        ],
      });
    expect(staleEdit.status).toBe(409);

    // Valid post-release revision supersedes old production job and creates R2
    const currentOrder = await request(app).get(`/api/v1/admin/orders/${orderId}`).set('Cookie', adminCookies);
    const validEdit = await request(app)
      .put(`/api/v1/admin/orders/${orderId}`)
      .set('Cookie', adminCookies)
      .send({
        version: currentOrder.body.order.version,
        changeReason: 'Customer increased order to 750 pcs on call',
        productionInstructions: 'Pack in 250-pc bags',
        items: [
          {
            productId: flair!._id.toString(),
            variantKey: '1000-ml-White',
            capRequired: true,
            capColourId: capCol!._id.toString(),
            quantityMode: 'PIECES',
            quantityValue: 750,
          },
        ],
      });
    expect(validEdit.status).toBe(200);
    expect(validEdit.body.order.currentRevision).toBe(2);

    // Production staff sees latest R2 job unacknowledged
    const jobsRes = await request(app).get('/api/v1/production/jobs').set('Cookie', prodCookies);
    expect(jobsRes.status).toBe(200);
    const activeJob = jobsRes.body.jobs.find((j: { orderId: string }) => j.orderId === orderId);
    expect(activeJob.revisionNumber).toBe(2);
    expect(activeJob.superseded).toBe(false);
    expect(activeJob.acknowledgedAt).toBeUndefined();

    // Production acknowledges & marks complete
    const ackRes = await request(app)
      .post(`/api/v1/production/jobs/${activeJob._id}/acknowledge`)
      .set('Cookie', prodCookies);
    expect(ackRes.status).toBe(200);

    const doneRes = await request(app)
      .patch(`/api/v1/production/jobs/${activeJob._id}/progress`)
      .set('Cookie', prodCookies)
      .send({ status: 'COMPLETED' });
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.job.status).toBe('COMPLETED');

    // Generate PDFs (Customer Receipt & Production Job Sheet)
    const pdfRes = await request(app)
      .get(`/api/v1/production/jobs/${activeJob._id}/pdf`)
      .set('Cookie', prodCookies);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 4).toString()).toBe('%PDF');

    // Repeat order works and revalidates even if product gets archived
    const repeatOk = await request(app)
      .post(`/api/v1/orders/${orderId}/repeat`)
      .set('Cookie', cust1Cookies)
      .send({ replaceBasket: true });
    expect(repeatOk.status).toBe(200);
    expect(repeatOk.body.loadedCount).toBe(1);

    // Archive product -> repeat flags warning cleanly instead of failing silently
    await Product.updateOne({ _id: flair!._id }, { $set: { isArchived: true, isActive: false } });
    const repeatArchived = await request(app)
      .post(`/api/v1/orders/${orderId}/repeat`)
      .set('Cookie', cust1Cookies)
      .send({ replaceBasket: true });
    expect(repeatArchived.status).toBe(200);
    expect(repeatArchived.body.warnings.length).toBe(1);
    await Product.updateOne({ _id: flair!._id }, { $set: { isArchived: false, isActive: true } });

    // Disable customer account -> existing session immediately rejected
    await request(app)
      .put(`/api/v1/admin/customers/${cust1Login.body.user.customer._id}`)
      .set('Cookie', adminCookies)
      .send({ status: 'DISABLED' });
    const disabledCheck = await request(app).get('/api/v1/catalogue/products').set('Cookie', cust1Cookies);
    expect([401, 403]).toContain(disabledCheck.status);
  });
});
