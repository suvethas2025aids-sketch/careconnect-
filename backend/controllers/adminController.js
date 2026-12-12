import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import Department from '../models/Department.js';
import Invoice from '../models/Invoice.js';
import Medicine from '../models/Medicine.js';
import LabTest from '../models/LabTest.js';
import Notification from '../models/Notification.js';
import AuditLog from '../models/AuditLog.js';
import SystemSetting from '../models/SystemSetting.js';
import { httpError } from '../utils/httpError.js';
import { recordAudit } from '../utils/auditLog.js';

export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
  role: z.enum(['doctor', 'receptionist', 'pharmacist', 'lab_staff', 'patient']).default('doctor'),
  phone: z.string().trim().max(30).optional().default(''),
  specialization: z.string().trim().max(80).optional().default(''),
  qualifications: z.string().trim().max(200).optional().default(''),
  experienceYears: z.coerce.number().min(0).max(80).optional().default(0),
  consultationFee: z.coerce.number().min(0).optional().default(0),
  department: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid department').optional().nullable()
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  role: z.enum(['doctor', 'patient', 'receptionist', 'pharmacist', 'lab_staff']).optional(),
  specialization: z.string().trim().max(80).optional(),
  qualifications: z.string().trim().max(200).optional(),
  experienceYears: z.coerce.number().min(0).max(80).optional(),
  bio: z.string().trim().max(1000).optional(),
  consultationFee: z.coerce.number().min(0).optional(),
  department: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid department').optional().nullable(),
  approved: z.boolean().optional()
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  description: z.string().trim().max(500).optional().default(''),
  headDoctor: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid head doctor').optional().nullable(),
  phone: z.string().trim().max(30).optional().default(''),
  active: z.boolean().optional()
});

export const settingsSchema = z.object({
  hospitalName: z.string().trim().min(2).max(120).optional(),
  contactEmail: z.string().trim().email().max(120).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  sessionTimeoutMinutes: z.coerce.number().min(5).max(1440).optional(),
  allowPublicRegistration: z.boolean().optional(),
  maintenanceMode: z.boolean().optional()
});

