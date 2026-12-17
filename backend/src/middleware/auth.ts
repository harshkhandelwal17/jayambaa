import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { User, IUser, UserRole } from '../models/User';
import { Customer, ICustomer } from '../models/Customer';
import { Session } from '../models/Session';

export interface AuthContext {
  user: IUser;
  customer?: ICustomer | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export const ACCESS_COOKIE_NAME = 'apl_access';
export const REFRESH_COOKIE_NAME = 'apl_refresh';

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function signAccessToken(user: IUser): string {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      customerId: user.customerId ? user.customerId.toString() : undefined,
      pwdAt: user.passwordChangedAt ? user.passwordChangedAt.getTime() : 0,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'] }
  );
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('hex');
}

function resolveSafeCookieDomain(): string | undefined {
  const raw = (env.COOKIE_DOMAIN || '').trim();
  // Reject non-domain values (e.g. accidental word without a dot like "aamba") or localhost
  if (!raw || !raw.includes('.') || raw.includes('localhost')) {
    return undefined;
  }
  return raw;
}

export function cookieOptions(maxAgeMs: number) {
  const isProdHttps = env.COOKIE_SECURE || env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const safeDomain = resolveSafeCookieDomain();
  return {
    httpOnly: true,
    secure: isProdHttps,
    sameSite: (isProdHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    maxAge: maxAgeMs,
    ...(safeDomain ? { domain: safeDomain } : {}),
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string, refreshDays: number): void {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, cookieOptions(15 * 60 * 1000));
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, cookieOptions(refreshDays * 24 * 60 * 60 * 1000));
}

export function clearAuthCookies(res: Response): void {
  const isProdHttps = env.COOKIE_SECURE || env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const safeDomain = resolveSafeCookieDomain();
  const base = {
    httpOnly: true,
    secure: isProdHttps,
    sameSite: (isProdHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    ...(safeDomain ? { domain: safeDomain } : {}),
  };
  res.clearCookie(ACCESS_COOKIE_NAME, base);
  res.clearCookie(REFRESH_COOKIE_NAME, base);
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    let payload: { sub: string; role: UserRole; pwdAt?: number };
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub: string; role: UserRole; pwdAt?: number };
    } catch {
      return next(new AppError('Session expired', 401, 'TOKEN_EXPIRED'));
    }

    const user = await User.findById(payload.sub)
      .select('identifier name email mobile role permissions customerId isActive passwordChangedAt')
      .lean();
    if (!user || !user.isActive) {
      return next(new AppError('Account disabled or not found', 401, 'ACCOUNT_DISABLED'));
    }

    if (user.passwordChangedAt && (payload.pwdAt || 0) < new Date(user.passwordChangedAt).getTime()) {
      return next(new AppError('Credentials updated, please log in again', 401, 'CREDENTIALS_CHANGED'));
    }

    let customer: ICustomer | null = null;
    if (user.role === 'CUSTOMER') {
      if (!user.customerId) {
        return next(new AppError('Customer profile not linked', 403, 'CUSTOMER_UNLINKED'));
      }
      customer = (await Customer.findById(user.customerId).lean()) as unknown as ICustomer | null;
      if (!customer || customer.status !== 'ACTIVE') {
        return next(new AppError('Customer account is disabled', 403, 'CUSTOMER_DISABLED'));
      }
    }

    req.auth = { user: user as unknown as IUser, customer };
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.auth.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
    }
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    const { user } = req.auth;
    if (user.role === 'ADMIN' && (user.permissions.length === 0 || user.permissions.includes('*') || user.permissions.includes(permission))) {
      return next();
    }
    if (user.permissions.includes(permission)) {
      return next();
    }
    return next(new AppError(`Missing permission: ${permission}`, 403, 'FORBIDDEN'));
  };
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
