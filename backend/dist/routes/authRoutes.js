"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REFRESH_COOKIE_NAME = exports.ACCESS_COOKIE_NAME = void 0;
const express_1 = require("express");
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const argon2_1 = __importDefault(require("argon2"));
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const User_1 = require("../models/User");
const Customer_1 = require("../models/Customer");
const Session_1 = require("../models/Session");
const Settings_1 = require("../models/Settings");
const env_1 = require("../config/env");
const errors_1 = require("../utils/errors");
const errorAndValidation_1 = require("../middleware/errorAndValidation");
const auth_1 = require("../middleware/auth");
Object.defineProperty(exports, "ACCESS_COOKIE_NAME", { enumerable: true, get: function () { return auth_1.ACCESS_COOKIE_NAME; } });
Object.defineProperty(exports, "REFRESH_COOKIE_NAME", { enumerable: true, get: function () { return auth_1.REFRESH_COOKIE_NAME; } });
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
const loginLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, code: 'RATE_LIMITED', message: 'Too many login attempts. Please wait 15 minutes.' },
});
const loginSchema = zod_1.z.object({
    identifier: zod_1.z.string().trim().min(2, 'Mobile number, Customer ID, or Email is required'),
    password: zod_1.z.string().min(4, 'Password is required'),
});
router.post('/login', loginLimiter, (0, errorAndValidation_1.validateBody)(loginSchema), async (req, res, next) => {
    try {
        const rawId = req.body.identifier.trim();
        const password = req.body.password;
        const user = await User_1.User.findOne({
            $or: [
                { identifier: rawId },
                { identifier: rawId.toUpperCase() },
                { mobile: rawId },
                { email: rawId.toLowerCase() },
            ],
        }).select('+passwordHash');
        if (!user) {
            throw new errors_1.AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
        }
        if (!user.isActive) {
            throw new errors_1.AppError('Your account has been disabled. Contact Amba Plastolite admin.', 403, 'ACCOUNT_DISABLED');
        }
        const valid = await argon2_1.default.verify(user.passwordHash, password);
        if (!valid) {
            throw new errors_1.AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
        }
        let customer = null;
        if (user.role === 'CUSTOMER') {
            customer = await Customer_1.Customer.findById(user.customerId);
            if (!customer || customer.status !== 'ACTIVE') {
                throw new errors_1.AppError('Your customer account is disabled. Contact Amba Plastolite.', 403, 'CUSTOMER_DISABLED');
            }
        }
        const settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
        const refreshDays = settings?.sessionLifetimeDays || env_1.env.REFRESH_TOKEN_TTL_DAYS;
        const rawRefresh = (0, auth_1.generateRefreshToken)();
        const tokenHash = (0, auth_1.hashToken)(rawRefresh);
        const familyId = crypto_1.default.randomUUID();
        const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
        await Session_1.Session.create({
            userId: user._id,
            tokenHash,
            familyId,
            userAgent: req.get('user-agent') || '',
            ipAddress: req.ip,
            expiresAt,
        });
        user.lastLoginAt = new Date();
        await user.save();
        const accessToken = (0, auth_1.signAccessToken)(user);
        (0, auth_1.setAuthCookies)(res, accessToken, rawRefresh, refreshDays);
        await (0, auditService_1.recordAuditLog)({
            actor: user,
            action: 'LOGIN',
            entityType: 'Session',
            entityId: familyId,
            ipAddress: req.ip,
        });
        res.json({
            success: true,
            user: {
                id: user._id,
                identifier: user.identifier,
                name: user.name,
                role: user.role,
                permissions: user.permissions,
                customer,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/refresh', async (req, res, next) => {
    try {
        const rawRefresh = req.cookies?.[auth_1.REFRESH_COOKIE_NAME];
        if (!rawRefresh) {
            (0, auth_1.clearAuthCookies)(res);
            throw new errors_1.AppError('Refresh session missing', 401, 'NO_REFRESH_TOKEN');
        }
        const tokenHash = (0, auth_1.hashToken)(rawRefresh);
        const existing = await Session_1.Session.findOne({ tokenHash });
        if (!existing) {
            (0, auth_1.clearAuthCookies)(res);
            throw new errors_1.AppError('Session invalid or expired', 401, 'INVALID_SESSION');
        }
        // Reuse detection: if an already rotated/revoked token is replayed, revoke entire family
        if (existing.revokedAt) {
            await Session_1.Session.updateMany({ familyId: existing.familyId }, { $set: { revokedAt: new Date() } });
            (0, auth_1.clearAuthCookies)(res);
            throw new errors_1.AppError('Session compromised or revoked. Please log in again.', 401, 'SESSION_REVOKED');
        }
        if (existing.expiresAt < new Date()) {
            (0, auth_1.clearAuthCookies)(res);
            throw new errors_1.AppError('Session expired', 401, 'SESSION_EXPIRED');
        }
        const user = await User_1.User.findById(existing.userId);
        if (!user || !user.isActive) {
            await (0, auth_1.revokeAllUserSessions)(existing.userId.toString());
            (0, auth_1.clearAuthCookies)(res);
            throw new errors_1.AppError('Account disabled', 403, 'ACCOUNT_DISABLED');
        }
        let customer = null;
        if (user.role === 'CUSTOMER') {
            customer = await Customer_1.Customer.findById(user.customerId);
            if (!customer || customer.status !== 'ACTIVE') {
                await (0, auth_1.revokeAllUserSessions)(user._id.toString());
                (0, auth_1.clearAuthCookies)(res);
                throw new errors_1.AppError('Customer account disabled', 403, 'CUSTOMER_DISABLED');
            }
        }
        // Rotate refresh token
        const settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
        const refreshDays = settings?.sessionLifetimeDays || env_1.env.REFRESH_TOKEN_TTL_DAYS;
        const nextRawRefresh = (0, auth_1.generateRefreshToken)();
        const nextHash = (0, auth_1.hashToken)(nextRawRefresh);
        existing.revokedAt = new Date();
        existing.replacedByHash = nextHash;
        await existing.save();
        await Session_1.Session.create({
            userId: user._id,
            tokenHash: nextHash,
            familyId: existing.familyId,
            userAgent: req.get('user-agent') || '',
            ipAddress: req.ip,
            expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
        });
        const accessToken = (0, auth_1.signAccessToken)(user);
        (0, auth_1.setAuthCookies)(res, accessToken, nextRawRefresh, refreshDays);
        res.json({
            success: true,
            user: {
                id: user._id,
                identifier: user.identifier,
                name: user.name,
                role: user.role,
                permissions: user.permissions,
                customer,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/logout', async (req, res, next) => {
    try {
        const rawRefresh = req.cookies?.[auth_1.REFRESH_COOKIE_NAME];
        if (rawRefresh) {
            await Session_1.Session.updateOne({ tokenHash: (0, auth_1.hashToken)(rawRefresh) }, { $set: { revokedAt: new Date() } });
        }
        (0, auth_1.clearAuthCookies)(res);
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
router.get('/me', auth_1.authenticate, async (req, res) => {
    res.json({
        success: true,
        user: {
            id: req.auth.user._id,
            identifier: req.auth.user.identifier,
            name: req.auth.user.name,
            role: req.auth.user.role,
            permissions: req.auth.user.permissions,
            customer: req.auth.customer || null,
        },
    });
});
const changePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(4),
    newPassword: zod_1.z.string().min(6, 'New password must be at least 6 characters'),
});
router.post('/change-password', auth_1.authenticate, (0, errorAndValidation_1.validateBody)(changePasswordSchema), async (req, res, next) => {
    try {
        const user = await User_1.User.findById(req.auth.user._id).select('+passwordHash');
        if (!user)
            throw new errors_1.AppError('User not found', 404, 'NOT_FOUND');
        const ok = await argon2_1.default.verify(user.passwordHash, req.body.currentPassword);
        if (!ok)
            throw new errors_1.AppError('Current password is incorrect', 400, 'WRONG_PASSWORD');
        user.passwordHash = await argon2_1.default.hash(req.body.newPassword, { type: argon2_1.default.argon2id });
        user.passwordChangedAt = new Date();
        await user.save();
        await (0, auth_1.revokeAllUserSessions)(user._id.toString());
        (0, auth_1.clearAuthCookies)(res);
        await (0, auditService_1.recordAuditLog)({
            actor: user,
            action: 'PASSWORD_CHANGED',
            entityType: 'User',
            entityId: user._id.toString(),
        });
        res.json({ success: true, message: 'Password updated. Please log in again.' });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=authRoutes.js.map