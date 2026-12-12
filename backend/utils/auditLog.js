import AuditLog from '../models/AuditLog.js';

export async function recordAudit({
  req,
  actor = req?.user,
  action,
  resource,
  resourceId = '',
  status = 'success',
  details = ''
}) {
  try {
    await AuditLog.create({
      actor: actor?._id || actor?.id || null,
      actorEmail: actor?.email || req?.body?.email || '',
      actorRole: actor?.role || 'anonymous',
      action,
      resource,
      resourceId: resourceId ? String(resourceId) : '',
      status,
      ip: req?.ip || '',
      details: String(details || '').slice(0, 500)
    });
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Audit log error:', error.message);
    }
  }
}
