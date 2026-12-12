import mongoose from 'mongoose';

const prescriptionSchema = new mongoose.Schema({
  medication: { type: String, required: true, trim: true, maxlength: 120 },
  dosage: { type: String, required: true, trim: true, maxlength: 100 },
  frequency: { type: String, required: true, trim: true, maxlength: 100 },
  duration: { type: String, required: true, trim: true, maxlength: 100 },
  instructions: { type: String, trim: true, maxlength: 300, default: '' }
}, { _id: true });

const vitalsSchema = new mongoose.Schema({
  bloodPressure: { type: String, trim: true, maxlength: 30, default: '' },
  heartRate: { type: String, trim: true, maxlength: 30, default: '' },
  temperature: { type: String, trim: true, maxlength: 30, default: '' },
  oxygenSaturation: { type: String, trim: true, maxlength: 30, default: '' }
}, { _id: false });

const medicalRecordSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
  recordType: {
    type: String,
    enum: ['consultation', 'lab', 'immunization', 'discharge'],
    default: 'consultation'
  },
  diagnosis: { type: String, required: true, trim: true, maxlength: 2000 },
  notes: { type: String, trim: true, maxlength: 5000, default: '' },
  vitals: { type: vitalsSchema, default: () => ({}) },
  allergiesSnapshot: { type: [String], default: [] },
  prescriptions: { type: [prescriptionSchema], default: [] },
  document: {
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number
  }
}, { timestamps: true });

medicalRecordSchema.index({ patient: 1, createdAt: -1 });

export default mongoose.model('MedicalRecord', medicalRecordSchema);
