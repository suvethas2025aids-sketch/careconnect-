import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';

export async function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null;
    if (!token) throw httpError(401, 'Authentication required');
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findOne({ _id: payload.id, active: true }).select('_id name email role approved');
    if (!user) throw httpError(401, 'Account is unavailable');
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
    if (!roles.includes(req.user.role)) return next(httpError(403, 'You are not allowed to perform this action'));
    if (req.user.role === 'doctor' && !req.user.approved) return next(httpError(403, 'Your doctor account is awaiting administrator approval'));
    next();
  };
}
