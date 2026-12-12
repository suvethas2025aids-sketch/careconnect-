import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
  date: { type: String, required: true },
  time: { type: String, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  type: { type: String, enum: ['in-person', 'online'], default: 'online' },
  fee: { type: Number, min: 0, default: 0 },
  status: {
    type: String,
    enum: ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected'],
    default: 'Pending'
  },
  consultationStatus: {
    type: String,
    enum: ['Scheduled', 'InProgress', 'Ended'],
    default: 'Scheduled'
  },
  checkedInAt: { type: Date, default: null },
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid', 'Refunded'], default: 'Unpaid' },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
  reminderSentAt: { type: Date, default: null }
}, { timestamps: true });

appointmentSchema.index({ date: 1, status: 1 });
appointmentSchema.index({ doctor: 1, date: 1 });
appointmentSchema.index({ patient: 1, date: -1 });

export default mongoose.model('Appointment', appointmentSchema);
