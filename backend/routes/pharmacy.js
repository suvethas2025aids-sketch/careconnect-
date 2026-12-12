import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createDispense,
  createMedicine,
  deleteMedicine,
  dispenseSchema,
  listDispenses,
  listMedicines,
  medicineSchema,
  pharmacyDashboard,
  updateMedicine
} from '../controllers/pharmacyController.js';

const router = Router();
router.use(authenticate);
router.get('/dashboard', allowRoles('pharmacist', 'admin'), pharmacyDashboard);
router.get('/medicines', allowRoles('pharmacist', 'admin', 'doctor'), listMedicines);
router.post('/medicines', allowRoles('pharmacist', 'admin'), validateBody(medicineSchema), createMedicine);
router.patch('/medicines/:id', allowRoles('pharmacist', 'admin'), validateBody(medicineSchema.partial()), updateMedicine);
router.delete('/medicines/:id', allowRoles('pharmacist', 'admin'), deleteMedicine);
router.get('/dispenses', allowRoles('pharmacist', 'admin', 'patient'), listDispenses);
router.post('/dispenses', allowRoles('pharmacist', 'admin'), validateBody(dispenseSchema), createDispense);

export default router;
