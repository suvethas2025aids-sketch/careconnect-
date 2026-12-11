import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MedicalRecord from '../models/MedicalRecord.js';
import Appointment from '../models/Appointment.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';

export async function listRecords(req, res, next) {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) throw httpError(403, 'Medical records are restricted to patients and their doctors');
    const scope = req.user.role === 'patient'
      ? { patient: req.user.id }
      : { patient: { $in: await Appointment.distinct('patient', { doctor: req.user.id, status: { $in: ['Confirmed', 'Completed'] } }) } };
    const records = await MedicalRecord.find(scope)
      .populate('patient', 'name')
      .populate('doctor', 'name specialization')
      .sort({ createdAt: -1 });
    res.json({ records });
  } catch (error) {
    next(error);
  }
}

export async function createRecord(req, res, next) {
  try {
    const { patientId, appointmentId, diagnosis, notes } = req.body;
    let prescriptions = req.body.prescriptions || [];
    if (typeof prescriptions === 'string') {
      try { prescriptions = JSON.parse(prescriptions); }
      catch { throw httpError(400, 'Prescription data is invalid'); }
    }
    if (typeof patientId !== 'string' || typeof diagnosis !== 'string' || !diagnosis.trim() ||
      !Array.isArray(prescriptions) || prescriptions.length > 20 ||
      (notes !== undefined && typeof notes !== 'string')) {
      throw httpError(400, 'Patient, diagnosis, and a valid prescription list are required');
    }
    if (req.file) {
      const signature = await fs.promises.readFile(req.file.path);
      const validFile = req.file.mimetype === 'application/pdf'
        ? signature.subarray(0, 5).toString() === '%PDF-'
        : req.file.mimetype === 'image/png'
          ? signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : req.file.mimetype === 'image/jpeg' && signature[0] === 255 && signature[1] === 216 && signature[2] === 255;
      if (!validFile) throw httpError(400, 'The uploaded file content does not match an accepted document type');
    }
    const appointment = appointmentId
      ? await Appointment.findOne({ _id: appointmentId, doctor: req.user.id, patient: patientId, status: { $in: ['Confirmed', 'Completed'] } })
      : null;
    if (appointmentId && !appointment) throw httpError(403, 'A confirmed or completed appointment with this patient is required');
    if (!appointment) {
      const assigned = await Appointment.exists({
        doctor: req.user.id, patient: patientId, status: { $in: ['Confirmed', 'Completed'] }
      });
      if (!assigned) throw httpError(403, 'You can only create records for your assigned patients');
    }
    for (const prescription of prescriptions) {
      if (!prescription || typeof prescription !== 'object' ||
        typeof prescription.medication !== 'string' || !prescription.medication.trim() ||
        typeof prescription.dosage !== 'string' || !prescription.dosage.trim() ||
        typeof prescription.frequency !== 'string' || !prescription.frequency.trim() ||
        typeof prescription.duration !== 'string' || !prescription.duration.trim()) {
        throw httpError(400, 'Each prescription needs medication, dosage, frequency, and duration');
      }
    }
    const record = await MedicalRecord.create({
      patient: patientId, doctor: req.user.id, appointment: appointment?._id,
      diagnosis: diagnosis.trim(), notes: notes || '',
      prescriptions: prescriptions.slice(0, 20).map(item => ({
        medication: item.medication, dosage: item.dosage,
        frequency: item.frequency, duration: item.duration
      })),
      ...(req.file ? { document: {
        filename: req.file.filename, originalName: req.file.originalname,
        mimetype: req.file.mimetype, size: req.file.size
      } } : {})
    });
    let message = 'Medical record saved';
    try {
      await notify(patientId, prescriptions.length ? 'New prescription available' : 'Medical record updated',
        prescriptions.length ? 'Your doctor has added a new consultation record and prescription.' : 'Your doctor has added a consultation record.',
        prescriptions.length ? 'prescription' : 'medical-record');
    } catch (error) {
      console.error('Medical record saved, but patient notification failed:', error.message);
      message += ', but the patient could not be notified';
    }
    res.status(201).json({ record, message });
  } catch (error) {
    if (req.file && !res.headersSent) fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
}

export async function listPrescriptions(req, res, next) {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) throw httpError(403, 'Prescriptions are restricted to patients and their doctors');
    const scope = req.user.role === 'patient'
      ? { patient: req.user.id }
      : { patient: { $in: await Appointment.distinct('patient', { doctor: req.user.id, status: { $in: ['Confirmed', 'Completed'] } }) } };
    const records = await MedicalRecord.find({ ...scope, 'prescriptions.0': { $exists: true } })
      .populate('patient', 'name')
      .populate('doctor', 'name specialization')
      .sort({ createdAt: -1 });
    res.json({ prescriptions: records });
  } catch (error) {
    next(error);
  }
}

export async function downloadDocument(req, res, next) {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) throw httpError(403, 'Document access is restricted');
    const record = await MedicalRecord.findById(req.params.id).select('patient doctor document');
    if (!record || !record.document?.filename) throw httpError(404, 'Document not found');
    const permitted = req.user.role === 'patient'
      ? String(record.patient) === req.user.id
      : await Appointment.exists({ doctor: req.user.id, patient: record.patient, status: { $in: ['Confirmed', 'Completed'] } });
    if (!permitted) throw httpError(403, 'You cannot access this medical document');
    const filename = path.basename(record.document.filename);
    const fullPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads', filename);
    res.download(fullPath, record.document.originalName, error => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    next(error);
  }
}
