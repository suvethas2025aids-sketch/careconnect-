import mongoose from 'mongoose';

const assessmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['daily-wellness'], default: 'daily-wellness' },
  answers: { type: [Number], required: true, validate: answers => answers.length === 5 },
  score: { type: Number, required: true, min: 0, max: 5 },
  status: { type: String, enum: ['Low risk', 'Review recommended', 'Urgent review'], required: true }
}, { timestamps: true });

assessmentSchema.index({ patient: 1, createdAt: -1 });

export default mongoose.model('Assessment', assessmentSchema);
