import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  type: { type: String, enum: ['in-person', 'online'], default: 'online' },
  fee: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected'], default: 'Pending' },
  reminderSentAt: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('Appointment', appointmentSchema);
