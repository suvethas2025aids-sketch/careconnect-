import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { recordAudit } from '../utils/auditLog.js';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from '../middleware/auth.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  role: z.enum(['patient', 'doctor']).default('patient'),
  phone: z.string().trim().max(30).optional().default(''),
  specialization: z.string().trim().max(80).optional().default(''),
  qualifications: z.string().trim().max(200).optional().default(''),
  experienceYears: z.coerce.number().min(0).max(80).optional().default(0)
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(72)
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address')
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token').max(256),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(72)
});

function publicUser(user) {
  const result = user.toObject ? user.toObject() : { ...user };
  delete result.password;
  delete result.availability;
  delete result.refreshTokenHash;
  delete result.refreshTokenExpiresAt;
  delete result.passwordResetTokenHash;
  delete result.passwordResetExpiresAt;
  return result;
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user) {
  const minutes = Math.max(5, Number(process.env.SESSION_TIMEOUT_MINUTES) || 60);
  return jwt.sign(
    { id: user._id, role: user.role, tv: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: `${minutes}m` }
  );
}

function signRefreshToken(user) {
  const refreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
  return jwt.sign(
    { id: user._id, tv: user.tokenVersion || 0, type: 'refresh' },
    refreshSecret,
    { expiresIn: '7d' }
  );
}

async function issueSession(user, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokenHash = hashToken(refreshToken);
  user.refreshTokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  user.lastActivityAt = new Date();
  await user.save();
  setAuthCookies(res, accessToken, refreshToken);
  return { accessToken, refreshToken };
}

export async function register(req, res, next) {
  try {
    const { name, email, password, role, phone, specialization, qualifications, experienceYears } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
      role,
      phone: phone || '',
      specialization: role === 'doctor' ? (specialization || '') : '',
      qualifications: role === 'doctor' ? (qualifications || '') : '',
      experienceYears: role === 'doctor' ? (experienceYears || 0) : 0,
      approved: role === 'patient'
    });
    const { accessToken } = await issueSession(user, res);
    await recordAudit({ req, actor: user, action: 'auth.register', resource: 'User', resourceId: user.id });
    res.status(201).json({
      token: accessToken,
      user: publicUser(user),
      message: role === 'doctor'
        ? 'Account created. An administrator must approve your doctor profile.'
        : 'Account created successfully'
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase().trim(), active: true })
      .select('+password +refreshTokenHash +refreshTokenExpiresAt');
    if (!user || !(await bcrypt.compare(password, user.password))) {
      await recordAudit({ req, action: 'auth.login', resource: 'User', status: 'failure', details: 'Invalid credentials' });
      throw httpError(401, 'Email or password is incorrect');
    }
    const { accessToken } = await issueSession(user, res);
    await recordAudit({ req, actor: user, action: 'auth.login', resource: 'User', resourceId: user.id });
    res.json({ token: accessToken, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
    if (!rawRefresh) throw httpError(401, 'Refresh token required');
    const refreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    const payload = jwt.verify(rawRefresh, refreshSecret);
    if (payload.type !== 'refresh') throw httpError(401, 'Invalid refresh token');

    const user = await User.findOne({ _id: payload.id, active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('+refreshTokenHash +refreshTokenExpiresAt');
    if (!user || !user.refreshTokenHash || user.refreshTokenHash !== hashToken(rawRefresh)) {
      throw httpError(401, 'Refresh session is no longer valid');
    }
    if (user.refreshTokenExpiresAt && user.refreshTokenExpiresAt < new Date()) {
      throw httpError(401, 'Refresh session expired');
    }
    if (typeof payload.tv === 'number' && payload.tv !== user.tokenVersion) {
      throw httpError(401, 'Session was revoked');
    }

    const { accessToken } = await issueSession(user, res);
    res.json({ token: accessToken, user: publicUser(user) });
  } catch (error) {
    next(error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError'
      ? httpError(401, 'Invalid or expired refresh session')
      : error);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.user) {
      await User.updateOne(
        { _id: req.user._id },
        { $inc: { tokenVersion: 1 }, refreshTokenHash: null, refreshTokenExpiresAt: null }
      );
      await recordAudit({ req, action: 'auth.logout', resource: 'User', resourceId: req.user._id });
    }
    clearAuthCookies(res);
    res.json({ message: 'Signed out securely' });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email, active: true });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      user.passwordResetTokenHash = hashToken(rawToken);
      user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();
      await recordAudit({ req, actor: user, action: 'auth.forgot_password', resource: 'User', resourceId: user.id });
    }
    res.json({
      message: 'If an account matches that email, a password reset link has been issued.'
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body;
    const tokenHash = hashToken(token);
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      active: true
    }).select('+passwordResetTokenHash +passwordResetExpiresAt');
    if (!user) throw httpError(400, 'Reset token is invalid or has expired');

    user.password = await bcrypt.hash(password, 12);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.refreshTokenHash = null;
    user.refreshTokenExpiresAt = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    clearAuthCookies(res);
    await recordAudit({ req, actor: user, action: 'auth.reset_password', resource: 'User', resourceId: user.id });
    res.json({ message: 'Password has been reset. Please sign in with your new password.' });
  } catch (error) {
    next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      throw httpError(401, 'Current password is incorrect');
    }
    user.password = await bcrypt.hash(newPassword, 12);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.refreshTokenHash = null;
    user.refreshTokenExpiresAt = null;
    await user.save();
    await issueSession(user, res);
    await recordAudit({ req, actor: user, action: 'auth.change_password', resource: 'User', resourceId: user.id });
    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
}

export async function profile(req, res, next) {
  try {
    if (req.method === 'GET') {
      const current = await User.findById(req.user._id)
        .select('-password -availability -refreshTokenHash -refreshTokenExpiresAt -passwordResetTokenHash -passwordResetExpiresAt')
        .populate('department', 'name code');
      return res.json({ user: current });
    }

    const user = await User.findById(req.user._id);
    if (!user) throw httpError(404, 'User not found');

    const baseAllowed = ['name', 'phone', 'bio'];
    const patientAllowed = ['dateOfBirth', 'gender', 'bloodGroup', 'address', 'emergencyContact', 'allergies', 'medicalHistory', 'currentMedications'];
    const doctorAllowed = ['specialization', 'qualifications', 'experienceYears', 'consultationFee'];

    const allowed = [...baseAllowed];
    if (user.role === 'patient') allowed.push(...patientAllowed);
    if (user.role === 'doctor') allowed.push(...doctorAllowed);

    for (const field of allowed) {
      if (req.body[field] !== undefined) user[field] = req.body[field];
    }
    if (!user.name?.trim()) throw httpError(400, 'Name is required');
    if (user.role === 'doctor' && req.body.consultationFee !== undefined &&
      (!Number.isFinite(Number(req.body.consultationFee)) || Number(req.body.consultationFee) < 0)) {
      throw httpError(400, 'Consultation fee must be a non-negative number');
    }
    await user.save();
    const updated = await User.findById(user._id)
      .select('-password -availability -refreshTokenHash -refreshTokenExpiresAt -passwordResetTokenHash -passwordResetExpiresAt')
      .populate('department', 'name code');
    res.json({ user: updated, message: 'Profile updated' });
  } catch (error) {
    next(error);
  }
}
