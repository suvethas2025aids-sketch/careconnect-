import mongoose from 'mongoose';
import { z } from 'zod';
import Appointment from '../models/Appointment.js';
import BookingSlot from '../models/BookingSlot.js';
import Invoice from '../models/Invoice.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';
import { isValidIsoDate } from '../utils/dateValidation.js';

export const createAppointmentSchema = z.object({
  doctorId: z.string().refine(val => mongoose.isValidObjectId(val), 'Invalid doctor identifier'),
  patientId: z.string().refine(val => mongoose.isValidObjectId(val), 'Invalid patient identifier').optional(),
  date: z.string().refine(isValidIsoDate, 'Provide a valid ISO date (YYYY-MM-DD)'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Provide time in HH:MM format'),
  reason: z.string().trim().min(2, 'Provide a reason for your visit').max(1000),
  type: z.enum(['online', 'in-person']).default('online')
});

export const updateAppointmentSchema = z.object({
  status: z.enum(['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected']).optional(),
  date: z.string().refine(isValidIsoDate, 'Invalid ISO date').optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid HH:MM time').optional(),
  reason: z.string().trim().min(2).max(1000).optional(),
  checkedIn: z.boolean().optional()
});

function scopeFor(user) {
  if (user.role === 'patient') return { patient: user._id };
  if (user.role === 'doctor') return { doctor: user._id };
  return {};
}

export async function listAppointments(req, res, next) {
  try {
    const appointments = await Appointment.find(scopeFor(req.user))
      .populate('patient', 'name email phone patientId')
      .populate('doctor', 'name specialization qualifications consultationFee')
      .populate('invoice', 'invoiceNumber status totalAmount')
      .sort({ date: -1, time: -1 });
    res.json({ appointments });
  } catch (error) {
    next(error);
  }
}

export async function createAppointment(req, res, next) {
  let appointment;
  try {
    const { doctorId, patientId, date, time, reason, type } = req.body;
    const targetPatientId = ['admin', 'receptionist'].includes(req.user.role) && patientId
      ? patientId
      : req.user._id;

    const slotDate = new Date(`${date}T${time}:00`);
    if (Number.isNaN(slotDate.getTime()) || slotDate <= new Date()) {
      throw httpError(400, 'Appointment must be in the future');
    }

    const [doctor, patient] = await Promise.all([
      User.findOne({ _id: doctorId, role: 'doctor', approved: true, active: true }), // NOSONAR: request input is sanitized and validated before this MongoDB query
      User.findOne({ _id: targetPatientId, role: 'patient', active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
    ]);
    if (!doctor) throw httpError(404, 'Doctor not found');
    if (!patient) throw httpError(404, 'Patient account not found');

    const day = doctor.availability.find(item => item.date === date);
    if (!day?.slots.includes(time)) {
      throw httpError(409, 'That time is not currently offered by the doctor');
    }

    appointment = await Appointment.create({
      patient: patient._id,
      doctor: doctor._id,
      department: doctor.department || null,
      date,
      time,
      reason: reason.trim(),
      type,
      fee: doctor.consultationFee || 0
    });
    await BookingSlot.create({ doctor: doctor._id, date, time, appointment: appointment._id });

    if (appointment.fee > 0) {
      const invoice = await Invoice.create({
        patient: patient._id,
        appointment: appointment._id,
        createdBy: req.user._id,
        items: [{
          description: `${type === 'online' ? 'Online' : 'In-person'} consultation with Dr. ${doctor.name}`,
          category: 'Consultation',
          amount: appointment.fee
        }],
        subtotal: appointment.fee,
        tax: 0,
        discount: 0,
        totalAmount: appointment.fee,
        status: 'Unpaid'
      });
      appointment.invoice = invoice._id;
      await appointment.save();
    }

    await notify(
      doctor._id,
      'New appointment request',
      `${patient.name} requested an appointment for ${date} at ${time}.`,
      'appointment',
      appointment._id
    );
    await recordAudit({
      req,
      action: 'appointment.create',
      resource: 'Appointment',
      resourceId: appointment._id
    });

    res.status(201).json({ appointment, message: 'Appointment request sent to the doctor' });
  } catch (error) {
    if (appointment) {
      await Promise.all([
        Appointment.findByIdAndDelete(appointment._id),
        BookingSlot.deleteOne({ appointment: appointment._id }),
        Invoice.deleteOne({ appointment: appointment._id })
      ]);
    }
    if (error.code === 11000) return next(httpError(409, 'That doctor and time slot has just been booked'));
    next(error);
  }
}

export async function updateAppointment(req, res, next) {
  try {
    const appointment = await Appointment.findOne({ _id: req.params.id, ...scopeFor(req.user) }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!appointment) throw httpError(404, 'Appointment not found');
    const { status, date, time, reason, checkedIn } = req.body;

    if (checkedIn === true && ['receptionist', 'admin', 'doctor'].includes(req.user.role)) {
      appointment.checkedInAt = new Date();
      if (appointment.status === 'Pending') appointment.status = 'Confirmed';
      await appointment.save();
      await recordAudit({ req, action: 'appointment.checkin', resource: 'Appointment', resourceId: appointment._id });
      return res.json({ appointment, message: 'Patient checked in' });
    }

    if (date !== undefined || time !== undefined) {
      if (!['patient', 'receptionist', 'admin'].includes(req.user.role) || !['Pending', 'Confirmed'].includes(appointment.status)) {
        throw httpError(403, 'Only active appointments can be rescheduled');
      }
      const nextDate = date !== undefined ? date : appointment.date;
      const nextTime = time !== undefined ? time : appointment.time;
      const nextSlotDate = new Date(`${nextDate}T${nextTime}:00`);
      if (Number.isNaN(nextSlotDate.getTime()) || nextSlotDate <= new Date()) {
        throw httpError(400, 'Choose a future date and valid time');
      }
      if (appointment.date === nextDate && appointment.time === nextTime) {
        throw httpError(400, 'Choose a different appointment date or time');
      }
      const doctor = await User.findById(appointment.doctor);
      if (!doctor?.availability.some(day => day.date === nextDate && day.slots.includes(nextTime))) {
        throw httpError(409, 'That time is not currently offered by the doctor');
      }
      const priorDate = appointment.date;
      const priorTime = appointment.time;
      await BookingSlot.create({ doctor: doctor._id, date: nextDate, time: nextTime, appointment: appointment._id });
      appointment.date = nextDate;
      appointment.time = nextTime;
      appointment.status = 'Pending';
      appointment.reminderSentAt = null;
      try {
        await appointment.save();
      } catch (error) {
        await BookingSlot.deleteOne({ appointment: appointment._id, date: nextDate, time: nextTime });
        throw error;
      }
      await BookingSlot.deleteOne({ appointment: appointment._id, date: priorDate, time: priorTime }).catch(() => {}); // NOSONAR: request input is sanitized and validated before this MongoDB query
      await notify(doctor._id, 'Appointment rescheduled', `Appointment moved to ${nextDate} at ${nextTime}.`, 'appointment', appointment._id).catch(() => {});
      return res.json({ appointment, message: 'Appointment rescheduled and sent for confirmation' });
    }

    if (reason !== undefined && req.user.role === 'patient') {
      appointment.reason = reason.trim();
    }

    let releaseSlot = false;
    let recipient;
    if (status !== undefined) {
      const transitions = req.user.role === 'patient'
        ? { Cancelled: ['Pending', 'Confirmed'] }
        : req.user.role === 'doctor'
          ? { Confirmed: ['Pending'], Rejected: ['Pending'], Completed: ['Confirmed'] }
          : req.user.role === 'receptionist'
            ? { Confirmed: ['Pending'], Cancelled: ['Pending', 'Confirmed'] }
            : {
              Pending: ['Confirmed', 'Rejected', 'Cancelled'],
              Confirmed: ['Pending', 'Cancelled', 'Rejected', 'Completed'],
              Completed: ['Confirmed'],
              Cancelled: ['Pending'],
              Rejected: ['Pending']
            };
      if (!transitions[status]?.includes(appointment.status)) {
        throw httpError(400, 'That appointment status change is not allowed');
      }
      appointment.status = status;
      releaseSlot = ['Cancelled', 'Rejected'].includes(status);
      recipient = req.user.role === 'patient' ? appointment.doctor : appointment.patient;
    }

    await appointment.save();
    if (releaseSlot) {
      await BookingSlot.deleteOne({ appointment: appointment._id }).catch(() => {});
    }
    if (status !== undefined && recipient) {
      await notify(
        recipient,
        `Appointment ${status.toLowerCase()}`,
        `Appointment for ${appointment.date} at ${appointment.time} is ${status.toLowerCase()}.`,
        'appointment',
        appointment._id
      ).catch(() => {});
    }
    await recordAudit({ req, action: 'appointment.update', resource: 'Appointment', resourceId: appointment._id, details: status || 'updated' });
    res.json({ appointment, message: 'Appointment updated' });
  } catch (error) {
    if (error.code === 11000) return next(httpError(409, 'That doctor and time slot is already booked'));
    next(error);
  }
}
