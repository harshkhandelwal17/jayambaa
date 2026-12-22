import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const e2eDbDir = `/tmp/amba_e2e_db_${process.pid}`;
const BACKEND_PORT = '5055';
const FRONTEND_PORT = '5177';
const MONGO_PORT = '27197';
fs.mkdirSync(e2eDbDir, { recursive: true });

function startProc(cmd, args, opts = {}) {
  return spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

function waitForOutput(proc, marker, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for "${marker}". Output:\n${buffer}`)),
      timeoutMs
    );
    const check = (chunk) => {
      const s = chunk.toString();
      buffer += s;
      if (buffer.includes(marker)) {
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout?.on('data', check);
    proc.stderr?.on('data', check);
  });
}

async function main() {
  const procs = [];
  try {
    const mongod = startProc('mongod', ['--dbpath', e2eDbDir, '--port', MONGO_PORT, '--bind_ip', '127.0.0.1']);
    procs.push(mongod);
    await waitForOutput(mongod, 'Waiting for connections');

    const backendDir = path.resolve(process.cwd(), '../backend');
    const env = {
      ...process.env,
      MONGODB_URI: `mongodb://127.0.0.1:${MONGO_PORT}/amba_e2e`,
      PORT: BACKEND_PORT,
      APP_ORIGIN: `http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT}`,
      NODE_ENV: 'development',
    };

    // Seed E2E database
    await new Promise((resolve, reject) => {
      const seed = spawn('npm', ['run', 'seed'], { cwd: backendDir, env, stdio: 'inherit' });
      seed.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Seed exited ${code}`))));
    });

    // Start Backend
    const backend = startProc('node', ['dist/server.js'], { cwd: backendDir, env });
    backend.stderr?.on('data', (d) => process.stderr.write(`[BE-ERR] ${d}`));
    procs.push(backend);
    await waitForOutput(backend, `Running on port ${BACKEND_PORT}`);

    // Start Vite dev server
    const frontend = startProc('npx', ['vite', '--host', '127.0.0.1', '--port', FRONTEND_PORT], {
      cwd: process.cwd(),
      env: { ...process.env, VITE_API_TARGET: `http://127.0.0.1:${BACKEND_PORT}` },
    });
    procs.push(frontend);
    await waitForOutput(frontend, FRONTEND_PORT);

    // Run Playwright tests
    const pwExitCode = await new Promise((resolve) => {
      const pw = spawn('npx', ['playwright', 'test', '--reporter=list'], {
        stdio: 'inherit',
        cwd: process.cwd(),
        env: { ...process.env, PLAYWRIGHT_BASE_URL: `http://127.0.0.1:${FRONTEND_PORT}` },
      });
      pw.on('exit', (code) => resolve(code ?? 1));
    });

    process.exitCode = pwExitCode;
  } finally {
    for (const p of procs.reverse()) {
      if (p.exitCode === null) {
        await new Promise((resolve) => {
          p.once('exit', resolve);
          p.kill('SIGTERM');
          setTimeout(resolve, 3000);
        });
      }
    }
    try {
      fs.rmSync(e2eDbDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
