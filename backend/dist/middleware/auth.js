"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REFRESH_COOKIE_NAME = exports.ACCESS_COOKIE_NAME = void 0;
exports.hashToken = hashToken;
exports.signAccessToken = signAccessToken;
exports.generateRefreshToken = generateRefreshToken;
exports.cookieOptions = cookieOptions;
exports.setAuthCookies = setAuthCookies;
exports.clearAuthCookies = clearAuthCookies;
exports.authenticate = authenticate;
exports.authorize = authorize;
exports.requirePermission = requirePermission;
exports.revokeAllUserSessions = revokeAllUserSessions;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const errors_1 = require("../utils/errors");
const User_1 = require("../models/User");
const Customer_1 = require("../models/Customer");
const Session_1 = require("../models/Session");
exports.ACCESS_COOKIE_NAME = 'apl_access';
exports.REFRESH_COOKIE_NAME = 'apl_refresh';
function hashToken(raw) {
    return crypto_1.default.createHash('sha256').update(raw).digest('hex');
}
function signAccessToken(user) {
    return jsonwebtoken_1.default.sign({
        sub: user._id.toString(),
        role: user.role,
        customerId: user.customerId ? user.customerId.toString() : undefined,
        pwdAt: user.passwordChangedAt ? user.passwordChangedAt.getTime() : 0,
    }, env_1.env.JWT_ACCESS_SECRET, { expiresIn: env_1.env.ACCESS_TOKEN_TTL });
}
function generateRefreshToken() {
    return crypto_1.default.randomBytes(48).toString('hex');
}
function resolveSafeCookieDomain() {
    const raw = (env_1.env.COOKIE_DOMAIN || '').trim();
    // Reject non-domain values (e.g. accidental word without a dot like "aamba") or localhost
    if (!raw || !raw.includes('.') || raw.includes('localhost')) {
        return undefined;
    }
    return raw;
}
function cookieOptions(maxAgeMs) {
    const isProdHttps = env_1.env.COOKIE_SECURE || env_1.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    const safeDomain = resolveSafeCookieDomain();
    return {
        httpOnly: true,
        secure: isProdHttps,
        sameSite: (isProdHttps ? 'none' : 'lax'),
        path: '/',
        maxAge: maxAgeMs,
        ...(safeDomain ? { domain: safeDomain } : {}),
    };
}
function setAuthCookies(res, accessToken, refreshToken, refreshDays) {
    res.cookie(exports.ACCESS_COOKIE_NAME, accessToken, cookieOptions(15 * 60 * 1000));
    res.cookie(exports.REFRESH_COOKIE_NAME, refreshToken, cookieOptions(refreshDays * 24 * 60 * 60 * 1000));
}
function clearAuthCookies(res) {
    const isProdHttps = env_1.env.COOKIE_SECURE || env_1.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    const safeDomain = resolveSafeCookieDomain();
    const base = {
        httpOnly: true,
        secure: isProdHttps,
        sameSite: (isProdHttps ? 'none' : 'lax'),
        path: '/',
        ...(safeDomain ? { domain: safeDomain } : {}),
    };
    res.clearCookie(exports.ACCESS_COOKIE_NAME, base);
    res.clearCookie(exports.REFRESH_COOKIE_NAME, base);
}
async function authenticate(req, _res, next) {
    try {
        const token = req.cookies?.[exports.ACCESS_COOKIE_NAME];
        if (!token) {
            return next(new errors_1.AppError('Authentication required', 401, 'UNAUTHORIZED'));
        }
        let payload;
        try {
            payload = jsonwebtoken_1.default.verify(token, env_1.env.JWT_ACCESS_SECRET);
        }
        catch {
            return next(new errors_1.AppError('Session expired', 401, 'TOKEN_EXPIRED'));
        }
        const user = await User_1.User.findById(payload.sub)
            .select('identifier name email mobile role permissions customerId isActive passwordChangedAt')
            .lean();
        if (!user || !user.isActive) {
            return next(new errors_1.AppError('Account disabled or not found', 401, 'ACCOUNT_DISABLED'));
        }
        if (user.passwordChangedAt && (payload.pwdAt || 0) < new Date(user.passwordChangedAt).getTime()) {
            return next(new errors_1.AppError('Credentials updated, please log in again', 401, 'CREDENTIALS_CHANGED'));
        }
        let customer = null;
        if (user.role === 'CUSTOMER') {
            if (!user.customerId) {
                return next(new errors_1.AppError('Customer profile not linked', 403, 'CUSTOMER_UNLINKED'));
            }
            customer = (await Customer_1.Customer.findById(user.customerId).lean());
            if (!customer || customer.status !== 'ACTIVE') {
                return next(new errors_1.AppError('Customer account is disabled', 403, 'CUSTOMER_DISABLED'));
            }
        }
        req.auth = { user: user, customer };
        next();
    }
    catch (err) {
        next(err);
    }
}
function authorize(...roles) {
    return (req, _res, next) => {
        if (!req.auth) {
            return next(new errors_1.AppError('Authentication required', 401, 'UNAUTHORIZED'));
        }
        if (!roles.includes(req.auth.user.role)) {
            return next(new errors_1.AppError('Insufficient permissions', 403, 'FORBIDDEN'));
        }
        next();
    };
}
function requirePermission(permission) {
    return (req, _res, next) => {
        if (!req.auth) {
            return next(new errors_1.AppError('Authentication required', 401, 'UNAUTHORIZED'));
        }
        const { user } = req.auth;
        if (user.role === 'ADMIN' && (user.permissions.length === 0 || user.permissions.includes('*') || user.permissions.includes(permission))) {
            return next();
        }
        if (user.permissions.includes(permission)) {
            return next();
        }
        return next(new errors_1.AppError(`Missing permission: ${permission}`, 403, 'FORBIDDEN'));
    };
}
async function revokeAllUserSessions(userId) {
    await Session_1.Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
//# sourceMappingURL=auth.js.map