import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { MediaAsset } from '../models/MediaAsset';
import { AppError } from '../utils/errors';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

export async function uploadImageAsset(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  entityType?: string;
  entityId?: string;
  uploadedBy?: string;
}) {
  if (!ALLOWED_MIME.has(params.mimeType)) {
    throw new AppError('Only JPEG, PNG, WebP, and AVIF images are allowed', 400, 'INVALID_IMAGE_TYPE');
  }
  if (params.sizeBytes > 5 * 1024 * 1024) {
    throw new AppError('Image size must not exceed 5 MB', 400, 'IMAGE_TOO_LARGE');
  }

  let url = '';
  let publicId = '';
  let provider: 'cloudinary' | 's3' | 'local' = 'local';

  if (env.MEDIA_PROVIDER === 'cloudinary' && isCloudinaryConfigured()) {
    provider = 'cloudinary';
    const uploaded = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${env.CLOUDINARY_FOLDER}/${params.entityType || 'general'}`,
          resource_type: 'image',
          format: 'webp',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (error, result) => {
          if (error || !result) return reject(error || new Error('Cloudinary upload failed'));
          resolve({ secure_url: result.secure_url, public_id: result.public_id });
        }
      );
      stream.end(params.buffer);
    });
    url = uploaded.secure_url;
    publicId = uploaded.public_id;
  } else {
    if (process.env.VERCEL) {
      throw new AppError(
        'Cloudinary credentials are required for image uploads on Vercel. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel Environment Variables.',
        400,
        'MEDIA_NOT_CONFIGURED'
      );
    }
    // Clean local fallback when Cloudinary credentials are not yet configured in local .env
    const uploadDir = path.resolve(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const ext = path.extname(params.originalName) || '.webp';
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(uploadDir, fileName), params.buffer);
    url = `/uploads/${fileName}`;
    publicId = fileName;
    provider = 'local';
  }

  const asset = await MediaAsset.create({
    url,
    publicId,
    provider,
    originalName: params.originalName,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    entityType: params.entityType,
    entityId: params.entityId,
    uploadedBy: params.uploadedBy,
  });

  return asset;
}

export function getCloudinarySignature(folder = env.CLOUDINARY_FOLDER) {
  if (!isCloudinaryConfigured()) {
    throw new AppError('Cloudinary credentials are not configured in environment variables', 400, 'CLOUDINARY_NOT_CONFIGURED');
  }
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, env.CLOUDINARY_API_SECRET);
  return {
    timestamp,
    signature,
    folder,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
  };
}
