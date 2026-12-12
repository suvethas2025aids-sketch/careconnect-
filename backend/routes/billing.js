import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { paymentLimiter } from '../middleware/rateLimit.js';
import {
  billingSummary,
  createInvoice,
  createInvoiceSchema,
  downloadInvoicePdf,
  listInvoices,
  payInvoice,
  payInvoiceSchema,
  refundInvoice,
  refundInvoiceSchema
} from '../controllers/billingController.js';

const router = Router();
router.use(authenticate);
router.get('/summary', allowRoles('admin', 'receptionist'), billingSummary);
router.get('/invoices', allowRoles('patient', 'admin', 'receptionist'), listInvoices);
router.post('/invoices', allowRoles('admin', 'receptionist'), validateBody(createInvoiceSchema), createInvoice);
router.post('/invoices/:id/pay', paymentLimiter, allowRoles('patient', 'admin', 'receptionist'), validateBody(payInvoiceSchema), payInvoice);
router.post('/invoices/:id/refund', allowRoles('admin'), validateBody(refundInvoiceSchema), refundInvoice);
router.get('/invoices/:id/pdf', allowRoles('patient', 'admin', 'receptionist'), downloadInvoicePdf);

export default router;
