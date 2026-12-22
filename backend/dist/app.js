"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const path_1 = __importDefault(require("path"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const mongoose_1 = __importDefault(require("mongoose"));
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const seed_1 = require("./scripts/seed");
const errorAndValidation_1 = require("./middleware/errorAndValidation");
const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const catalogueRoutes_1 = __importDefault(require("./routes/catalogueRoutes"));
const draftRoutes_1 = __importDefault(require("./routes/draftRoutes"));
const orderRoutes_1 = __importDefault(require("./routes/orderRoutes"));
const templateRoutes_1 = __importDefault(require("./routes/templateRoutes"));
const adminRoutes_1 = __importDefault(require("./routes/adminRoutes"));
const productionRoutes_1 = __importDefault(require("./routes/productionRoutes"));
const notificationRoutes_1 = __importDefault(require("./routes/notificationRoutes"));
const openApiSpec_1 = __importDefault(require("./routes/openApiSpec"));
function createApp() {
    const app = (0, express_1.default)();
    app.set('trust proxy', 1);
    app.use((0, helmet_1.default)({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    const origins = env_1.env.APP_ORIGIN.split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    if (process.env.VERCEL_URL) {
        origins.push(`https://${process.env.VERCEL_URL}`);
    }
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
        origins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
    }
    app.use((0, cors_1.default)({
        origin: (origin, callback) => {
            if (!origin || origins.includes(origin) || env_1.env.NODE_ENV === 'test') {
                return callback(null, true);
            }
            // Allow same-project Vercel preview domains safely
            if (process.env.VERCEL && origin.endsWith('.vercel.app')) {
                return callback(null, true);
            }
            return callback(new Error('Not allowed by CORS'));
        },
        credentials: true,
    }));
    app.use(express_1.default.json({ limit: '2mb' }));
    app.use(express_1.default.urlencoded({ extended: true, limit: '2mb' }));
    app.use((0, cookie_parser_1.default)());
    app.use(errorAndValidation_1.sanitizeBodyMiddleware);
    // Serve local fallback uploaded assets and catalogue static assets if present
    app.use('/uploads', express_1.default.static(path_1.default.resolve(process.cwd(), 'uploads')));
    app.use('/assets', express_1.default.static(path_1.default.resolve(process.cwd(), 'public/assets')));
    // Ensure MongoDB connection + auto-seed initial catalogue & accounts on fresh empty DB
    app.use('/api/v1', async (req, _res, next) => {
        if (req.path === '/health')
            return next();
        try {
            if (mongoose_1.default.connection.readyState !== 1) {
                await (0, db_1.connectDB)();
            }
            if (env_1.env.NODE_ENV !== 'test') {
                await (0, seed_1.ensureDatabaseSeeded)();
            }
            return next();
        }
        catch (err) {
            return next(err);
        }
    });
    app.get('/', (_req, res) => {
        res.json({ success: true, service: 'amba-plastolite-api', health: '/api/v1/health' });
    });
    app.get('/api/v1/health', async (_req, res) => {
        let dbStatus = 'disconnected';
        let dbError = '';
        try {
            await (0, db_1.connectDB)();
            if (env_1.env.NODE_ENV !== 'test') {
                await (0, seed_1.ensureDatabaseSeeded)();
            }
            dbStatus = 'connected';
        }
        catch (err) {
            dbStatus = 'error';
            dbError = err.message;
        }
        res.json({
            success: true,
            service: 'amba-plastolite-api',
            status: 'ok',
            dbStatus,
            ...(dbError ? { dbError } : {}),
            timestamp: new Date().toISOString(),
        });
    });
    app.use('/api/v1/auth', authRoutes_1.default);
    app.use('/api/v1/catalogue', catalogueRoutes_1.default);
    app.use('/api/v1/draft', draftRoutes_1.default);
    app.use('/api/v1/orders', orderRoutes_1.default);
    app.use('/api/v1/templates', templateRoutes_1.default);
    app.use('/api/v1/admin', adminRoutes_1.default);
    app.use('/api/v1/production', productionRoutes_1.default);
    app.use('/api/v1/notifications', notificationRoutes_1.default);
    app.use('/api/v1', openApiSpec_1.default);
    app.use(errorAndValidation_1.errorHandler);
    return app;
}
exports.default = createApp();
//# sourceMappingURL=app.js.map