"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCloudinaryConfigured = isCloudinaryConfigured;
exports.uploadImageAsset = uploadImageAsset;
exports.getCloudinarySignature = getCloudinarySignature;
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
    let provider = 'mongodb';
    let assetId;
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
    // Persistent MongoDB storage fallback (works seamlessly on both Vercel & localhost without Cloudinary)
    const preId = new (await Promise.resolve().then(() => __importStar(require('mongoose')))).default.Types.ObjectId();
    assetId = preId.toString();
    url = `/api/v1/catalogue/media/${assetId}`;
    publicId = assetId;
    provider = 'mongodb';
    const asset = await MediaAsset_1.MediaAsset.create({
        _id: preId,
        url,
        publicId,
        provider,
        originalName: params.originalName,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        data: params.buffer,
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