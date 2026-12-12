import mongoose from 'mongoose';

const findingSchema = new mongoose.Schema({
  parameter: { type: String, required: true, trim: true, maxlength: 100 },
  value: { type: String, required: true, trim: true, maxlength: 80 },
  unit: { type: String, trim: true, maxlength: 40, default: '' },
  referenceRange: { type: String, trim: true, maxlength: 80, default: '' },
  flag: { type: String, enum: ['Normal', 'High', 'Low', 'Critical'], default: 'Normal' }
}, { _id: false });

const labTestSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
  labStaff: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  testName: { type: String, required: true, trim: true, maxlength: 150 },
  category: { type: String, trim: true, maxlength: 80, default: 'General Pathology' },
  priority: { type: String, enum: ['Routine', 'Urgent', 'STAT'], default: 'Routine' },
  status: {
    type: String,
    enum: ['Requested', 'Sample Collected', 'Processing', 'Completed', 'Cancelled'],
    default: 'Requested'
  },
  sampleCollectedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  resultSummary: { type: String, trim: true, maxlength: 3000, default: '' },
  findings: { type: [findingSchema], default: [] },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  reportDocument: {
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number
  }
}, { timestamps: true });

labTestSchema.index({ patient: 1, createdAt: -1 });
labTestSchema.index({ doctor: 1, status: 1 });

export default mongoose.model('LabTest', labTestSchema);
