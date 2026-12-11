import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { createAppointment, listAppointments, updateAppointment } from '../controllers/appointmentController.js';

const router = Router();
router.use(authenticate);
router.get('/', (req, res, next) => {
  if (req.user.role === 'doctor' && !req.user.approved) {
    return next(Object.assign(new Error('Your doctor account is awaiting administrator approval'), { status: 403 }));
  }
  return listAppointments(req, res, next);
});
router.post('/', allowRoles('patient'), createAppointment);
router.patch('/:id', allowRoles('patient', 'doctor', 'admin'), updateAppointment);
router.delete('/:id', allowRoles('patient', 'admin'), async (req, res, next) => {
  req.body = { status: 'Cancelled' };
  return updateAppointment(req, res, next);
});
export default router;
