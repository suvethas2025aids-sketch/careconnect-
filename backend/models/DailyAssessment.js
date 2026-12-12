import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
  prompt: { type: String, required: true, trim: true, maxlength: 1000 },
  type: { type: String, enum: ['mcq', 'security', 'coding'], required: true },
  codeSnippet: { type: String, maxlength: 2000, default: '' },
  options: { type: [String], required: true, validate: v => v.length >= 2 && v.length <= 6 },
  correctOptionIndex: { type: Number, required: true, min: 0 },
  explanation: { type: String, trim: true, maxlength: 1000, default: '' },
  points: { type: Number, min: 1, max: 10, default: 1 }
}, { _id: false });

const dailyAssessmentSchema = new mongoose.Schema({
  dayNumber: { type: Number, required: true, unique: true, min: 1, max: 16 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, enum: ['MCQ', 'Security', 'Coding', 'Mixed'], default: 'Mixed' },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  durationMinutes: { type: Number, min: 5, max: 120, default: 20 },
  passingPercentage: { type: Number, min: 0, max: 100, default: 60 },
  questions: { type: [questionSchema], required: true, validate: v => v.length >= 1 },
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

const questionResultSchema = new mongoose.Schema({
  questionIndex: { type: Number, required: true },
  selectedOption: { type: Number, required: true },
  correctOption: { type: Number, required: true },
  isCorrect: { type: Boolean, required: true },
  pointsEarned: { type: Number, required: true },
  explanation: { type: String, default: '' }
}, { _id: false });

const assessmentAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyAssessment', required: true },
  dayNumber: { type: Number, required: true, min: 1, max: 16 },
  answers: { type: [Number], required: true },
  score: { type: Number, required: true, min: 0 },
  maxScore: { type: Number, required: true, min: 1 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  passed: { type: Boolean, required: true },
  results: { type: [questionResultSchema], default: [] },
  completedAt: { type: Date, default: Date.now }
}, { timestamps: true });

assessmentAttemptSchema.index({ user: 1, dayNumber: 1 }, { unique: true });

export const DailyAssessment = mongoose.model('DailyAssessment', dailyAssessmentSchema);
export const AssessmentAttempt = mongoose.model('AssessmentAttempt', assessmentAttemptSchema);
