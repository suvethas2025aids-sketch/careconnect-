import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import BookingSlot from '../models/BookingSlot.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { isValidIsoDate } from '../utils/dateValidation.js';

function scopeFor(user) {
  if (user.role === 'patient') return { patient: user.id };
  if (user.role === 'doctor') return { doctor: user.id };
  return {};
}

export async function listAppointments(req, res, next) {
  try {
    const appointments = await Appointment.find(scopeFor(req.user))
      .populate('patient', 'name email phone')
      .populate('doctor', 'name specialization consultationFee')
      .sort({ date: -1, time: -1 });
    res.json({ appointments });
  } catch (error) {
    next(error);
  }
}

export async function createAppointment(req, res, next) {
  let appointment;
  try {
    const { doctorId, date, time, reason, type = 'online' } = req.body;
    if (!mongoose.isValidObjectId(doctorId) || !isValidIsoDate(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '') || typeof reason !== 'string' || !reason.trim() ||
      !['online', 'in-person'].includes(type)) {
      throw httpError(400, 'Choose a doctor, valid date/time, appointment type, and reason');
    }
    const now = new Date();
    if (Number.isNaN(new Date(`${date}T${time}:00`).getTime()) || new Date(`${date}T${time}:00`) <= now) throw httpError(400, 'Appointment must be in the future');
    const doctor = await User.findOne({ _id: doctorId, role: 'doctor', approved: true, active: true });
    if (!doctor) throw httpError(404, 'Doctor not found');
    const day = doctor.availability.find(item => item.date === date);
    if (!day?.slots.includes(time)) throw httpError(409, 'That time is not currently offered by the doctor');
    appointment = await Appointment.create({
      patient: req.user.id, doctor: doctor.id, date, time, reason: reason.trim(),
      type, fee: doctor.consultationFee || 0
    });
    await BookingSlot.create({ doctor: doctor.id, date, time, appointment: appointment.id });
    await notify(doctor.id, 'New appointment request', `${req.user.name} requested an appointment for ${date} at ${time}.`, 'appointment');
    res.status(201).json({ appointment, message: 'Appointment request sent to the doctor' });
  } catch (error) {
    if (appointment) await Promise.all([
      Appointment.findByIdAndDelete(appointment.id),
      BookingSlot.deleteOne({ appointment: appointment.id })
    ]);
    if (error.code === 11000) return next(httpError(409, 'That doctor and time slot has just been booked'));
    next(error);
  }
}

export async function updateAppointment(req, res, next) {
  try {
    const appointment = await Appointment.findOne({ _id: req.params.id, ...scopeFor(req.user) });
    if (!appointment) throw httpError(404, 'Appointment not found');
    const { status, date, time, reason } = req.body;

    if (date !== undefined || time !== undefined) {
      if (req.user.role !== 'patient' || appointment.status !== 'Pending' && appointment.status !== 'Confirmed') {
        throw httpError(403, 'Only the patient can reschedule an active appointment');
      }
      const nextDate = date || appointment.date;
      const nextTime = time || appointment.time;
      if (!isValidIsoDate(nextDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(nextTime) ||
        Number.isNaN(new Date(`${nextDate}T${nextTime}:00`).getTime()) ||
        new Date(`${nextDate}T${nextTime}:00`) <= new Date()) throw httpError(400, 'Choose a future date and valid time');
      if (appointment.date === nextDate && appointment.time === nextTime) {
        throw httpError(400, 'Choose a different appointment date or time');
      }
      const doctor = await User.findById(appointment.doctor);
      if (!doctor?.availability.some(day => day.date === nextDate && day.slots.includes(nextTime))) {
        throw httpError(409, 'That time is not currently offered by the doctor');
      }
      const priorDate = appointment.date;
      const priorTime = appointment.time;
      if (priorDate !== nextDate || priorTime !== nextTime) {
        await BookingSlot.create({ doctor: doctor.id, date: nextDate, time: nextTime, appointment: appointment.id });
        appointment.date = nextDate;
        appointment.time = nextTime;
      }
      appointment.status = 'Pending';
      appointment.reminderSentAt = null;
      try {
        await appointment.save();
      } catch (error) {
        await BookingSlot.deleteOne({ appointment: appointment.id, date: nextDate, time: nextTime });
        throw error;
      }
      let message = 'Appointment rescheduled and sent for confirmation';
      if (priorDate !== nextDate || priorTime !== nextTime) {
        try {
          await BookingSlot.deleteOne({ appointment: appointment.id, date: priorDate, time: priorTime });
        } catch (error) {
          console.error('Appointment rescheduled, but the prior slot could not be released:', error.message);
          message += ', but the prior time could not be released';
        }
      }
      try {
        await notify(doctor.id, 'Appointment rescheduled', `A patient requested ${nextDate} at ${nextTime}.`, 'appointment');
      } catch (error) {
        console.error('Appointment rescheduled, but doctor notification failed:', error.message);
        message += ', but the doctor could not be notified';
      }
      return res.json({ appointment, message });
    }

    if (reason !== undefined && req.user.role === 'patient') appointment.reason = reason;
    let releaseSlot = false;
    let recipient;
    if (status !== undefined) {
      const transitions = req.user.role === 'patient'
        ? { Cancelled: ['Pending', 'Confirmed'] }
        : req.user.role === 'doctor'
          ? { Confirmed: ['Pending'], Rejected: ['Pending'], Completed: ['Confirmed'] }
          : { Pending: ['Confirmed', 'Rejected', 'Cancelled'], Confirmed: ['Pending', 'Cancelled', 'Rejected', 'Completed'], Completed: ['Confirmed'], Cancelled: ['Pending'], Rejected: ['Pending'] };
      if (!transitions[status]?.includes(appointment.status)) throw httpError(400, 'That appointment status change is not allowed');
      appointment.status = status;
      releaseSlot = ['Cancelled', 'Rejected'].includes(status);
      recipient = req.user.role === 'patient' ? appointment.doctor : appointment.patient;
    }
    await appointment.save();
    let message = 'Appointment updated';
    if (releaseSlot) {
      try {
        await BookingSlot.deleteOne({ appointment: appointment.id });
      } catch (error) {
        console.error('Appointment updated, but its slot could not be released:', error.message);
        message += ', but the time slot could not be released';
      }
    }
    if (status !== undefined) {
      try {
        await notify(recipient, `Appointment ${status.toLowerCase()}`, `Appointment for ${appointment.date} at ${appointment.time} is ${status.toLowerCase()}.`, 'appointment');
      } catch (error) {
        console.error('Appointment updated, but notification delivery failed:', error.message);
        message += ', but the other participant could not be notified';
      }
    }
    res.json({ appointment, message });
  } catch (error) {
    if (error.code === 11000) return next(httpError(409, 'That doctor and time slot is already booked'));
    next(error);
  }
}
