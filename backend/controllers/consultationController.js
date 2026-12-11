import Appointment from '../models/Appointment.js';
import { httpError } from '../utils/httpError.js';

export async function listConsultations(req, res, next) {
  try {
    const scope = req.user.role === 'patient' ? { patient: req.user.id }
      : req.user.role === 'doctor' ? { doctor: req.user.id } : {};
    const consultations = await Appointment.find({ ...scope, type: 'online' })
      .populate('patient', 'name')
      .populate('doctor', 'name specialization')
      .sort({ date: -1, time: -1 });
    res.json({ consultations });
  } catch (error) {
    next(error);
  }
}

export async function consultationRoom(req, res, next) {
  try {
    if (req.user.role === 'admin') throw httpError(403, 'Administrators cannot enter patient consultation rooms');
    const scope = req.user.role === 'patient' ? { patient: req.user.id } : { doctor: req.user.id };
    const appointment = await Appointment.findOne({ _id: req.params.id, ...scope, type: 'online' })
      .populate('patient', 'name')
      .populate('doctor', 'name specialization');
    if (!appointment) throw httpError(404, 'Consultation not found');
    if (!['Confirmed', 'Completed'].includes(appointment.status)) throw httpError(409, 'Consultation access is available only after the appointment is confirmed');
    res.json({
      consultation: appointment,
      video: {
        available: false,
        message: 'Live video is not configured. Connect a supported provider adapter using the server-side VIDEO_API_KEY and VIDEO_API_SECRET before enabling live calls.'
      }
    });
  } catch (error) {
    next(error);
  }
}
