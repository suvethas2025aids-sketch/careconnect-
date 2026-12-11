import mongoose from 'mongoose';

const availabilitySchema = new mongoose.Schema({
  date: { type: String, required: true },
  slots: [{ type: String, required: true }]
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'doctor', 'patient'], required: true },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  specialization: { type: String, trim: true, maxlength: 80, default: '' },
  bio: { type: String, trim: true, maxlength: 1000, default: '' },
  consultationFee: { type: Number, min: 0, default: 0 },
  approved: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  availability: { type: [availabilitySchema], default: [] }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
