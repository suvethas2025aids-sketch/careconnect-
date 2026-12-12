import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  genericName: { type: String, trim: true, maxlength: 120, default: '' },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  sku: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  manufacturer: { type: String, trim: true, maxlength: 120, default: '' },
  stock: { type: Number, required: true, min: 0, default: 0 },
  lowStockThreshold: { type: Number, min: 0, default: 15 },
  unitPrice: { type: Number, required: true, min: 0, default: 0 },
  expiryDate: { type: String, required: true, trim: true },
  batchNumber: { type: String, trim: true, maxlength: 60, default: '' },
  active: { type: Boolean, default: true }
}, { timestamps: true });

medicineSchema.index({ name: 'text', genericName: 'text', category: 'text' });

export default mongoose.model('Medicine', medicineSchema);
