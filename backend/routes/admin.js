import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { createDoctor, dashboard, deleteUser, listUsers, updateUser } from '../controllers/adminController.js';
import { setAvailability } from '../controllers/doctorController.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';

const router = Router();
router.use(authenticate, allowRoles('admin'));
router.get('/dashboard', dashboard);
router.get('/users', listUsers);
router.post('/doctors', createDoctor);
router.put('/doctors/:id/availability', async (req, res, next) => {
  try {
    const doctor = await User.exists({ _id: req.params.id, role: 'doctor', active: true });
    if (!doctor) throw httpError(404, 'Doctor account not found');
    await setAvailability(req, res, next);
  } catch (error) { next(error); }
});
router.patch('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);
export default router;
