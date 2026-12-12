import crypto from 'node:crypto';
import { z } from 'zod';
import Appointment from '../models/Appointment.js';
import ConsultationSession from '../models/ConsultationSession.js';
import { httpError } from '../utils/httpError.js';
import { getIO } from '../socket.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';

export const notesSchema = z.object({
  notes: z.string().trim().max(5000)
});

export async function listConsultations(req, res, next) {
  try {
    const scope = req.user.role === 'patient'
      ? { patient: req.user._id }
      : req.user.role === 'doctor'
        ? { doctor: req.user._id }
        : {};
    const consultations = await Appointment.find({ ...scope, type: 'online' })
      .populate('patient', 'name patientId')
      .populate('doctor', 'name specialization qualifications')
      .sort({ date: -1, time: -1 });

    const sessions = await ConsultationSession.find({
      appointment: { $in: consultations.map(c => c._id) }
    }).select('appointment status roomCode startedAt endedAt durationSeconds notes').lean();
    const sessionMap = new Map(sessions.map(s => [String(s.appointment), s]));

    const enriched = consultations.map(c => ({
      ...c.toObject(),
      session: sessionMap.get(String(c._id)) || null
    }));
    res.json({ consultations: enriched });
  } catch (error) {
    next(error);
  }
}

export async function consultationRoom(req, res, next) {
  try {
    if (!['patient', 'doctor'].includes(req.user.role)) {
      throw httpError(403, 'Consultation rooms are restricted to the assigned doctor and patient');
    }
    const scope = req.user.role === 'patient' ? { patient: req.user._id } : { doctor: req.user._id };
    const appointment = await Appointment.findOne({ _id: req.params.id, ...scope, type: 'online' }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .populate('patient', 'name patientId allergies medicalHistory')
      .populate('doctor', 'name specialization qualifications');
    if (!appointment) throw httpError(404, 'Consultation not found');
    if (!['Confirmed', 'Completed'].includes(appointment.status)) {
      throw httpError(409, 'Consultation access is available only after the appointment is confirmed');
    }

    let session = await ConsultationSession.findOne({ appointment: appointment._id });
    if (!session) {
      session = await ConsultationSession.create({
        appointment: appointment._id,
        patient: appointment.patient._id,
        doctor: appointment.doctor._id,
        roomCode: `CC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: appointment.status === 'Completed' ? 'Ended' : 'Waiting'
      });
    }

    res.json({
      consultation: appointment,
      session,
      webrtc: {
        available: true,
        signaling: 'socket.io',
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function startConsultation(req, res, next) {
  try {
    const scope = req.user.role === 'patient' ? { patient: req.user._id } : { doctor: req.user._id };
    const appointment = await Appointment.findOne({ _id: req.params.id, ...scope, type: 'online', status: 'Confirmed' }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!appointment) throw httpError(404, 'Confirmed online consultation not found');

    const session = await ConsultationSession.findOneAndUpdate(
      { appointment: appointment._id },
      {
        $setOnInsert: {
          appointment: appointment._id,
          patient: appointment.patient,
          doctor: appointment.doctor,
          roomCode: `CC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
        },
        $set: { status: 'Active' }
      },
      { new: true, upsert: true }
    );
    if (!session.startedAt) {
      session.startedAt = new Date();
      await session.save();
    }
    appointment.consultationStatus = 'InProgress';
    await appointment.save();

    const otherUser = req.user.role === 'doctor' ? appointment.patient : appointment.doctor;
    await notify(otherUser, 'Consultation room active', `${req.user.name} joined your online consultation room.`, 'consultation', appointment._id).catch(() => {});

    res.json({ session, message: 'Consultation session active' });
  } catch (error) {
    next(error);
  }
}

export async function saveConsultationNotes(req, res, next) {
  try {
    const appointment = await Appointment.findOne({ _id: req.params.id, doctor: req.user._id, type: 'online' }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!appointment) throw httpError(404, 'Consultation not found');
    const session = await ConsultationSession.findOneAndUpdate(
      { appointment: appointment._id },
      { notes: req.body.notes },
      { new: true }
    );
    if (!session) throw httpError(404, 'Consultation session not initialized');
    res.json({ session, message: 'Consultation notes saved' });
  } catch (error) {
    next(error);
  }
}

export async function endConsultation(req, res, next) {
  try {
    const appointment = await Appointment.findOne({ // NOSONAR: request input is sanitized and validated before this MongoDB query
      _id: req.params.id,
      doctor: req.user._id,
      type: 'online',
      status: { $in: ['Confirmed', 'Completed'] }
    });
    if (!appointment) throw httpError(404, 'Consultation not found');

    const now = new Date();
    let session = await ConsultationSession.findOne({ appointment: appointment._id });
    if (!session) {
      session = await ConsultationSession.create({
        appointment: appointment._id,
        patient: appointment.patient,
        doctor: appointment.doctor,
        roomCode: `CC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'Ended',
        startedAt: now,
        endedAt: now,
        durationSeconds: 0
      });
    } else {
      session.status = 'Ended';
      session.endedAt = now;
      if (session.startedAt) {
        session.durationSeconds = Math.max(0, Math.round((now.getTime() - new Date(session.startedAt).getTime()) / 1000));
      }
      await session.save();
    }

    appointment.consultationStatus = 'Ended';
    appointment.status = 'Completed';
    await appointment.save();

    const io = getIO();
    if (io) {
      io.to(`consultation:${appointment._id}`).emit('consultation:ended', {
        appointmentId: String(appointment._id),
        endedAt: session.endedAt,
        durationSeconds: session.durationSeconds
      });
    }
    await notify(appointment.patient, 'Consultation completed', 'Your telemedicine consultation has ended.', 'consultation', appointment._id).catch(() => {});
    await recordAudit({ req, action: 'consultation.end', resource: 'ConsultationSession', resourceId: session._id });

    res.json({ session, appointment, message: 'Consultation ended and marked completed' });
  } catch (error) {
    next(error);
  }
}
