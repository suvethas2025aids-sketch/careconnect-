import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  headDoctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  active: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model('Department', departmentSchema);
