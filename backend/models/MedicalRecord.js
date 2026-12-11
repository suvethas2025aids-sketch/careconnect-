import mongoose from 'mongoose';

const prescriptionSchema = new mongoose.Schema({
  medication: { type: String, required: true, trim: true, maxlength: 120 },
  dosage: { type: String, required: true, trim: true, maxlength: 100 },
  frequency: { type: String, required: true, trim: true, maxlength: 100 },
  duration: { type: String, required: true, trim: true, maxlength: 100 }
}, { _id: false });

const medicalRecordSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
  diagnosis: { type: String, required: true, trim: true, maxlength: 2000 },
  notes: { type: String, trim: true, maxlength: 5000, default: '' },
  prescriptions: { type: [prescriptionSchema], default: [] },
  document: {
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number
  }
}, { timestamps: true });

export default mongoose.model('MedicalRecord', medicalRecordSchema);
