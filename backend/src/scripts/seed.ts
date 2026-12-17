import argon2 from 'argon2';
import { connectDB, disconnectDB } from '../config/db';
import { User } from '../models/User';
import { Customer } from '../models/Customer';
import { Settings } from '../models/Settings';
import { Counter } from '../models/Counter';
import { Product } from '../models/Product';
import { runCatalogueImport } from './importCatalogue';

export async function seedDatabase() {
  await Settings.findOneAndUpdate(
    { key: 'GLOBAL' },
    {
      $setOnInsert: {
        key: 'GLOBAL',
        companyName: 'Amba Plastolite',
        tagline: 'Wide Array of High Quality HDPE Bottles',
        pricingVisibility: 'HIDDEN',
        sessionLifetimeDays: 90,
      },
    },
    { upsert: true }
  );

  const catRes = await runCatalogueImport();

  // Admin account
  const adminPasswordHash = await argon2.hash('AmbaAdmin@2026', { type: argon2.argon2id });
  await User.findOneAndUpdate(
    { identifier: 'admin' },
    {
      $set: {
        identifier: 'admin',
        name: 'Amba Administrator',
        email: 'ambaplasto@gmail.com',
        mobile: '9826068066',
        passwordHash: adminPasswordHash,
        role: 'ADMIN',
        permissions: ['*'],
        isActive: true,
      },
    },
    { upsert: true }
  );

  // Production Staff account
  const prodPasswordHash = await argon2.hash('AmbaProd@2026', { type: argon2.argon2id });
  await User.findOneAndUpdate(
    { identifier: 'production' },
    {
      $set: {
        identifier: 'production',
        name: 'Palda Plant Supervisor',
        mobile: '9826068067',
        passwordHash: prodPasswordHash,
        role: 'PRODUCTION',
        permissions: ['production:read', 'production:write'],
        isActive: true,
      },
    },
    { upsert: true }
  );

  // Sample B2B Customer 1 (Madhya Pradesh - cannot order Star/Octa)
  const custPass1 = await argon2.hash('Customer@123', { type: argon2.argon2id });
  const c1 = await Customer.findOneAndUpdate(
    { customerCode: 'CUST-0001' },
    {
      $set: {
        customerCode: 'CUST-0001',
        contactName: 'Rajesh Patidar',
        companyName: 'Malwa Agro Sciences Pvt Ltd',
        mobile: '9826011111',
        billingAddress: 'Plot 42, Sanwer Road Industrial Area',
        deliveryAddress: 'Plot 42, Sanwer Road Industrial Area',
        city: 'Indore',
        state: 'Madhya Pradesh',
        gstNumber: '23AABCM1234A1Z5',
        status: 'ACTIVE',
        pricingMode: 'INHERIT',
      },
    },
    { new: true, upsert: true }
  );
  const u1 = await User.findOneAndUpdate(
    { identifier: 'CUST-0001' },
    {
      $set: {
        identifier: 'CUST-0001',
        name: c1.contactName,
        mobile: c1.mobile,
        passwordHash: custPass1,
        role: 'CUSTOMER',
        permissions: ['catalogue:read', 'orders:create'],
        customerId: c1._id,
        isActive: true,
      },
    },
    { new: true, upsert: true }
  );
  c1.userId = u1._id;
  await c1.save();

  // Sample B2B Customer 2 (Maharashtra - outside M.P., eligible for Star & Octa)
  const c2 = await Customer.findOneAndUpdate(
    { customerCode: 'CUST-0002' },
    {
      $set: {
        customerCode: 'CUST-0002',
        contactName: 'Suresh Deshmukh',
        companyName: 'Sahyadri Crop Care',
        mobile: '9826022222',
        billingAddress: 'MIDC Chakan Phase II, Plot 18',
        deliveryAddress: 'MIDC Chakan Phase II, Plot 18',
        city: 'Pune',
        state: 'Maharashtra',
        gstNumber: '27AADCS5678B1Z2',
        status: 'ACTIVE',
        pricingMode: 'CATALOGUE',
      },
    },
    { new: true, upsert: true }
  );
  const u2 = await User.findOneAndUpdate(
    { identifier: 'CUST-0002' },
    {
      $set: {
        identifier: 'CUST-0002',
        name: c2.contactName,
        mobile: c2.mobile,
        passwordHash: custPass1,
        role: 'CUSTOMER',
        permissions: ['catalogue:read', 'orders:create'],
        customerId: c2._id,
        isActive: true,
      },
    },
    { new: true, upsert: true }
  );
  c2.userId = u2._id;
  await c2.save();

  await Counter.findOneAndUpdate(
    { key: 'CUSTOMER_CODE' },
    { $max: { seq: 2 } },
    { upsert: true }
  );

  return {
    productsImported: catRes.importedCount,
    accounts: [
      { role: 'ADMIN', identifier: 'admin', password: 'AmbaAdmin@2026' },
      { role: 'PRODUCTION', identifier: 'production', password: 'AmbaProd@2026' },
      { role: 'CUSTOMER (M.P.)', identifier: 'CUST-0001 / 9826011111', password: 'Customer@123' },
      { role: 'CUSTOMER (Out of M.P.)', identifier: 'CUST-0002 / 9826022222', password: 'Customer@123' },
    ],
  };
}

let autoSeedPromise: Promise<void> | null = null;
let verifiedNonEmpty = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (verifiedNonEmpty) return;

  if (!autoSeedPromise) {
    autoSeedPromise = (async () => {
      const [userCount, productCount] = await Promise.all([
        User.estimatedDocumentCount(),
        Product.estimatedDocumentCount(),
      ]);

      if (userCount === 0) {
        await seedDatabase();
      } else if (productCount === 0) {
        await runCatalogueImport();
      }
      verifiedNonEmpty = true;
    })().catch((err) => {
      autoSeedPromise = null;
      throw err;
    });
  }

  await autoSeedPromise;
}

if (require.main === module) {
  connectDB()
    .then(async () => {
      const result = await seedDatabase();
      console.log('[Seed Completed]', JSON.stringify(result, null, 2));
      await disconnectDB();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}
