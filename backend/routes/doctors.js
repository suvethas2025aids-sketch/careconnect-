import { Router } from 'express';
import { assignedPatients, getDoctor, listDoctors, setAvailability } from '../controllers/doctorController.js';
import User from '../models/User.js';
import { authenticate, allowRoles } from '../middleware/auth.js';

const router = Router();
router.get('/', listDoctors);
router.get('/specializations', async (req, res, next) => {
  try {
    const specializations = await User.distinct('specialization', {
      role: 'doctor', approved: true, active: true, specialization: { $ne: '' }
    });
    res.json({ specializations: specializations.sort() });
  } catch (error) { next(error); }
});
router.get('/me/patients', authenticate, allowRoles('doctor'), assignedPatients);
router.put('/me/availability', authenticate, allowRoles('doctor'), setAvailability);
router.get('/:id', getDoctor);
export default router;
