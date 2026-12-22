import type { IncomingMessage, ServerResponse } from 'http';

let cachedApp: ((req: IncomingMessage, res: ServerResponse) => void) | null = null;
let bootError: Error | null = null;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (!cachedApp && !bootError) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('./app');
      cachedApp = mod.default || mod;
    } catch (err) {
      bootError = err as Error;
      console.error('[Vercel Boot Error]', bootError);
    }
  }

  if (bootError || !cachedApp) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        success: false,
        code: 'BACKEND_BOOT_ERROR',
        message: bootError?.message || 'Failed to initialize API',
      })
    );
    return;
  }

  return cachedApp(req, res);
}
