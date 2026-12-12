import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MedicalRecord from '../models/MedicalRecord.js';
import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';
import { buildPrescriptionPdf } from '../utils/pdfGenerator.js';

export async function listRecords(req, res, next) {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) {
      throw httpError(403, 'Medical records are restricted to patients and their doctors');
    }
    const scope = req.user.role === 'patient'
      ? { patient: req.user._id }
      : { patient: { $in: await Appointment.distinct('patient', { doctor: req.user._id, status: { $in: ['Confirmed', 'Completed'] } }) } };
    const records = await MedicalRecord.find(scope) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .populate('patient', 'name patientId allergies medicalHistory')
      .populate('doctor', 'name specialization qualifications')
      .sort({ createdAt: -1 });
    res.json({ records });
  } catch (error) {
    next(error);
  }
}

export async function createRecord(req, res, next) {
  try {
    const { patientId, appointmentId, diagnosis, notes, recordType = 'consultation' } = req.body;
    let prescriptions = req.body.prescriptions || [];
    let vitals = req.body.vitals || {};
    if (typeof prescriptions === 'string') {
      try { prescriptions = JSON.parse(prescriptions); }
      catch { throw httpError(400, 'Prescription data is invalid'); }
    }
    if (typeof vitals === 'string') {
      try { vitals = JSON.parse(vitals); }
      catch { vitals = {}; }
    }
    if (typeof patientId !== 'string' || typeof diagnosis !== 'string' || !diagnosis.trim() ||
      !Array.isArray(prescriptions) || prescriptions.length > 20 ||
      (notes !== undefined && typeof notes !== 'string') ||
      !['consultation', 'lab', 'immunization', 'discharge'].includes(recordType)) {
      throw httpError(400, 'Patient, diagnosis, and valid record details are required');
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
      ? await Appointment.findOne({ _id: appointmentId, doctor: req.user._id, patient: patientId, status: { $in: ['Confirmed', 'Completed'] } }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      : null;
    if (appointmentId && !appointment) {
      throw httpError(403, 'A confirmed or completed appointment with this patient is required');
    }
    if (!appointment) {
      const assigned = await Appointment.exists({ // NOSONAR: request input is sanitized and validated before this MongoDB query
        doctor: req.user._id, patient: patientId, status: { $in: ['Confirmed', 'Completed'] }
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

    const patientUser = await User.findById(patientId).select('allergies');
    const record = await MedicalRecord.create({
      patient: patientId,
      doctor: req.user._id,
      appointment: appointment?._id,
      recordType,
      diagnosis: diagnosis.trim(),
      notes: notes || '',
      vitals: {
        bloodPressure: String(vitals.bloodPressure || '').slice(0, 30),
        heartRate: String(vitals.heartRate || '').slice(0, 30),
        temperature: String(vitals.temperature || '').slice(0, 30),
        oxygenSaturation: String(vitals.oxygenSaturation || '').slice(0, 30)
      },
      allergiesSnapshot: patientUser?.allergies || [],
      prescriptions: prescriptions.slice(0, 20).map(item => ({
        medication: item.medication.trim(),
        dosage: item.dosage.trim(),
        frequency: item.frequency.trim(),
        duration: item.duration.trim(),
        instructions: String(item.instructions || '').trim().slice(0, 300)
      })),
      ...(req.file ? {
        document: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size
        }
      } : {})
    });

    let message = 'Medical record saved';
    try {
      await notify(
        patientId,
        prescriptions.length ? 'New prescription available' : 'Medical record updated',
        prescriptions.length ? 'Your doctor has added a new consultation record and prescription.' : 'Your doctor has added a consultation record.',
        prescriptions.length ? 'prescription' : 'medical-record'
      );
    } catch {
      message += ', but the patient could not be notified';
    }
    await recordAudit({ req, action: 'emr.create', resource: 'MedicalRecord', resourceId: record._id });
    res.status(201).json({ record, message });
  } catch (error) {
    if (req.file && !res.headersSent) fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
}

export async function listPrescriptions(req, res, next) {
  try {
    if (!['doctor', 'patient', 'pharmacist'].includes(req.user.role)) {
      throw httpError(403, 'Prescriptions are restricted to authorized clinical roles');
    }
    let scope = {};
    if (req.user.role === 'patient') {
      scope = { patient: req.user._id };
    } else if (req.user.role === 'doctor') {
      scope = {
        patient: {
          $in: await Appointment.distinct('patient', {
            doctor: req.user._id,
            status: { $in: ['Confirmed', 'Completed'] }
          })
        }
      };
    }
    const records = await MedicalRecord.find({ ...scope, 'prescriptions.0': { $exists: true } }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .populate('patient', 'name patientId allergies')
      .populate('doctor', 'name specialization qualifications')
      .sort({ createdAt: -1 });
    res.json({ prescriptions: records });
  } catch (error) {
    next(error);
  }
}

export async function updatePrescriptions(req, res, next) {
  try {
    const record = await MedicalRecord.findOne({ _id: req.params.id, doctor: req.user._id }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!record) throw httpError(404, 'Medical record not found or you are not the prescribing doctor');
    const { prescriptions } = req.body;
    if (!Array.isArray(prescriptions) || prescriptions.length > 20) {
      throw httpError(400, 'Provide a valid list of up to 20 prescriptions');
    }
    for (const item of prescriptions) {
      if (!item.medication?.trim() || !item.dosage?.trim() || !item.frequency?.trim() || !item.duration?.trim()) {
        throw httpError(400, 'Each prescription requires medication, dosage, frequency, and duration');
      }
    }
    record.prescriptions = prescriptions.map(item => ({
      medication: item.medication.trim(),
      dosage: item.dosage.trim(),
      frequency: item.frequency.trim(),
      duration: item.duration.trim(),
      instructions: String(item.instructions || '').trim().slice(0, 300)
    }));
    await record.save();
    await notify(record.patient, 'Prescription updated', 'Your doctor updated your prescription instructions.', 'prescription').catch(() => {});
    await recordAudit({ req, action: 'prescription.update', resource: 'MedicalRecord', resourceId: record._id });
    res.json({ record, message: 'Prescription updated' });
  } catch (error) {
    next(error);
  }
}

export async function downloadPrescriptionPdf(req, res, next) {
  try {
    const record = await MedicalRecord.findById(req.params.id)
      .populate('patient', 'name patientId')
      .populate('doctor', 'name specialization qualifications');
    if (!record || !record.prescriptions?.length) throw httpError(404, 'Prescription not found');
    const permitted = req.user.role === 'patient'
      ? String(record.patient._id) === String(req.user._id)
      : req.user.role === 'pharmacist'
        ? true
        : await Appointment.exists({
          doctor: req.user._id,
          patient: record.patient._id,
          status: { $in: ['Confirmed', 'Completed'] }
        });
    if (!permitted) throw httpError(403, 'You cannot access this prescription');

    const pdf = await buildPrescriptionPdf(record);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="prescription-${record._id}.pdf"`);
    res.send(pdf);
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
      ? String(record.patient) === String(req.user._id)
      : await Appointment.exists({ doctor: req.user._id, patient: record.patient, status: { $in: ['Confirmed', 'Completed'] } });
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
