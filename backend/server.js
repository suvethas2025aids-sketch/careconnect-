import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/db.js';
import User from './models/User.js';
import BookingSlot from './models/BookingSlot.js';
import Notification from './models/Notification.js';
import { sendAppointmentReminders } from './utils/reminders.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import doctorRoutes from './routes/doctors.js';
import patientRoutes from './routes/patients.js';
import appointmentRoutes from './routes/appointments.js';
import medicalRecordRoutes from './routes/medicalRecords.js';
import prescriptionRoutes from './routes/prescriptions.js';
import notificationRoutes from './routes/notifications.js';
import consultationRoutes from './routes/consultations.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const required = ['MONGODB_URI', 'JWT_SECRET', 'CLIENT_URL'];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters long');
  process.exit(1);
}

const app = express();
const allowedOrigins = process.env.CLIENT_URL.split(',').map(origin => origin.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('Origin is not allowed by CORS'));
  }
}));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/consultations', consultationRoutes);
app.use(notFound);
app.use(errorHandler);

async function start() {
  await connectDatabase();
  await User.init();
  await BookingSlot.init();
  await Notification.init();
  await sendAppointmentReminders();
  const reminderTimer = setInterval(() => {
    sendAppointmentReminders().catch(error => console.error('Appointment reminder check failed:', error.message));
  }, 15 * 60 * 1000);
  reminderTimer.unref();
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (!existing) {
      if (process.env.ADMIN_PASSWORD.length < 12 || process.env.ADMIN_PASSWORD.length > 72) {
        throw new Error('ADMIN_PASSWORD must be between 12 and 72 characters');
      }
      await User.create({
        name: 'CareConnect Administrator', email,
        password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
        role: 'admin', approved: true
      });
      console.log('Bootstrap administrator created');
    }
  }
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => console.log(`CareConnect API listening on port ${port}`));
}

start().catch(error => {
  console.error('Server startup failed:', error.message);
  process.exit(1);
});
