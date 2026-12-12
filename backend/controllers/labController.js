import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import LabTest from '../models/LabTest.js';
import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';

export const createLabTestSchema = z.object({
  patientId: z.string().refine(v => mongoose.isValidObjectId(v), 'Invalid patient'),
  appointmentId: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid appointment').optional().nullable(),
  testName: z.string().trim().min(2).max(150),
  category: z.string().trim().max(80).optional().default('General Pathology'),
  priority: z.enum(['Routine', 'Urgent', 'STAT']).default('Routine'),
  notes: z.string().trim().max(2000).optional().default('')
});

export const updateLabStatusSchema = z.object({
  status: z.enum(['Requested', 'Sample Collected', 'Processing', 'Completed', 'Cancelled']),
  notes: z.string().trim().max(2000).optional()
});

export async function listLabTests(req, res, next) {
  try {
    let filter = {};
    if (req.user.role === 'patient') {
      filter = { patient: req.user._id };
    } else if (req.user.role === 'doctor') {
      const patientIds = await Appointment.distinct('patient', {
        doctor: req.user._id,
        status: { $in: ['Confirmed', 'Completed'] }
      });
      filter = { $or: [{ doctor: req.user._id }, { patient: { $in: patientIds } }] };
    }
    const tests = await LabTest.find(filter)
      .populate('patient', 'name patientId')
      .populate('doctor', 'name specialization')
      .populate('labStaff', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ tests });
  } catch (error) {
    next(error);
  }
}

export async function createLabTest(req, res, next) {
  try {
    const { patientId, appointmentId, testName, category, priority, notes } = req.body;
    const patient = await User.findOne({ _id: patientId, role: 'patient', active: true });
    if (!patient) throw httpError(404, 'Patient not found');
    if (req.user.role === 'doctor') {
      const assigned = await Appointment.exists({
        doctor: req.user._id,
        patient: patientId,
        status: { $in: ['Confirmed', 'Completed'] }
      });
      if (!assigned) throw httpError(403, 'You can only order lab tests for your assigned patients');
    }
    const test = await LabTest.create({
      patient: patientId,
      doctor: req.user._id,
      appointment: appointmentId || null,
      testName,
      category,
      priority,
      notes
    });
    await notify(patientId, 'Lab test ordered', `A ${testName} lab test has been requested by Dr. ${req.user.name}.`, 'lab').catch(() => {});
    await recordAudit({ req, action: 'lab.request', resource: 'LabTest', resourceId: test._id });
    res.status(201).json({ test, message: 'Lab test requested' });
  } catch (error) {
    next(error);
  }
}

export async function updateLabStatus(req, res, next) {
  try {
    const test = await LabTest.findById(req.params.id);
    if (!test) throw httpError(404, 'Lab test not found');
    const { status, notes } = req.body;
    test.status = status;
    test.labStaff = req.user._id;
    if (status === 'Sample Collected' && !test.sampleCollectedAt) test.sampleCollectedAt = new Date();
    if (status === 'Completed' && !test.completedAt) test.completedAt = new Date();
    if (notes !== undefined) test.notes = notes;
    await test.save();
    await notify(test.patient, `Lab test ${status.toLowerCase()}`, `${test.testName} status updated to ${status}.`, 'lab').catch(() => {});
    await recordAudit({ req, action: 'lab.status', resource: 'LabTest', resourceId: test._id, details: status });
    res.json({ test, message: 'Lab test status updated' });
  } catch (error) {
    next(error);
  }
}

export async function submitLabResults(req, res, next) {
  try {
    const test = await LabTest.findById(req.params.id);
    if (!test) throw httpError(404, 'Lab test not found');

    const { resultSummary, notes } = req.body;
    let findings = req.body.findings || [];
    if (typeof findings === 'string') {
      try { findings = JSON.parse(findings); }
      catch { throw httpError(400, 'Findings payload is invalid'); }
    }
    if (typeof resultSummary !== 'string' || !resultSummary.trim()) {
      throw httpError(400, 'Result summary is required');
    }

    if (req.file) {
      const signature = await fs.promises.readFile(req.file.path);
      const validFile = req.file.mimetype === 'application/pdf'
        ? signature.subarray(0, 5).toString() === '%PDF-'
        : req.file.mimetype === 'image/png'
          ? signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : req.file.mimetype === 'image/jpeg' && signature[0] === 255 && signature[1] === 216 && signature[2] === 255;
      if (!validFile) throw httpError(400, 'Uploaded report file content does not match accepted types');
      test.reportDocument = {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size
      };
    }

    test.resultSummary = resultSummary.trim();
    if (notes !== undefined) test.notes = String(notes);
    test.findings = Array.isArray(findings) ? findings.slice(0, 30) : [];
    test.status = 'Completed';
    test.labStaff = req.user._id;
    test.completedAt = new Date();
    await test.save();

    await Promise.all([
      notify(test.patient, 'Lab results available', `Results for ${test.testName} are ready to view.`, 'lab'),
      notify(test.doctor, 'Lab report completed', `Lab results for ${test.testName} are ready.`, 'lab')
    ]).catch(() => {});
    await recordAudit({ req, action: 'lab.results', resource: 'LabTest', resourceId: test._id });

    res.json({ test, message: 'Lab results published' });
  } catch (error) {
    if (req.file && !res.headersSent) fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
}

export async function downloadLabReport(req, res, next) {
  try {
    const test = await LabTest.findById(req.params.id);
    if (!test || !test.reportDocument?.filename) throw httpError(404, 'Lab report not found');

    let permitted = ['lab_staff', 'admin'].includes(req.user.role);
    if (req.user.role === 'patient') permitted = String(test.patient) === String(req.user._id);
    if (req.user.role === 'doctor') {
      permitted = String(test.doctor) === String(req.user._id) || Boolean(await Appointment.exists({
        doctor: req.user._id,
        patient: test.patient,
        status: { $in: ['Confirmed', 'Completed'] }
      }));
    }
    if (!permitted) throw httpError(403, 'You cannot access this lab report');

    const filename = path.basename(test.reportDocument.filename);
    const fullPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads', filename);
    res.download(fullPath, test.reportDocument.originalName, error => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    next(error);
  }
}
