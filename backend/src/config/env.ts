import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5002),
  APP_ORIGIN: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/amba_plastolite'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_amba_plastolite_2026'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_amba_plastolite_2026'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().min(1).max(365).default(90),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  MEDIA_PROVIDER: z.enum(['cloudinary', 's3', 'local']).default('local'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('amba-plastolite'),
  S3_BUCKET: z.string().optional().default(''),
  S3_REGION: z.string().optional().default(''),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_ACCESS_KEY: z.string().optional().default(''),
  S3_SECRET_KEY: z.string().optional().default(''),
  WHATSAPP_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  WHATSAPP_API_URL: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  ADMIN_WHATSAPP_NUMBER: z.string().default('+919826068066'),
});

export const env = envSchema.parse(process.env);
