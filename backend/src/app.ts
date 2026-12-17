import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env';
import { connectDB } from './config/db';
import { sanitizeBodyMiddleware, errorHandler } from './middleware/errorAndValidation';
import authRoutes from './routes/authRoutes';
import catalogueRoutes from './routes/catalogueRoutes';
import draftRoutes from './routes/draftRoutes';
import orderRoutes from './routes/orderRoutes';
import templateRoutes from './routes/templateRoutes';
import adminRoutes from './routes/adminRoutes';
import productionRoutes from './routes/productionRoutes';
import openApiSpec from './routes/openApiSpec';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const origins = env.APP_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) {
    origins.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origins.includes(origin) || env.NODE_ENV === 'test') {
          return callback(null, true);
        }
        // Allow same-project Vercel preview domains safely
        if (process.env.VERCEL && origin.endsWith('.vercel.app')) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(sanitizeBodyMiddleware);

  // Serve local fallback uploaded assets and catalogue static assets if present
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));

  // Ensure MongoDB connection on serverless environments before hitting API routes
  app.use('/api/v1', async (req, _res, next) => {
    if (req.path === '/health' || mongoose.connection.readyState === 1) return next();
    try {
      await connectDB();
      return next();
    } catch (err) {
      return next(err);
    }
  });

  app.get('/', (_req, res) => {
    res.json({ success: true, service: 'amba-plastolite-api', health: '/api/v1/health' });
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, service: 'amba-plastolite-api', status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/catalogue', catalogueRoutes);
  app.use('/api/v1/draft', draftRoutes);
  app.use('/api/v1/orders', orderRoutes);
  app.use('/api/v1/templates', templateRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/production', productionRoutes);
  app.use('/api/v1', openApiSpec);

  app.use(errorHandler);
  return app;
}

export default createApp();
