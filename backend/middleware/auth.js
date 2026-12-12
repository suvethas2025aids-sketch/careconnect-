import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { recordAudit } from '../utils/auditLog.js';

export const ACCESS_COOKIE = 'careconnect_access';
export const REFRESH_COOKIE = 'careconnect_refresh';

export function cookieOptions(maxAgeMs) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {})
  };
}

export function setAuthCookies(res, accessToken, refreshToken) {
  const sessionMinutes = Math.max(5, Number(process.env.SESSION_TIMEOUT_MINUTES) || 60);
  res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(sessionMinutes * 60 * 1000));
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000));
  }
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, cookieOptions());
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

export function extractToken(req) {
  if (req.cookies?.[ACCESS_COOKIE]) return req.cookies[ACCESS_COOKIE];
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return req.headers.authorization.slice(7);
  }
  return null;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) throw httpError(401, 'Authentication required');

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findOne({ _id: payload.id, active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('_id name email role approved patientId tokenVersion lastActivityAt');

    if (!user) throw httpError(401, 'Account is unavailable');
    if (typeof payload.tv === 'number' && payload.tv !== user.tokenVersion) {
      throw httpError(401, 'Session has been revoked. Please sign in again');
    }

    const timeoutMinutes = Math.max(5, Number(process.env.SESSION_TIMEOUT_MINUTES) || 60);
    if (user.lastActivityAt) {
      const idleMs = Date.now() - new Date(user.lastActivityAt).getTime();
      if (idleMs > timeoutMinutes * 60 * 1000) {
        throw httpError(401, 'Session timed out due to inactivity. Please sign in again');
      }
    }

    if (!user.lastActivityAt || Date.now() - new Date(user.lastActivityAt).getTime() > 60 * 1000) {
      void User.updateOne({ _id: user._id }, { lastActivityAt: new Date() }).catch(() => {});
    }

    req.user = user;
    next();
  } catch (error) {
    next(error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError'
      ? httpError(401, 'Invalid or expired session')
      : error);
  }
}

export function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) {
      void recordAudit({
        req,
        action: 'rbac.denied',
        resource: req.baseUrl || req.path,
        status: 'denied',
        details: `Role ${req.user.role} attempted access requiring ${roles.join(',')}`
      }).catch(() => {});
      return next(httpError(403, 'You are not allowed to perform this action'));
    }
    if (req.user.role === 'doctor' && !req.user.approved) {
      return next(httpError(403, 'Your doctor account is awaiting administrator approval'));
    }
    next();
  };
}
