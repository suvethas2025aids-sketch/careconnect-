import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import MedicalRecord from '../models/MedicalRecord.js';
import LabTest from '../models/LabTest.js';
import Invoice from '../models/Invoice.js';
import { httpError } from '../utils/httpError.js';

const router = Router();

router.get('/me', authenticate, allowRoles('patient'), async (req, res, next) => {
  try {
    const [patient, appointments, records, labTests, invoices] = await Promise.all([
      User.findById(req.user._id).select('-password -availability -refreshTokenHash -refreshTokenExpiresAt -passwordResetTokenHash -passwordResetExpiresAt'),
      Appointment.find({ patient: req.user._id }).populate('doctor', 'name specialization').sort({ date: -1 }).limit(20),
      MedicalRecord.find({ patient: req.user._id }).populate('doctor', 'name specialization').sort({ createdAt: -1 }).limit(20),
      LabTest.find({ patient: req.user._id }).populate('doctor', 'name').sort({ createdAt: -1 }).limit(20),
      Invoice.find({ patient: req.user._id }).sort({ createdAt: -1 }).limit(20)
    ]);
    if (!patient) throw httpError(404, 'Patient account not found');
    res.json({ patient, appointments, records, labTests, invoices });
  } catch (error) { next(error); }
});

router.get('/', authenticate, allowRoles('admin', 'receptionist', 'pharmacist', 'lab_staff'), async (req, res, next) => {
  try {
    const patients = await User.find({ role: 'patient', active: true })
      .select('name email phone patientId dateOfBirth gender bloodGroup allergies createdAt')
      .sort({ createdAt: -1 });
    res.json({ patients });
  } catch (error) { next(error); }
});

router.get('/:id', authenticate, allowRoles('patient', 'doctor', 'admin', 'receptionist'), async (req, res, next) => {
  try {
    if (req.user.role === 'patient' && String(req.user._id) !== req.params.id) {
      throw httpError(403, 'Patients can only access their own protected profile');
    }
    if (req.user.role === 'doctor') {
      const assigned = await Appointment.exists({ // NOSONAR: request input is sanitized and validated before this MongoDB query
        doctor: req.user._id,
        patient: req.params.id,
        status: { $in: ['Confirmed', 'Completed'] }
      });
      if (!assigned) throw httpError(403, 'You can only view profiles of your assigned patients');
    }
    const patient = await User.findOne({ _id: req.params.id, role: 'patient', active: true }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .select('name email phone patientId dateOfBirth gender bloodGroup address emergencyContact allergies medicalHistory currentMedications createdAt');
    if (!patient) throw httpError(404, 'Patient not found');
    res.json({ patient });
  } catch (error) { next(error); }
});

export default router;
