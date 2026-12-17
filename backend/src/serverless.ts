import type { IncomingMessage, ServerResponse } from 'http';
import { connectDB } from './config/db';
import { createApp } from './app';

let cachedApp: ReturnType<typeof createApp> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await connectDB();
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return new Promise<void>((resolve) => {
    res.on('finish', resolve);
    res.on('close', resolve);
    cachedApp!(req as never, res as never);
  });
}
