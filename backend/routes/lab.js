import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { createDocumentUpload } from '../utils/uploads.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createLabTest,
  createLabTestSchema,
  downloadLabReport,
  listLabTests,
  submitLabResults,
  updateLabStatus,
  updateLabStatusSchema
} from '../controllers/labController.js';

const uploadDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');
const upload = createDocumentUpload(
  uploadDirectory,
  'PDF, JPEG, and PNG lab reports',
  ['application/pdf', 'image/jpeg', 'image/png']
);

const router = Router();
router.use(authenticate);
router.get('/tests', allowRoles('patient', 'doctor', 'lab_staff', 'admin'), listLabTests);
router.post('/tests', allowRoles('doctor', 'admin'), validateBody(createLabTestSchema), createLabTest);
router.patch('/tests/:id/status', allowRoles('lab_staff', 'admin'), validateBody(updateLabStatusSchema), updateLabStatus);
router.post('/tests/:id/results', allowRoles('lab_staff', 'admin'), upload.single('report'), submitLabResults);
router.get('/tests/:id/report', allowRoles('patient', 'doctor', 'lab_staff', 'admin'), downloadLabReport);

export default router;
