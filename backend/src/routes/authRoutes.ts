import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import argon2 from 'argon2';
import crypto from 'crypto';
import { z } from 'zod';
import { User } from '../models/User';
import { Customer } from '../models/Customer';
import { Session } from '../models/Session';
import { Settings } from '../models/Settings';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { validateBody } from '../middleware/errorAndValidation';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  authenticate,
  clearAuthCookies,
  generateRefreshToken,
  hashToken,
  revokeAllUserSessions,
  setAuthCookies,
  signAccessToken,
} from '../middleware/auth';
import { recordAuditLog } from '../services/auditService';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many login attempts. Please wait 15 minutes.' },
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Mobile number, Customer ID, or Email is required'),
  password: z.string().min(4, 'Password is required'),
});

router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const rawId = req.body.identifier.trim();
    const password = req.body.password as string;

    const user = await User.findOne({
      $or: [
        { identifier: rawId },
        { identifier: rawId.toUpperCase() },
        { mobile: rawId },
        { email: rawId.toLowerCase() },
      ],
    }).select('+passwordHash');

    if (!user) {
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError('Your account has been disabled. Contact Amba Plastolite admin.', 403, 'ACCOUNT_DISABLED');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    let customer = null;
    if (user.role === 'CUSTOMER') {
      customer = await Customer.findById(user.customerId);
      if (!customer || customer.status !== 'ACTIVE') {
        throw new AppError('Your customer account is disabled. Contact Amba Plastolite.', 403, 'CUSTOMER_DISABLED');
      }
    }

    const settings = await Settings.findOne({ key: 'GLOBAL' }).lean();
    const refreshDays = settings?.sessionLifetimeDays || env.REFRESH_TOKEN_TTL_DAYS;
    const rawRefresh = generateRefreshToken();
    const tokenHash = hashToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);

    await Session.create({
      userId: user._id,
      tokenHash,
      familyId,
      userAgent: req.get('user-agent') || '',
      ipAddress: req.ip,
      expiresAt,
    });

    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = signAccessToken(user);
    setAuthCookies(res, accessToken, rawRefresh, refreshDays);

    await recordAuditLog({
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
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      clearAuthCookies(res);
      throw new AppError('Refresh session missing', 401, 'NO_REFRESH_TOKEN');
    }

    const tokenHash = hashToken(rawRefresh);
    const existing = await Session.findOne({ tokenHash });

    if (!existing) {
      clearAuthCookies(res);
      throw new AppError('Session invalid or expired', 401, 'INVALID_SESSION');
    }

    // Reuse detection: if an already rotated/revoked token is replayed, revoke entire family
    if (existing.revokedAt) {
      await Session.updateMany({ familyId: existing.familyId }, { $set: { revokedAt: new Date() } });
      clearAuthCookies(res);
      throw new AppError('Session compromised or revoked. Please log in again.', 401, 'SESSION_REVOKED');
    }

    if (existing.expiresAt < new Date()) {
      clearAuthCookies(res);
      throw new AppError('Session expired', 401, 'SESSION_EXPIRED');
    }

    const user = await User.findById(existing.userId);
    if (!user || !user.isActive) {
      await revokeAllUserSessions(existing.userId.toString());
      clearAuthCookies(res);
      throw new AppError('Account disabled', 403, 'ACCOUNT_DISABLED');
    }

    let customer = null;
    if (user.role === 'CUSTOMER') {
      customer = await Customer.findById(user.customerId);
      if (!customer || customer.status !== 'ACTIVE') {
        await revokeAllUserSessions(user._id.toString());
        clearAuthCookies(res);
        throw new AppError('Customer account disabled', 403, 'CUSTOMER_DISABLED');
      }
    }

    // Rotate refresh token
    const settings = await Settings.findOne({ key: 'GLOBAL' }).lean();
    const refreshDays = settings?.sessionLifetimeDays || env.REFRESH_TOKEN_TTL_DAYS;
    const nextRawRefresh = generateRefreshToken();
    const nextHash = hashToken(nextRawRefresh);

    existing.revokedAt = new Date();
    existing.replacedByHash = nextHash;
    await existing.save();

    await Session.create({
      userId: user._id,
      tokenHash: nextHash,
      familyId: existing.familyId,
      userAgent: req.get('user-agent') || '',
      ipAddress: req.ip,
      expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
    });

    const accessToken = signAccessToken(user);
    setAuthCookies(res, accessToken, nextRawRefresh, refreshDays);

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
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh) {
      await Session.updateOne({ tokenHash: hashToken(rawRefresh) }, { $set: { revokedAt: new Date() } });
    }
    clearAuthCookies(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.auth!.user._id,
      identifier: req.auth!.user.identifier,
      name: req.auth!.user.name,
      role: req.auth!.user.role,
      permissions: req.auth!.user.permissions,
      customer: req.auth!.customer || null,
    },
  });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

router.post('/change-password', authenticate, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.auth!.user._id).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    const ok = await argon2.verify(user.passwordHash, req.body.currentPassword);
    if (!ok) throw new AppError('Current password is incorrect', 400, 'WRONG_PASSWORD');

    user.passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id });
    user.passwordChangedAt = new Date();
    await user.save();

    await revokeAllUserSessions(user._id.toString());
    clearAuthCookies(res);

    await recordAuditLog({
      actor: user,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user._id.toString(),
    });

    res.json({ success: true, message: 'Password updated. Please log in again.' });
  } catch (err) {
    next(err);
  }
});

export { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME };
export default router;