export async function dashboard(req, res, next) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [
      patients,
      doctors,
      staffCount,
      appointments,
      todaysAppointments,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      cancelledAppointments,
      estimatedRevenueAgg,
      invoiceRevenueAgg,
      monthlyTrends,
      departmentStats,
      doctorList,
      lowStockMedicines,
      pendingLabTests,
      recentUsers,
      recentAppointments
    ] = await Promise.all([
      User.countDocuments({ role: 'patient', active: true }),
      User.countDocuments({ role: 'doctor', active: true }),
      User.countDocuments({ role: { $in: ['receptionist', 'pharmacist', 'lab_staff'] }, active: true }),
      Appointment.countDocuments(),
      Appointment.countDocuments({ date: today }),
      Appointment.countDocuments({ status: 'Pending' }),
      Appointment.countDocuments({ status: 'Confirmed' }),
      Appointment.countDocuments({ status: 'Completed' }),
      Appointment.countDocuments({ status: { $in: ['Cancelled', 'Rejected'] } }),
      Appointment.aggregate([{ $match: { status: 'Completed' } }, { $group: { _id: null, total: { $sum: '$fee' } } }]),
      Invoice.aggregate([
        { $match: { status: { $in: ['Paid', 'Partially Refunded'] } } },
        {
          $project: {
            netAmount: {
              $subtract: ['$totalAmount', { $ifNull: [{ $sum: '$refunds.amount' }, 0] }]
            }
          }
        },
        { $group: { _id: null, total: { $sum: '$netAmount' } } }
      ]),
      Appointment.aggregate([
        {
          $group: {
            _id: { $substr: ['$date', 0, 7] },
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $in: ['$status', ['Cancelled', 'Rejected']] }, 1, 0] } }
          }
        },
        { $sort: { _id: -1 } },
        { $limit: 6 }
      ]),
      Appointment.aggregate([
        { $lookup: { from: 'users', localField: 'doctor', foreignField: '_id', as: 'doc' } },
        { $unwind: { path: '$doc', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: { $ifNull: ['$doc.specialization', 'General'] },
            appointments: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } }
          }
        },
        { $sort: { appointments: -1 } },
        { $limit: 8 }
      ]),
      User.find({ role: 'doctor', active: true, approved: true }).select('availability').lean(),
      Medicine.countDocuments({ active: true, $expr: { $lte: ['$stock', '$lowStockThreshold'] } }),
      LabTest.countDocuments({ status: { $in: ['Requested', 'Sample Collected', 'Processing'] } }),
      User.find({ role: { $ne: 'admin' }, active: true }).select('name email role createdAt').sort({ createdAt: -1 }).limit(5),
      Appointment.find().populate('patient', 'name patientId').populate('doctor', 'name specialization').sort({ createdAt: -1 }).limit(6)
    ]);

    const openSlotsCount = doctorList.reduce((acc, doc) => {
      const futureDays = (doc.availability || []).filter(day => day.date >= today);
      return acc + futureDays.reduce((s, day) => s + (day.slots?.length || 0), 0);
    }, 0);
    const doctorsWithAvailability = doctorList.filter(doc =>
      (doc.availability || []).some(day => day.date >= today && day.slots?.length > 0)
    ).length;

    const invoiceRevenue = invoiceRevenueAgg[0]?.total || 0;
    const estimatedRevenue = estimatedRevenueAgg[0]?.total || 0;

    res.json({
      stats: {
        patients,
        doctors,
        staffCount,
        appointments,
        todaysAppointments,
        pendingAppointments,
        confirmedAppointments,
        completedAppointments,
        cancelledAppointments,
        revenue: invoiceRevenue > 0 ? invoiceRevenue : estimatedRevenue,
        paidRevenue: invoiceRevenue,
        estimatedRevenue,
        lowStockMedicines,
        pendingLabTests,
        doctorsWithAvailability,
        openSlotsCount
      },
      monthlyTrends: monthlyTrends.reverse(),
      departmentStats: departmentStats.map(d => ({
        department: d._id || 'General',
        appointments: d.appointments,
        completed: d.completed
      })),
      recentUsers,
      recentAppointments
    });
  } catch (error) {
    next(error);
  }
}

export async function listUsers(req, res, next) {
  try {
    const role = req.query.role;
    const allowedRoles = ['doctor', 'patient', 'receptionist', 'pharmacist', 'lab_staff'];
    const filter = role && allowedRoles.includes(role)
      ? { role, active: true }
      : { role: { $ne: 'admin' }, active: true };
    const users = await User.find(filter) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('-password -availability -refreshTokenHash -refreshTokenExpiresAt -passwordResetTokenHash -passwordResetExpiresAt')
      .populate('department', 'name code')
      .sort({ createdAt: -1 });
    res.json({ users });
  } catch (error) {
    next(error);
  }
}

export async function createStaff(req, res, next) {
  try {
    const {
      name, email, password, role, phone, specialization, qualifications, experienceYears, consultationFee, department
    } = req.body;
    if (role === 'doctor' && !specialization?.trim()) {
      throw httpError(400, 'Specialization is required for doctor accounts');
    }
    const created = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: await bcrypt.hash(password, 12),
      role,
      phone: phone || '',
      specialization: role === 'doctor' ? specialization.trim() : '',
      qualifications: role === 'doctor' ? (qualifications || '') : '',
      experienceYears: role === 'doctor' ? (experienceYears || 0) : 0,
      consultationFee: role === 'doctor' ? Math.max(0, Number(consultationFee) || 0) : 0,
      department: department || null,
      approved: true
    });
    await recordAudit({ req, action: 'admin.create_user', resource: 'User', resourceId: created._id, details: role });
    const user = await User.findById(created._id)
      .select('-password -availability -refreshTokenHash -refreshTokenExpiresAt')
      .populate('department', 'name code');
    res.status(201).json({ user, message: `${role.replace('_', ' ')} account created` });
  } catch (error) {
    next(error);
  }
}

export async function createDoctor(req, res, next) {
  req.body.role = 'doctor';
  return createStaff(req, res, next);
}

