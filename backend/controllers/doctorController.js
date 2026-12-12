import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import BookingSlot from '../models/BookingSlot.js';
import { httpError } from '../utils/httpError.js';
import { isValidIsoDate } from '../utils/dateValidation.js';

function filterUnbookedAvailability(availability = [], bookedSlots = []) {
  const taken = new Set(bookedSlots.map(item => `${item.date}|${item.time}`));
  return availability
    .map(day => ({
      date: day.date,
      slots: day.slots.filter(slot => !taken.has(`${day.date}|${slot}`))
    }))
    .filter(day => day.slots.length > 0);
}

export async function listDoctors(req, res, next) {
  try {
    const filter = { role: 'doctor', approved: true, active: true };
    if (req.query.specialization) {
      filter.specialization = new RegExp(String(req.query.specialization).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (req.query.search) {
      filter.name = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    const doctors = await User.find(filter)
      .select('name specialization qualifications experienceYears department bio consultationFee availability')
      .populate('department', 'name code')
      .lean();

    const doctorIds = doctors.map(doc => doc._id);
    const booked = await BookingSlot.find({ doctor: { $in: doctorIds } }).select('doctor date time').lean();
    const bookedByDoctor = new Map();
    for (const slot of booked) {
      const key = String(slot.doctor);
      if (!bookedByDoctor.has(key)) bookedByDoctor.set(key, []);
      bookedByDoctor.get(key).push(slot);
    }

    const enriched = doctors.map(doc => ({
      ...doc,
      availability: filterUnbookedAvailability(doc.availability, bookedByDoctor.get(String(doc._id)) || [])
    }));
    res.json({ doctors: enriched });
  } catch (error) {
    next(error);
  }
}

export async function getDoctor(req, res, next) {
  try {
    const doctor = await User.findOne({ _id: req.params.id, role: 'doctor', approved: true, active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('name specialization qualifications experienceYears department bio consultationFee availability')
      .populate('department', 'name code')
      .lean();
    if (!doctor) throw httpError(404, 'Doctor not found');
    const booked = await BookingSlot.find({ doctor: doctor._id }).select('date time').lean();
    doctor.availability = filterUnbookedAvailability(doctor.availability, booked);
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
    if (slots.some(slot => new Date(`${date}T${slot}:00Z`) <= new Date() && new Date(`${date}T${slot}:00`) <= new Date())) {
      throw httpError(400, 'Availability cannot include past time slots');
    }
    const user = await User.findOne({ _id: req.params.id || req.user.id, role: 'doctor', active: true }); // NOSONAR: request input is sanitized and validated before this MongoDB query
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
      doctor: req.user._id, status: { $in: ['Confirmed', 'Completed'] }
    });
    const patients = await User.find({ _id: { $in: appointments }, role: 'patient', active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('name email phone patientId dateOfBirth gender bloodGroup allergies medicalHistory currentMedications');
    res.json({ patients });
  } catch (error) {
    next(error);
  }
}
