import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createAppointment,
  createAppointmentSchema,
  listAppointments,
  updateAppointment,
  updateAppointmentSchema
} from '../controllers/appointmentController.js';

const router = Router();
router.use(authenticate);
router.get('/', allowRoles('patient', 'doctor', 'admin', 'receptionist'), listAppointments);
router.post('/', allowRoles('patient', 'receptionist', 'admin'), validateBody(createAppointmentSchema), createAppointment);
router.patch('/:id', allowRoles('patient', 'doctor', 'admin', 'receptionist'), validateBody(updateAppointmentSchema), updateAppointment);
router.delete('/:id', allowRoles('patient', 'admin', 'receptionist'), async (req, res, next) => {
  req.body = { status: 'Cancelled' };
  return updateAppointment(req, res, next);
});

export default router;
