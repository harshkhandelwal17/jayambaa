"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const emptyToUndefined = (schema) => zod_1.z.preprocess((val) => (typeof val === 'string' && val.trim() === '' ? undefined : val), schema);
const envSchema = zod_1.z.object({
    NODE_ENV: emptyToUndefined(zod_1.z.enum(['development', 'staging', 'production', 'test']).default('development')),
    PORT: emptyToUndefined(zod_1.z.coerce.number().default(5002)),
    APP_ORIGIN: emptyToUndefined(zod_1.z.string().default('http://localhost:5173,http://127.0.0.1:5173')),
    COOKIE_DOMAIN: zod_1.z.string().optional().default(''),
    MONGODB_URI: emptyToUndefined(zod_1.z.string().default('mongodb://127.0.0.1:27017/amba_plastolite')),
    JWT_ACCESS_SECRET: emptyToUndefined(zod_1.z.string().min(16).default('dev_access_secret_amba_plastolite_2026')),
    JWT_REFRESH_SECRET: emptyToUndefined(zod_1.z.string().min(16).default('dev_refresh_secret_amba_plastolite_2026')),
    ACCESS_TOKEN_TTL: emptyToUndefined(zod_1.z.string().default('15m')),
    REFRESH_TOKEN_TTL_DAYS: emptyToUndefined(zod_1.z.coerce.number().min(1).max(365).default(90)),
    COOKIE_SECURE: zod_1.z
        .string()
        .optional()
        .transform((v) => v === 'true'),
    MEDIA_PROVIDER: emptyToUndefined(zod_1.z.enum(['cloudinary', 's3', 'local']).default('local')),
    CLOUDINARY_CLOUD_NAME: zod_1.z.string().optional().default(''),
    CLOUDINARY_API_KEY: zod_1.z.string().optional().default(''),
    CLOUDINARY_API_SECRET: zod_1.z.string().optional().default(''),
    CLOUDINARY_FOLDER: zod_1.z.string().default('amba-plastolite'),
    S3_BUCKET: zod_1.z.string().optional().default(''),
    S3_REGION: zod_1.z.string().optional().default(''),
    S3_ENDPOINT: zod_1.z.string().optional().default(''),
    S3_ACCESS_KEY: zod_1.z.string().optional().default(''),
    S3_SECRET_KEY: zod_1.z.string().optional().default(''),
    WHATSAPP_ENABLED: zod_1.z
        .string()
        .optional()
        .transform((v) => v === 'true'),
    WHATSAPP_API_URL: zod_1.z.string().optional().default(''),
    WHATSAPP_ACCESS_TOKEN: zod_1.z.string().optional().default(''),
    WHATSAPP_PHONE_NUMBER_ID: zod_1.z.string().optional().default(''),
    ADMIN_WHATSAPP_NUMBER: zod_1.z.string().default('+919826068066'),
});
exports.env = envSchema.parse(process.env);
//# sourceMappingURL=env.js.map