import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import Invoice from '../models/Invoice.js';
import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { notify } from '../utils/notify.js';
import { recordAudit } from '../utils/auditLog.js';
import { buildInvoicePdf } from '../utils/pdfGenerator.js';

export const createInvoiceSchema = z.object({
  patientId: z.string().refine(v => mongoose.isValidObjectId(v), 'Invalid patient'),
  appointmentId: z.string().refine(v => !v || mongoose.isValidObjectId(v), 'Invalid appointment').optional().nullable(),
  items: z.array(z.object({
    description: z.string().trim().min(2).max(200),
    category: z.enum(['Consultation', 'Pharmacy', 'Laboratory', 'Procedure', 'Other']).default('Consultation'),
    amount: z.coerce.number().min(0)
  })).min(1),
  tax: z.coerce.number().min(0).default(0),
  discount: z.coerce.number().min(0).default(0)
});

// Strict schema that explicitly rejects raw card numbers or CVVs
export const payInvoiceSchema = z.object({
  paymentMethod: z.enum(['sandbox_card', 'sandbox_upi', 'cash', 'insurance']),
  cardLast4: z.string().regex(/^\d{4}$/, 'Only the last 4 digits may be recorded').optional(),
  sandboxToken: z.string().trim().max(120).optional()
}).strict('Raw card details are never accepted or stored');

export const refundInvoiceSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be positive'),
  reason: z.string().trim().min(3, 'Provide a refund reason').max(300)
});

export async function listInvoices(req, res, next) {
  try {
    const filter = req.user.role === 'patient' ? { patient: req.user._id } : {};
    const invoices = await Invoice.find(filter)
      .populate('patient', 'name email patientId')
      .populate('appointment', 'date time type status')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ invoices });
  } catch (error) {
    next(error);
  }
}

export async function billingSummary(req, res, next) {
  try {
    const [paidAgg, unpaidAgg, refundedAgg, totalInvoices] = await Promise.all([
      Invoice.aggregate([
        { $match: { status: { $in: ['Paid', 'Partially Refunded'] } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      Invoice.aggregate([
        { $match: { status: 'Unpaid' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      Invoice.aggregate([
        { $unwind: '$refunds' },
        { $group: { _id: null, total: { $sum: '$refunds.amount' } } }
      ]),
      Invoice.countDocuments()
    ]);

    const grossCollected = paidAgg[0]?.total || 0;
    const totalRefunded = refundedAgg[0]?.total || 0;

    res.json({
      summary: {
        totalInvoices,
        grossCollected,
        totalRefunded,
        netRevenue: Number((grossCollected - totalRefunded).toFixed(2)),
        pendingAmount: unpaidAgg[0]?.total || 0,
        unpaidCount: unpaidAgg[0]?.count || 0
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function createInvoice(req, res, next) {
  try {
    const { patientId, appointmentId, items, tax, discount } = req.body;
    const patient = await User.findOne({ _id: patientId, role: 'patient', active: true });
    if (!patient) throw httpError(404, 'Patient not found');
    const subtotal = Number(items.reduce((sum, item) => sum + item.amount, 0).toFixed(2));
    const totalAmount = Math.max(0, Number((subtotal + tax - discount).toFixed(2)));
    const invoice = await Invoice.create({
      patient: patient._id,
      appointment: appointmentId || null,
      createdBy: req.user._id,
      items,
      subtotal,
      tax,
      discount,
      totalAmount
    });
    if (appointmentId) {
      await Appointment.updateOne({ _id: appointmentId }, { invoice: invoice._id }).catch(() => {});
    }
    await notify(patient._id, 'New invoice generated', `Invoice ${invoice.invoiceNumber} for $${totalAmount.toFixed(2)} is ready.`, 'billing').catch(() => {});
    await recordAudit({ req, action: 'billing.create_invoice', resource: 'Invoice', resourceId: invoice._id });
    res.status(201).json({ invoice, message: 'Invoice generated' });
  } catch (error) {
    next(error);
  }
}

export async function payInvoice(req, res, next) {
  try {
    const scope = req.user.role === 'patient' ? { patient: req.user._id } : {};
    const invoice = await Invoice.findOne({ _id: req.params.id, ...scope }); // NOSONAR: request input is sanitized and validated before this MongoDB query
    if (!invoice) throw httpError(404, 'Invoice not found');
    if (invoice.status !== 'Unpaid') throw httpError(409, 'This invoice is already settled or void');

    const { paymentMethod, cardLast4 } = req.body;
    const gatewayTransactionId = `SBX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    invoice.status = 'Paid';
    invoice.paymentMethod = paymentMethod;
    invoice.cardLast4 = paymentMethod === 'sandbox_card' ? (cardLast4 || '4242') : '';
    invoice.gatewayTransactionId = gatewayTransactionId;
    invoice.paidAt = new Date();
    await invoice.save();

    if (invoice.appointment) {
      await Appointment.updateOne({ _id: invoice.appointment }, { paymentStatus: 'Paid' }).catch(() => {});
    }

    await notify(
      invoice.patient,
      'Payment confirmed',
      `Payment of $${invoice.totalAmount.toFixed(2)} received for ${invoice.invoiceNumber} (Ref: ${gatewayTransactionId}).`,
      'payment'
    ).catch(() => {});
    await recordAudit({ req, action: 'billing.pay', resource: 'Invoice', resourceId: invoice._id, details: gatewayTransactionId });

    res.json({ invoice, message: `Sandbox payment successful (${gatewayTransactionId})` });
  } catch (error) {
    next(error);
  }
}

export async function refundInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) throw httpError(404, 'Invoice not found');
    if (!['Paid', 'Partially Refunded'].includes(invoice.status)) {
      throw httpError(409, 'Only paid invoices can be refunded');
    }

    const refundedSoFar = invoice.refunds.reduce((sum, item) => sum + item.amount, 0);
    const remaining = Number((invoice.totalAmount - refundedSoFar).toFixed(2));
    if (req.body.amount > remaining) {
      throw httpError(400, `Refund cannot exceed remaining paid balance ($${remaining.toFixed(2)})`);
    }

    const transactionId = `RFND-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    invoice.refunds.push({
      amount: req.body.amount,
      reason: req.body.reason,
      transactionId,
      refundedBy: req.user._id
    });
    const newTotalRefunded = refundedSoFar + req.body.amount;
    invoice.status = newTotalRefunded >= invoice.totalAmount ? 'Refunded' : 'Partially Refunded';
    await invoice.save();

    if (invoice.status === 'Refunded' && invoice.appointment) {
      await Appointment.updateOne({ _id: invoice.appointment }, { paymentStatus: 'Refunded' }).catch(() => {});
    }

    await notify(
      invoice.patient,
      'Refund processed',
      `A refund of $${req.body.amount.toFixed(2)} was processed for ${invoice.invoiceNumber}.`,
      'payment'
    ).catch(() => {});
    await recordAudit({ req, action: 'billing.refund', resource: 'Invoice', resourceId: invoice._id, details: transactionId });

    res.json({ invoice, message: `Refund processed (${transactionId})` });
  } catch (error) {
    next(error);
  }
}

export async function downloadInvoicePdf(req, res, next) {
  try {
    const scope = req.user.role === 'patient' ? { patient: req.user._id } : {};
    const invoice = await Invoice.findOne({ _id: req.params.id, ...scope }) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .populate('patient', 'name email patientId');
    if (!invoice) throw httpError(404, 'Invoice not found');
    const pdf = await buildInvoicePdf(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(pdf);
  } catch (error) {
    next(error);
  }
}
