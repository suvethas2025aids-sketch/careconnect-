import crypto from 'node:crypto';
import mongoose from 'mongoose';

const availabilitySchema = new mongoose.Schema({
  date: { type: String, required: true },
  slots: [{ type: String, required: true }]
}, { _id: false });

const emergencyContactSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 100, default: '' },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  relation: { type: String, trim: true, maxlength: 50, default: '' }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: {
    type: String,
    enum: ['admin', 'doctor', 'patient', 'receptionist', 'pharmacist', 'lab_staff'],
    required: true
  },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  // Patient profile fields
  patientId: { type: String, trim: true, unique: true, sparse: true },
  dateOfBirth: { type: String, trim: true, maxlength: 20, default: '' },
  gender: { type: String, enum: ['', 'Male', 'Female', 'Other', 'Prefer not to say'], default: '' },
  bloodGroup: { type: String, trim: true, maxlength: 10, default: '' },
  address: { type: String, trim: true, maxlength: 300, default: '' },
  emergencyContact: { type: emergencyContactSchema, default: () => ({}) },
  allergies: { type: [String], default: [] },
  medicalHistory: { type: [String], default: [] },
  currentMedications: { type: [String], default: [] },
  // Doctor & staff profile fields
  specialization: { type: String, trim: true, maxlength: 80, default: '' },
  qualifications: { type: String, trim: true, maxlength: 200, default: '' },
  experienceYears: { type: Number, min: 0, max: 80, default: 0 },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
  bio: { type: String, trim: true, maxlength: 1000, default: '' },
  consultationFee: { type: Number, min: 0, default: 0 },
  availability: { type: [availabilitySchema], default: [] },
  // Account & session security fields
  approved: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 },
  refreshTokenHash: { type: String, select: false, default: null },
  refreshTokenExpiresAt: { type: Date, select: false, default: null },
  lastActivityAt: { type: Date, default: Date.now },
  passwordResetTokenHash: { type: String, select: false, default: null },
  passwordResetExpiresAt: { type: Date, select: false, default: null }
}, { timestamps: true });

userSchema.pre('save', function assignPatientId() {
  if (this.role === 'patient' && !this.patientId) {
    this.patientId = `CC-PAT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }
});

export default mongoose.model('User', userSchema);
