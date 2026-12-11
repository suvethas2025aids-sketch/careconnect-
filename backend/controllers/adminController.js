import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import Notification from '../models/Notification.js';
import { httpError } from '../utils/httpError.js';

export async function dashboard(req, res, next) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [patients, doctors, appointments, todaysAppointments, pendingAppointments, completedAppointments, revenue, recentUsers, recentAppointments] = await Promise.all([
      User.countDocuments({ role: 'patient', active: true }),
      User.countDocuments({ role: 'doctor', active: true }),
      Appointment.countDocuments(),
      Appointment.countDocuments({ date: today }),
      Appointment.countDocuments({ status: 'Pending' }),
      Appointment.countDocuments({ status: 'Completed' }),
      Appointment.aggregate([{ $match: { status: 'Completed' } }, { $group: { _id: null, total: { $sum: '$fee' } } }]),
      User.find({ role: { $ne: 'admin' }, active: true }).select('name email role createdAt').sort({ createdAt: -1 }).limit(5),
      Appointment.find().populate('patient', 'name').populate('doctor', 'name specialization').sort({ createdAt: -1 }).limit(6)
    ]);
    res.json({
      stats: { patients, doctors, appointments, todaysAppointments, pendingAppointments, completedAppointments, revenue: revenue[0]?.total || 0 },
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
    const filter = role && ['doctor', 'patient'].includes(role) ? { role, active: true } : { role: { $ne: 'admin' }, active: true };
    const users = await User.find(filter).select('-password -availability').sort({ createdAt: -1 });
    res.json({ users });
  } catch (error) {
    next(error);
  }
}

export async function createDoctor(req, res, next) {
  try {
    const { name, email, password, specialization, phone, consultationFee } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' ||
      typeof password !== 'string' || typeof specialization !== 'string' || !specialization.trim()) {
      throw httpError(400, 'Name, email, password, and specialization are required');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw httpError(400, 'Enter a valid email address');
    if (password.length < 8 || password.length > 72) throw httpError(400, 'Password must be between 8 and 72 characters');
    const doctor = await User.create({
      name: name.trim(), email: email.toLowerCase().trim(),
      password: await bcrypt.hash(password, 12), role: 'doctor',
      specialization: specialization.trim(), phone: phone || '',
      consultationFee: Math.max(0, Number(consultationFee) || 0), approved: true
    });
    res.status(201).json({ user: await User.findById(doctor.id).select('-password -availability'), message: 'Doctor account created' });
  } catch (error) {
    next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const user = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' }, active: true });
    if (!user) throw httpError(404, 'Account not found');
    const wasApproved = user.approved;
    const fields = ['name', 'phone', 'specialization', 'bio', 'consultationFee', 'approved'];
    fields.forEach(field => { if (req.body[field] !== undefined) user[field] = req.body[field]; });
    if (!user.name?.trim()) throw httpError(400, 'Name is required');
    if (user.role === 'doctor' && req.body.approved === true && !user.specialization?.trim()) {
      throw httpError(400, 'Add a doctor specialization before approving this account');
    }
    await user.save();
    let warning = '';
    if (user.role === 'doctor' && !wasApproved && user.approved) {
      try {
        await Notification.create({
          user: user.id,
          title: 'Doctor profile approved',
          message: `${user.name}, your doctor profile is approved and available for appointments.`,
          type: 'doctor'
        });
      } catch (error) {
        console.error('Doctor approval saved, but notification delivery failed:', error.message);
        warning = ' Account updated, but the doctor could not be notified.';
      }
    }
    res.json({ user: await User.findById(user.id).select('-password -availability'), message: `Account updated.${warning}` });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: { $ne: 'admin' }, active: true },
      { active: false },
      { new: true }
    );
    if (!user) throw httpError(404, 'Account not found');
    res.json({ message: 'Account deactivated. Historical medical and appointment records remain protected.' });
  } catch (error) {
    next(error);
  }
}
