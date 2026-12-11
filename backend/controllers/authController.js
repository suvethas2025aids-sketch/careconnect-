import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';

function publicUser(user) {
  const result = user.toObject ? user.toObject() : user;
  delete result.password;
  delete result.availability;
  return result;
}

function tokenFor(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

export async function register(req, res, next) {
  try {
    const { name, email, password, role = 'patient', phone } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || typeof password !== 'string') {
      throw httpError(400, 'Name, email, and password are required');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw httpError(400, 'Enter a valid email address');
    if (password.length < 8 || password.length > 72) throw httpError(400, 'Password must be between 8 and 72 characters');
    if (!['patient', 'doctor'].includes(role)) throw httpError(400, 'Public registration is limited to patient and doctor accounts');
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: await bcrypt.hash(password, 12),
      role,
      phone: phone || '',
      approved: role === 'patient'
    });
    res.status(201).json({
      token: tokenFor(user),
      user: publicUser(user),
      message: role === 'doctor' ? 'Account created. An administrator must approve your doctor profile.' : 'Account created successfully'
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw httpError(400, 'Email and password are required');
    }
    const user = await User.findOne({ email: email.toLowerCase().trim(), active: true }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) throw httpError(401, 'Email or password is incorrect');
    res.json({ token: tokenFor(user), user: publicUser(user) });
  } catch (error) {
    next(error);
  }
}

export async function profile(req, res, next) {
  try {
    if (req.method === 'GET') return res.json({ user: await User.findById(req.user.id).select('-password -availability') });
    const allowed = ['name', 'phone', 'bio'];
    if (req.user.role === 'doctor') allowed.push('specialization', 'consultationFee');
    for (const field of allowed) {
      if (req.body[field] !== undefined) req.user[field] = req.body[field];
    }
    if (!req.user.name?.trim()) throw httpError(400, 'Name is required');
    if (req.user.role === 'doctor' && req.body.consultationFee !== undefined &&
      (!Number.isFinite(Number(req.body.consultationFee)) || Number(req.body.consultationFee) < 0)) {
      throw httpError(400, 'Consultation fee must be a non-negative number');
    }
    await req.user.save();
    res.json({ user: await User.findById(req.user.id).select('-password -availability'), message: 'Profile updated' });
  } catch (error) {
    next(error);
  }
}
