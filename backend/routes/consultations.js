import { Router } from 'express';
import {
  consultationRoom,
  endConsultation,
  listConsultations,
  notesSchema,
  saveConsultationNotes,
  startConsultation
} from '../controllers/consultationController.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, allowRoles('doctor', 'patient'));
router.get('/', listConsultations);
router.get('/:id', consultationRoom);
router.post('/:id/start', startConsultation);
router.patch('/:id/notes', allowRoles('doctor'), validateBody(notesSchema), saveConsultationNotes);
router.post('/:id/end', allowRoles('doctor'), endConsultation);
export default router;
