import { Router } from 'express';
import { downloadPrescriptionPdf, listPrescriptions } from '../controllers/recordController.js';
import { authenticate, allowRoles } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, allowRoles('doctor', 'patient', 'pharmacist'));
router.get('/', listPrescriptions);
router.get('/:id/pdf', downloadPrescriptionPdf);
export default router;
