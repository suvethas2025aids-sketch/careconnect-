import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  actorEmail: { type: String, default: '' },
  actorRole: { type: String, default: 'anonymous' },
  action: { type: String, required: true, maxlength: 100 },
  resource: { type: String, required: true, maxlength: 100 },
  resourceId: { type: String, default: '', maxlength: 100 },
  status: { type: String, enum: ['success', 'failure', 'denied'], default: 'success' },
  ip: { type: String, default: '' },
  details: { type: String, default: '', maxlength: 500 }
}, { timestamps: true });

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });

export default mongoose.model('AuditLog', auditLogSchema);
