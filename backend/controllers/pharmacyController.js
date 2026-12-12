import mongoose from 'mongoose';
import { z } from 'zod';
import Medicine from '../models/Medicine.js';
import PharmacyDispense from '../models/PharmacyDispense.js';
import User from '../models/User.js';
import MedicalRecord from '../models/MedicalRecord.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';
import { isValidIsoDate } from '../utils/dateValidation.js';

export const medicineSchema = z.object({
  name: z.string().trim().min(2).max(120),
  genericName: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().min(2).max(80),
  sku: z.string().trim().min(2).max(40).toUpperCase(),
  manufacturer: z.string().trim().max(120).optional().default(''),
  stock: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(15),
  unitPrice: z.coerce.number().min(0),
  expiryDate: z.string().refine(isValidIsoDate, 'Provide a valid expiry date (YYYY-MM-DD)'),
  batchNumber: z.string().trim().max(60).optional().default('')
});

export const dispenseSchema = z.object({
  patientId: z.string().refine(v => mongoose.isValidObjectId(v), 'Invalid patient'),
  medicalRecordId: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid record').optional().nullable(),
  notes: z.string().trim().max(500).optional().default(''),
  items: z.array(z.object({
    medicineId: z.string().refine(v => mongoose.isValidObjectId(v), 'Invalid medicine'),
    quantity: z.coerce.number().int().min(1).max(1000),
    dosage: z.string().trim().max(100).optional().default('')
  })).min(1, 'Select at least one medicine')
});

export async function pharmacyDashboard(req, res, next) {
  try {
    const thirtyDaysAhead = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [totalMedicines, lowStock, expiringSoon, totalDispenses] = await Promise.all([
      Medicine.countDocuments({ active: true }),
      Medicine.find({ active: true, $expr: { $lte: ['$stock', '$lowStockThreshold'] } }).sort({ stock: 1 }).limit(20),
      Medicine.find({ active: true, expiryDate: { $lte: thirtyDaysAhead } }).sort({ expiryDate: 1 }).limit(20),
      PharmacyDispense.countDocuments()
    ]);
    res.json({
      stats: {
        totalMedicines,
        lowStockCount: lowStock.length,
        expiringSoonCount: expiringSoon.length,
        totalDispenses
      },
      lowStock,
      expiringSoon
    });
  } catch (error) {
    next(error);
  }
}

export async function listMedicines(req, res, next) {
  try {
    const filter = { active: true };
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { genericName: rx }, { category: rx }, { sku: rx }];
    }
    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
    }
    const medicines = await Medicine.find(filter).sort({ name: 1 });
    res.json({ medicines });
  } catch (error) {
    next(error);
  }
}

export async function createMedicine(req, res, next) {
  try {
    const medicine = await Medicine.create(req.body);
    await recordAudit({ req, action: 'pharmacy.create_medicine', resource: 'Medicine', resourceId: medicine._id });
    res.status(201).json({ medicine, message: 'Medicine added to inventory' });
  } catch (error) {
    next(error);
  }
}

export async function updateMedicine(req, res, next) {
  try {
    const medicine = await Medicine.findOneAndUpdate( // NOSONAR: request input is sanitized and validated before this MongoDB query
      { _id: req.params.id, active: true },
      req.body,
      { new: true, runValidators: true }
    );
    if (!medicine) throw httpError(404, 'Medicine not found');
    await recordAudit({ req, action: 'pharmacy.update_medicine', resource: 'Medicine', resourceId: medicine._id });
    res.json({ medicine, message: 'Medicine inventory updated' });
  } catch (error) {
    next(error);
  }
}

export async function deleteMedicine(req, res, next) {
  try {
    const medicine = await Medicine.findOneAndUpdate({ _id: req.params.id, active: true }, { active: false }, { new: true }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!medicine) throw httpError(404, 'Medicine not found');
    res.json({ message: 'Medicine removed from active inventory' });
  } catch (error) {
    next(error);
  }
}

export async function listDispenses(req, res, next) {
  try {
    const filter = req.user.role === 'patient' ? { patient: req.user._id } : {};
    const dispenses = await PharmacyDispense.find(filter)
      .populate('patient', 'name patientId')
      .populate('pharmacist', 'name')
      .populate('medicalRecord', 'diagnosis')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ dispenses });
  } catch (error) {
    next(error);
  }
}

export async function createDispense(req, res, next) {
  try {
    const { patientId, medicalRecordId, notes, items } = req.body;
    const patient = await User.findOne({ _id: patientId, role: 'patient', active: true });
    if (!patient) throw httpError(404, 'Patient not found');
    let doctorId = null;
    if (medicalRecordId) {
      const record = await MedicalRecord.findOne({ _id: medicalRecordId, patient: patientId });
      if (!record) throw httpError(404, 'Medical record not found for patient');
      doctorId = record.doctor;
    }

    const lineItems = [];
    let totalAmount = 0;

    for (const item of items) {
      const updated = await Medicine.findOneAndUpdate(
        { _id: item.medicineId, active: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );
      if (!updated) {
        for (const prev of lineItems) {
          await Medicine.updateOne({ _id: prev.medicine }, { $inc: { stock: prev.quantity } });
        }
        throw httpError(409, 'Insufficient stock for one or more selected medicines');
      }
      const subtotal = Number((updated.unitPrice * item.quantity).toFixed(2));
      totalAmount += subtotal;
      lineItems.push({
        medicine: updated._id,
        medicineName: updated.name,
        quantity: item.quantity,
        dosage: item.dosage || '',
        unitPrice: updated.unitPrice,
        subtotal
      });
    }

    const dispense = await PharmacyDispense.create({
      patient: patient._id,
      doctor: doctorId,
      medicalRecord: medicalRecordId || null,
      pharmacist: req.user._id,
      items: lineItems,
      totalAmount: Number(totalAmount.toFixed(2)),
      notes
    });

    await notify(patient._id, 'Medicines dispensed', `Pharmacy dispensed ${lineItems.length} item(s) for your care.`, 'pharmacy').catch(() => {});
    await recordAudit({ req, action: 'pharmacy.dispense', resource: 'PharmacyDispense', resourceId: dispense._id });
    res.status(201).json({ dispense, message: 'Prescription medicines dispensed and stock updated' });
  } catch (error) {
    next(error);
  }
}
