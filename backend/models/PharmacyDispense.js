import mongoose from 'mongoose';

const dispenseItemSchema = new mongoose.Schema({
  medicine: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
  medicineName: { type: String, required: true, trim: true, maxlength: 120 },
  quantity: { type: Number, required: true, min: 1 },
  dosage: { type: String, trim: true, maxlength: 100, default: '' },
  unitPrice: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 }
}, { _id: false });

const pharmacyDispenseSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  medicalRecord: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicalRecord', default: null },
  pharmacist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: { type: [dispenseItemSchema], required: true, validate: v => v.length > 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['Pending', 'Dispensed', 'Cancelled'], default: 'Dispensed' },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  dispensedAt: { type: Date, default: Date.now }
}, { timestamps: true });

pharmacyDispenseSchema.index({ patient: 1, createdAt: -1 });

export default mongoose.model('PharmacyDispense', pharmacyDispenseSchema);
