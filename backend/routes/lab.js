import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { Router } from 'express';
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
const storage = multer.diskStorage({
  destination(req, file, callback) {
    fs.mkdir(uploadDirectory, { recursive: true }, error => callback(error, uploadDirectory));
  },
  filename(req, file, callback) {
    callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.mimetype)) {
      const error = new Error('Only PDF, JPEG, and PNG lab reports are accepted');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

const router = Router();
router.use(authenticate);
router.get('/tests', allowRoles('patient', 'doctor', 'lab_staff', 'admin'), listLabTests);
router.post('/tests', allowRoles('doctor', 'admin'), validateBody(createLabTestSchema), createLabTest);
router.patch('/tests/:id/status', allowRoles('lab_staff', 'admin'), validateBody(updateLabStatusSchema), updateLabStatus);
router.post('/tests/:id/results', allowRoles('lab_staff', 'admin'), upload.single('report'), submitLabResults);
router.get('/tests/:id/report', allowRoles('patient', 'doctor', 'lab_staff', 'admin'), downloadLabReport);

export default router;
