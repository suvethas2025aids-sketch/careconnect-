import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import doctorRoutes from './routes/doctors.js';
import patientRoutes from './routes/patients.js';
import appointmentRoutes from './routes/appointments.js';
import medicalRecordRoutes from './routes/medicalRecords.js';
import prescriptionRoutes from './routes/prescriptions.js';
import notificationRoutes from './routes/notifications.js';
import consultationRoutes from './routes/consultations.js';
import assessmentRoutes from './routes/assessments.js';
import aiRoutes from './routes/ai.js';
import pharmacyRoutes from './routes/pharmacy.js';
import labRoutes from './routes/lab.js';
import billingRoutes from './routes/billing.js';
import departmentRoutes from './routes/departments.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { sanitizeRequest } from './middleware/sanitize.js';

function removeTrailingSlashes(value) {
  let normalized = value || '';
  while (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return normalized;
}

export function getAllowedOrigins() {
  return (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map(origin => removeTrailingSlashes(origin.trim()))
    .filter(Boolean);
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: process.env.NODE_ENV === 'production',
    contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false
  }));

  const allowedOrigins = getAllowedOrigins();
  app.use(cors({
    origin(origin, callback) {
      const normalizedOrigin = removeTrailingSlashes(origin);
      const localDevelopmentOrigin = process.env.NODE_ENV !== 'production' &&
        /^http:\/\/(localhost|127\.0\.0\.1):(5173|5174|5175|5176|5177|5178|5179)$/.test(normalizedOrigin || '');
      if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin) || localDevelopmentOrigin) {
        return callback(null, true);
      }
      callback(new Error('Origin is not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
  }));

  app.use('/api', apiLimiter);
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(sanitizeRequest);

  app.get('/api/health', (req, res) => {
    const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    res.json({
      status: 'ok',
      database: dbStates[mongoose.connection.readyState] || 'unknown',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/doctors', doctorRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/medical-records', medicalRecordRoutes);
  app.use('/api/prescriptions', prescriptionRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/consultations', consultationRoutes);
  app.use('/api/assessments', assessmentRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/pharmacy', pharmacyRoutes);
  app.use('/api/lab', labRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/departments', departmentRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
