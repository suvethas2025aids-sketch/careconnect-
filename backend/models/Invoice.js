import crypto from 'node:crypto';
import mongoose from 'mongoose';

const invoiceItemSchema = new mongoose.Schema({
  description: { type: String, required: true, trim: true, maxlength: 200 },
  category: {
    type: String,
    enum: ['Consultation', 'Pharmacy', 'Laboratory', 'Procedure', 'Other'],
    default: 'Consultation'
  },
  amount: { type: Number, required: true, min: 0 }
}, { _id: false });

const refundSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0.01 },
  reason: { type: String, required: true, trim: true, maxlength: 300 },
  transactionId: { type: String, required: true },
  refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  refundedAt: { type: Date, default: Date.now }
}, { _id: true });

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, unique: true },
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: { type: [invoiceItemSchema], required: true, validate: v => v.length > 0 },
  subtotal: { type: Number, required: true, min: 0 },
  tax: { type: Number, min: 0, default: 0 },
  discount: { type: Number, min: 0, default: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ['Unpaid', 'Paid', 'Partially Refunded', 'Refunded', 'Void'],
    default: 'Unpaid'
  },
  paymentMethod: {
    type: String,
    enum: ['', 'sandbox_card', 'sandbox_upi', 'cash', 'insurance'],
    default: ''
  },
  gatewayTransactionId: { type: String, default: '' },
  cardLast4: { type: String, maxlength: 4, default: '' },
  paidAt: { type: Date, default: null },
  refunds: { type: [refundSchema], default: [] }
}, { timestamps: true });

invoiceSchema.pre('save', function assignInvoiceNumber() {
  if (!this.invoiceNumber) {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    this.invoiceNumber = `INV-${stamp}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
});

invoiceSchema.index({ patient: 1, createdAt: -1 });
invoiceSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Invoice', invoiceSchema);
