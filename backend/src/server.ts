import { connectDB } from './config/db';
import { env } from './config/env';
import { createApp } from './app';
export { default } from './index';

async function bootstrap() {
  await connectDB();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[Amba Plastolite API] Running on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
