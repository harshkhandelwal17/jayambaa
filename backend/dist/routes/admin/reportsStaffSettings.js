"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const argon2_1 = __importDefault(require("argon2"));
const zod_1 = require("zod");
const Order_1 = require("../../models/Order");
const User_1 = require("../../models/User");
const Settings_1 = require("../../models/Settings");
const Notification_1 = require("../../models/Notification");
const AuditLog_1 = require("../../models/AuditLog");
const ProductionJob_1 = require("../../models/ProductionJob");
const errorAndValidation_1 = require("../../middleware/errorAndValidation");
const auth_1 = require("../../middleware/auth");
const mediaService_1 = require("../../services/mediaService");
const auditService_1 = require("../../services/auditService");
const errors_1 = require("../../utils/errors");
const router = (0, express_1.Router)();
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
// Media Upload (Cloudinary / Local)
router.get('/media/config', (_req, res) => {
    res.json({
        success: true,
        cloudinaryConfigured: (0, mediaService_1.isCloudinaryConfigured)(),
    });
});
router.get('/media/signature', (0, auth_1.requirePermission)('catalogue:write'), (req, res, next) => {
    try {
        const sig = (0, mediaService_1.getCloudinarySignature)(req.query.folder || undefined);
        res.json({ success: true, ...sig });
    }
    catch (err) {
        next(err);
    }
});
router.post('/media/upload', upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file)
            throw new errors_1.AppError('No image file provided', 400, 'NO_FILE');
        const asset = await (0, mediaService_1.uploadImageAsset)({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
            entityType: req.body?.entityType,
            entityId: req.body?.entityId,
            uploadedBy: req.auth.user._id.toString(),
        });
        res.status(201).json({ success: true, asset });
    }
    catch (err) {
        next(err);
    }
});
// Operational Reports
router.get('/reports', async (req, res, next) => {
    try {
        const { dateFrom, dateTo } = req.query;
        const match = { status: { $ne: 'CANCELLED' } };
        if (dateFrom || dateTo) {
            const createdAt = {};
            if (dateFrom)
                createdAt.$gte = new Date(dateFrom);
            if (dateTo) {
                const end = new Date(dateTo);
                end.setHours(23, 59, 59, 999);
                createdAt.$lte = end;
            }
            match.createdAt = createdAt;
        }
        const [dailyOrders, customerWise, productWise, capacityWise, capColourWise, accessoryWise, pendingOrders, productionCompletion, frequentConfigs,] = await Promise.all([
            Order_1.Order.aggregate([
                { $match: match },
                {
                    $group: {
                        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                        orders: { $sum: 1 },
                        pieces: { $sum: '$totalQuantityPieces' },
                    },
                },
                { $sort: { _id: -1 } },
                { $limit: 30 },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                {
                    $group: {
                        _id: '$customerSnapshot.customerCode',
                        companyName: { $first: '$customerSnapshot.companyName' },
                        orders: { $sum: 1 },
                        pieces: { $sum: '$totalQuantityPieces' },
                    },
                },
                { $sort: { pieces: -1 } },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                { $unwind: '$items' },
                {
                    $group: {
                        _id: '$items.productName',
                        modelCode: { $first: '$items.modelCode' },
                        pieces: { $sum: '$items.quantityPieces' },
                        lines: { $sum: 1 },
                    },
                },
                { $sort: { pieces: -1 } },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                { $unwind: '$items' },
                {
                    $group: {
                        _id: '$items.capacityLabel',
                        pieces: { $sum: '$items.quantityPieces' },
                    },
                },
                { $sort: { pieces: -1 } },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                { $unwind: '$items' },
                { $match: { 'items.capRequired': true } },
                {
                    $group: {
                        _id: '$items.capColourName',
                        pieces: { $sum: '$items.quantityPieces' },
                    },
                },
                { $sort: { pieces: -1 } },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                { $unwind: '$items' },
                { $unwind: '$items.accessories' },
                {
                    $group: {
                        _id: '$items.accessories.label',
                        quantity: { $sum: '$items.accessories.quantity' },
                    },
                },
                { $sort: { quantity: -1 } },
            ]),
            Order_1.Order.find({ status: { $nin: ['COMPLETED', 'CANCELLED'] } })
                .select('orderNumber customerSnapshot.companyName status totalQuantityPieces priority createdAt')
                .sort({ createdAt: -1 })
                .limit(50)
                .lean(),
            ProductionJob_1.ProductionJob.aggregate([
                { $match: { superseded: false } },
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            Order_1.Order.aggregate([
                { $match: match },
                { $unwind: '$items' },
                {
                    $group: {
                        _id: {
                            product: '$items.productName',
                            capacity: '$items.capacityLabel',
                            body: '$items.bodyColour',
                            cap: '$items.capColourName',
                        },
                        orders: { $sum: 1 },
                        pieces: { $sum: '$items.quantityPieces' },
                    },
                },
                { $sort: { orders: -1 } },
                { $limit: 15 },
            ]),
        ]);
        res.json({
            success: true,
            reports: {
                dailyOrders,
                customerWise,
                productWise,
                capacityWise,
                capColourWise,
                accessoryWise,
                pendingOrders,
                productionCompletion,
                frequentConfigs,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
// Staff management
router.get('/staff', async (_req, res, next) => {
    try {
        const staff = await User_1.User.find({ role: { $in: ['ADMIN', 'PRODUCTION'] } })
            .sort({ createdAt: -1 })
            .lean();
        res.json({ success: true, staff });
    }
    catch (err) {
        next(err);
    }
});
router.post('/staff', (0, auth_1.requirePermission)('staff:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({
    identifier: zod_1.z.string().trim().min(3),
    name: zod_1.z.string().trim().min(2),
    mobile: zod_1.z.string().trim().optional(),
    email: zod_1.z.string().email().optional(),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(['ADMIN', 'PRODUCTION']),
    permissions: zod_1.z.array(zod_1.z.string()).default([]),
})), async (req, res, next) => {
    try {
        const passwordHash = await argon2_1.default.hash(req.body.password, { type: argon2_1.default.argon2id });
        const user = await User_1.User.create({
            identifier: req.body.identifier,
            name: req.body.name,
            mobile: req.body.mobile,
            email: req.body.email,
            passwordHash,
            role: req.body.role,
            permissions: req.body.permissions,
            isActive: true,
        });
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'STAFF_CREATED',
            entityType: 'User',
            entityId: user._id.toString(),
            metadata: { role: user.role, identifier: user.identifier },
        });
        res.status(201).json({ success: true, user });
    }
    catch (err) {
        next(err);
    }
});
router.put('/staff/:id', (0, auth_1.requirePermission)('staff:write'), async (req, res, next) => {
    try {
        const update = {};
        if (req.body.name)
            update.name = req.body.name;
        if (req.body.role)
            update.role = req.body.role;
        if (Array.isArray(req.body.permissions))
            update.permissions = req.body.permissions;
        if (typeof req.body.isActive === 'boolean')
            update.isActive = req.body.isActive;
        if (req.body.newPassword) {
            update.passwordHash = await argon2_1.default.hash(req.body.newPassword, { type: argon2_1.default.argon2id });
            update.passwordChangedAt = new Date();
        }
        const user = await User_1.User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
        if (!user)
            throw new errors_1.AppError('Staff user not found', 404, 'NOT_FOUND');
        if (req.body.isActive === false || req.body.newPassword) {
            await (0, auth_1.revokeAllUserSessions)(user._id.toString());
        }
        res.json({ success: true, user });
    }
    catch (err) {
        next(err);
    }
});
// Settings, Notifications, Audit Logs
router.get('/settings', async (_req, res, next) => {
    try {
        const existing = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
        const settings = existing || (await Settings_1.Settings.create({ key: 'GLOBAL' })).toObject();
        res.json({ success: true, settings });
    }
    catch (err) {
        next(err);
    }
});
router.put('/settings', (0, auth_1.requirePermission)('settings:write'), async (req, res, next) => {
    try {
        const settings = await Settings_1.Settings.findOneAndUpdate({ key: 'GLOBAL' }, { $set: req.body }, { new: true, upsert: true });
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'SETTINGS_UPDATED',
            entityType: 'Settings',
            entityId: settings._id.toString(),
        });
        res.json({ success: true, settings });
    }
    catch (err) {
        next(err);
    }
});
router.get('/notifications', async (_req, res, next) => {
    try {
        const notifications = await Notification_1.Notification.find({ targetRole: 'ADMIN' }).sort({ createdAt: -1 }).limit(40).lean();
        res.json({ success: true, notifications });
    }
    catch (err) {
        next(err);
    }
});
router.post('/notifications/read-all', async (_req, res, next) => {
    try {
        await Notification_1.Notification.updateMany({ targetRole: 'ADMIN', isRead: false }, { $set: { isRead: true } });
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
router.get('/audit-logs', async (_req, res, next) => {
    try {
        const logs = await AuditLog_1.AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
        res.json({ success: true, logs });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=reportsStaffSettings.js.map