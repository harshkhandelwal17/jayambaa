"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCloudinaryConfigured = isCloudinaryConfigured;
exports.uploadImageAsset = uploadImageAsset;
exports.getCloudinarySignature = getCloudinarySignature;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const cloudinary_1 = require("cloudinary");
const env_1 = require("../config/env");
const MediaAsset_1 = require("../models/MediaAsset");
const errors_1 = require("../utils/errors");
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
if (env_1.env.CLOUDINARY_CLOUD_NAME && env_1.env.CLOUDINARY_API_KEY && env_1.env.CLOUDINARY_API_SECRET) {
    cloudinary_1.v2.config({
        cloud_name: env_1.env.CLOUDINARY_CLOUD_NAME,
        api_key: env_1.env.CLOUDINARY_API_KEY,
        api_secret: env_1.env.CLOUDINARY_API_SECRET,
        secure: true,
    });
}
function isCloudinaryConfigured() {
    return Boolean(env_1.env.CLOUDINARY_CLOUD_NAME && env_1.env.CLOUDINARY_API_KEY && env_1.env.CLOUDINARY_API_SECRET);
}
async function uploadImageAsset(params) {
    if (!ALLOWED_MIME.has(params.mimeType)) {
        throw new errors_1.AppError('Only JPEG, PNG, WebP, and AVIF images are allowed', 400, 'INVALID_IMAGE_TYPE');
    }
    if (params.sizeBytes > 5 * 1024 * 1024) {
        throw new errors_1.AppError('Image size must not exceed 5 MB', 400, 'IMAGE_TOO_LARGE');
    }
    let url = '';
    let publicId = '';
    let provider = 'local';
    if (env_1.env.MEDIA_PROVIDER === 'cloudinary' && isCloudinaryConfigured()) {
        provider = 'cloudinary';
        const uploaded = await new Promise((resolve, reject) => {
            const stream = cloudinary_1.v2.uploader.upload_stream({
                folder: `${env_1.env.CLOUDINARY_FOLDER}/${params.entityType || 'general'}`,
                resource_type: 'image',
                format: 'webp',
                transformation: [{ quality: 'auto', fetch_format: 'auto' }],
            }, (error, result) => {
                if (error || !result)
                    return reject(error || new Error('Cloudinary upload failed'));
                resolve({ secure_url: result.secure_url, public_id: result.public_id });
            });
            stream.end(params.buffer);
        });
        url = uploaded.secure_url;
        publicId = uploaded.public_id;
    }
    else {
        if (process.env.VERCEL) {
            throw new errors_1.AppError('Cloudinary credentials are required for image uploads on Vercel. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel Environment Variables.', 400, 'MEDIA_NOT_CONFIGURED');
        }
        // Clean local fallback when Cloudinary credentials are not yet configured in local .env
        const uploadDir = path_1.default.resolve(process.cwd(), 'uploads');
        if (!fs_1.default.existsSync(uploadDir)) {
            fs_1.default.mkdirSync(uploadDir, { recursive: true });
        }
        const ext = path_1.default.extname(params.originalName) || '.webp';
        const fileName = `${Date.now()}-${crypto_1.default.randomBytes(6).toString('hex')}${ext}`;
        fs_1.default.writeFileSync(path_1.default.join(uploadDir, fileName), params.buffer);
        url = `/uploads/${fileName}`;
        publicId = fileName;
        provider = 'local';
    }
    const asset = await MediaAsset_1.MediaAsset.create({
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
function getCloudinarySignature(folder = env_1.env.CLOUDINARY_FOLDER) {
    if (!isCloudinaryConfigured()) {
        throw new errors_1.AppError('Cloudinary credentials are not configured in environment variables', 400, 'CLOUDINARY_NOT_CONFIGURED');
    }
    const timestamp = Math.round(Date.now() / 1000);
    const signature = cloudinary_1.v2.utils.api_sign_request({ timestamp, folder }, env_1.env.CLOUDINARY_API_SECRET);
    return {
        timestamp,
        signature,
        folder,
        cloudName: env_1.env.CLOUDINARY_CLOUD_NAME,
        apiKey: env_1.env.CLOUDINARY_API_KEY,
    };
}
//# sourceMappingURL=mediaService.js.map