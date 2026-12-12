import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'global' },
  hospitalName: { type: String, trim: true, maxlength: 120, default: 'CareConnect Medical Center' },
  contactEmail: { type: String, trim: true, maxlength: 120, default: 'support@careconnect.local' },
  contactPhone: { type: String, trim: true, maxlength: 30, default: '+1 (555) 010-2026' },
  address: { type: String, trim: true, maxlength: 300, default: '100 CareConnect Way, Health District' },
  sessionTimeoutMinutes: { type: Number, min: 5, max: 1440, default: 60 },
  allowPublicRegistration: { type: Boolean, default: true },
  maintenanceMode: { type: Boolean, default: false },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

export default mongoose.model('SystemSetting', systemSettingSchema);
