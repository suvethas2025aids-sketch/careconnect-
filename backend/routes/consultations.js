import { Router } from 'express';
import { listConsultations, consultationRoom } from '../controllers/consultationController.js';
import { authenticate, allowRoles } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, allowRoles('doctor', 'patient'));
router.get('/', listConsultations);
router.get('/:id', consultationRoom);
export default router;
