import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderName: { type: String, required: true, maxlength: 100 },
  senderRole: { type: String, required: true, maxlength: 30 },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  sentAt: { type: Date, default: Date.now }
}, { _id: true });

const consultationSessionSchema = new mongoose.Schema({
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  roomCode: { type: String, required: true, unique: true },
  status: { type: String, enum: ['Waiting', 'Active', 'Ended'], default: 'Waiting' },
  startedAt: { type: Date, default: null },
  endedAt: { type: Date, default: null },
  durationSeconds: { type: Number, min: 0, default: 0 },
  notes: { type: String, trim: true, maxlength: 5000, default: '' },
  messages: { type: [messageSchema], default: [] }
}, { timestamps: true });

export default mongoose.model('ConsultationSession', consultationSessionSchema);
