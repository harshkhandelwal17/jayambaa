import type { IncomingMessage, ServerResponse } from 'http';

let cachedApp: ((req: IncomingMessage, res: ServerResponse) => void) | null = null;
let bootError: Error | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!cachedApp && !bootError) {
    try {
      const mod = await import('./app');
      cachedApp = (mod.default || mod) as (req: IncomingMessage, res: ServerResponse) => void;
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
        stack: bootError?.stack,
      })
    );
    return;
  }

  return new Promise<void>((resolve) => {
    res.on('finish', resolve);
    res.on('close', resolve);
    cachedApp!(req, res);
  });
}
