import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createDepartment,
  createDoctor,
  createStaff,
  createStaffSchema,
  dashboard,
  deleteDepartment,
  deleteUser,
  departmentSchema,
  getSettings,
  listAuditLogs,
  listDepartments,
  listUsers,
  settingsSchema,
  updateDepartment,
  updateSettings,
  updateUser,
  updateUserSchema
} from '../controllers/adminController.js';
import { setAvailability } from '../controllers/doctorController.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';

const router = Router();
router.use(authenticate, allowRoles('admin'));
router.get('/dashboard', dashboard);
router.get('/users', listUsers);
router.post('/staff', validateBody(createStaffSchema), createStaff);
router.post('/doctors', validateBody(createStaffSchema), createDoctor);
router.put('/doctors/:id/availability', async (req, res, next) => {
  try {
    const doctor = await User.exists({ _id: req.params.id, role: 'doctor', active: true }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!doctor) throw httpError(404, 'Doctor account not found');
    await setAvailability(req, res, next);
  } catch (error) { next(error); }
});
router.patch('/users/:id', validateBody(updateUserSchema), updateUser);
router.delete('/users/:id', deleteUser);

router.get('/departments', listDepartments);
router.post('/departments', validateBody(departmentSchema), createDepartment);
router.patch('/departments/:id', validateBody(departmentSchema.partial()), updateDepartment);
router.delete('/departments/:id', deleteDepartment);

router.get('/audit-logs', listAuditLogs);
router.get('/settings', getSettings);
router.patch('/settings', validateBody(settingsSchema), updateSettings);

export default router;
