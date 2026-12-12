import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { createDocumentUpload } from '../utils/uploads.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { createRecord, downloadDocument, listRecords, updatePrescriptions } from '../controllers/recordController.js';

const uploadDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');
const upload = createDocumentUpload(
  uploadDirectory,
  'PDF, JPEG, and PNG documents',
  ['application/pdf', 'image/jpeg', 'image/png']
);

const router = Router();
router.use(authenticate);
router.get('/', allowRoles('doctor', 'patient'), listRecords);
router.post('/', allowRoles('doctor'), upload.single('document'), createRecord);
router.patch('/:id/prescriptions', allowRoles('doctor'), updatePrescriptions);
router.get('/:id/document', allowRoles('doctor', 'patient'), downloadDocument);
export default router;
