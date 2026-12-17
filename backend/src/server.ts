import { connectDB } from './config/db';
import { env } from './config/env';
import { createApp } from './app';

async function bootstrap() {
  await connectDB();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[Amba Plastolite API] Running on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
