import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 500 },
  type: { type: String, default: 'general' },
  read: { type: Boolean, default: false }
}, { timestamps: true });

notificationSchema.index(
  { user: 1, appointment: 1, type: 1 },
  { unique: true, partialFilterExpression: { appointment: { $exists: true } } }
);

export default mongoose.model('Notification', notificationSchema);
