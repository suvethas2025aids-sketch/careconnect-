import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';

const router = Router();
router.get('/me', authenticate, allowRoles('patient'), async (req, res, next) => {
  try {
    const patient = await User.findById(req.user.id).select('-password -availability');
    if (!patient) throw httpError(404, 'Patient account not found');
    res.json({ patient });
  } catch (error) { next(error); }
});
router.get('/', authenticate, allowRoles('admin'), async (req, res, next) => {
  try {
    const patients = await User.find({ role: 'patient' }).select('name email phone createdAt').sort({ createdAt: -1 });
    res.json({ patients });
  } catch (error) { next(error); }
});
export default router;
