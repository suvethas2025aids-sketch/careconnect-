import { Router } from 'express';
import { listPrescriptions } from '../controllers/recordController.js';
import { authenticate, allowRoles } from '../middleware/auth.js';

const router = Router();
router.get('/', authenticate, allowRoles('doctor', 'patient'), listPrescriptions);
export default router;