export async function updateUser(req, res, next) {
  try {
    const user = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' }, active: true }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!user) throw httpError(404, 'Account not found');
    const wasApproved = user.approved;
    const fields = ['name', 'phone', 'role', 'specialization', 'qualifications', 'experienceYears', 'bio', 'consultationFee', 'department', 'approved'];
    fields.forEach(field => {
      if (req.body[field] !== undefined) user[field] = req.body[field];
    });
    if (!user.name?.trim()) throw httpError(400, 'Name is required');
    if (user.role === 'doctor' && req.body.approved === true && !user.specialization?.trim()) {
      throw httpError(400, 'Add a doctor specialization before approving this account');
    }
    await user.save();
    let warning = '';
    if (user.role === 'doctor' && !wasApproved && user.approved) {
      try {
        await Notification.create({
          user: user._id,
          title: 'Doctor profile approved',
          message: `${user.name}, your doctor profile is approved and available for appointments.`,
          type: 'doctor'
        });
      } catch {
        warning = ' Account updated, but the doctor could not be notified.';
      }
    }
    await recordAudit({ req, action: 'admin.update_user', resource: 'User', resourceId: user._id });
    const updated = await User.findById(user._id)
      .select('-password -availability -refreshTokenHash -refreshTokenExpiresAt')
      .populate('department', 'name code');
    res.json({ user: updated, message: `Account updated.${warning}` });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const user = await User.findOneAndUpdate( // NOSONAR: request input is sanitized and validated before this MongoDB query
      { _id: req.params.id, role: { $ne: 'admin' }, active: true },
      { active: false, $inc: { tokenVersion: 1 }, refreshTokenHash: null },
      { new: true }
    );
    if (!user) throw httpError(404, 'Account not found');
    await recordAudit({ req, action: 'admin.deactivate_user', resource: 'User', resourceId: user._id });
    res.json({ message: 'Account deactivated. Historical medical and appointment records remain protected.' });
  } catch (error) {
    next(error);
  }
}

export async function listDepartments(req, res, next) {
  try {
    const departments = await Department.find({ active: true })
      .populate('headDoctor', 'name specialization')
      .sort({ name: 1 });
    res.json({ departments });
  } catch (error) {
    next(error);
  }
}

export async function createDepartment(req, res, next) {
  try {
    const department = await Department.create({
      name: req.body.name,
      code: req.body.code,
      description: req.body.description,
      headDoctor: req.body.headDoctor,
      phone: req.body.phone,
      active: req.body.active
    });
    await recordAudit({ req, action: 'admin.create_department', resource: 'Department', resourceId: department._id });
    res.status(201).json({ department, message: 'Department created' });
  } catch (error) {
    next(error);
  }
}

export async function updateDepartment(req, res, next) {
  try {
    const updates = {};
    for (const field of ['name', 'code', 'description', 'headDoctor', 'phone', 'active']) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }
    const department = await Department.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!department) throw httpError(404, 'Department not found');
    await recordAudit({ req, action: 'admin.update_department', resource: 'Department', resourceId: department._id });
    res.json({ department, message: 'Department updated' });
  } catch (error) {
    next(error);
  }
}

export async function deleteDepartment(req, res, next) {
  try {
    const department = await Department.findByIdAndUpdate(req.params.id, { active: false }, { new: true });
    if (!department) throw httpError(404, 'Department not found');
    res.json({ message: 'Department archived' });
  } catch (error) {
    next(error);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const logs = await AuditLog.find()
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ logs });
  } catch (error) {
    next(error);
  }
}

export async function getSettings(req, res, next) {
  try {
    let settings = await SystemSetting.findOne({ key: 'global' });
    if (!settings) settings = await SystemSetting.create({ key: 'global' });
    res.json({ settings });
  } catch (error) {
    next(error);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const settings = await SystemSetting.findOneAndUpdate(
      { key: 'global' },
      { ...req.body, updatedBy: req.user._id },
      { new: true, upsert: true, runValidators: true }
    );
    await recordAudit({ req, action: 'admin.update_settings', resource: 'SystemSetting', resourceId: settings._id });
    res.json({ settings, message: 'System settings saved' });
  } catch (error) {
    next(error);
  }
}
