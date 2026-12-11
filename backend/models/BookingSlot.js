import mongoose from 'mongoose';

const bookingSlotSchema = new mongoose.Schema({
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true }
}, { timestamps: true });

bookingSlotSchema.index({ doctor: 1, date: 1, time: 1 }, { unique: true });

export default mongoose.model('BookingSlot', bookingSlotSchema);
