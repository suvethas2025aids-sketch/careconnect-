import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { createRecord, downloadDocument, listRecords, updatePrescriptions } from '../controllers/recordController.js';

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
      const error = new Error('Only PDF, JPEG, and PNG documents are accepted');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

const router = Router();
router.use(authenticate);
router.get('/', allowRoles('doctor', 'patient'), listRecords);
router.post('/', allowRoles('doctor'), upload.single('document'), createRecord);
router.patch('/:id/prescriptions', allowRoles('doctor'), updatePrescriptions);
router.get('/:id/document', allowRoles('doctor', 'patient'), downloadDocument);
export default router;
