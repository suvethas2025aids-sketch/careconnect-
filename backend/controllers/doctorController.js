import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import { httpError } from '../utils/httpError.js';
import { isValidIsoDate } from '../utils/dateValidation.js';

export async function listDoctors(req, res, next) {
  try {
    const filter = { role: 'doctor', approved: true, active: true };
    if (req.query.specialization) filter.specialization = new RegExp(String(req.query.specialization).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (req.query.search) filter.name = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const doctors = await User.find(filter).select('name specialization bio consultationFee availability');
    res.json({ doctors });
  } catch (error) {
    next(error);
  }
}

export async function getDoctor(req, res, next) {
  try {
    const doctor = await User.findOne({ _id: req.params.id, role: 'doctor', approved: true, active: true })
      .select('name specialization bio consultationFee availability');
    if (!doctor) throw httpError(404, 'Doctor not found');
    res.json({ doctor });
  } catch (error) {
    next(error);
  }
}

export async function setAvailability(req, res, next) {
  try {
    const { date, slots } = req.body;
    if (!isValidIsoDate(date) || !Array.isArray(slots) ||
      slots.length > 30 || slots.some(slot => typeof slot !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot)) ||
      new Set(slots).size !== slots.length) {
      throw httpError(400, 'Provide a valid date and up to 30 unique time slots in HH:MM format');
    }
    if (date < new Date().toISOString().slice(0, 10)) throw httpError(400, 'Availability date cannot be in the past');
    const user = await User.findOne({ _id: req.params.id || req.user.id, role: 'doctor', active: true });
    if (!user) throw httpError(404, 'Doctor account not found');
    const existing = user.availability.findIndex(item => item.date === date);
    if (!slots.length) {
      if (existing >= 0) user.availability.splice(existing, 1);
    } else if (existing >= 0) {
      user.availability[existing].slots = slots;
    } else {
      user.availability.push({ date, slots });
    }
    await user.save();
    res.json({ availability: user.availability, message: 'Availability updated' });
  } catch (error) {
    next(error);
  }
}

export async function assignedPatients(req, res, next) {
  try {
    const appointments = await Appointment.distinct('patient', {
      doctor: req.user.id, status: { $in: ['Confirmed', 'Completed'] }
    });
    const patients = await User.find({ _id: { $in: appointments }, role: 'patient', active: true })
      .select('name email phone');
    res.json({ patients });
  } catch (error) {
    next(error);
  }
}
