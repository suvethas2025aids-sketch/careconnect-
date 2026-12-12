import 'dotenv/config';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/db.js';
import { createApp, getAllowedOrigins } from './app.js';
import { initSocket } from './socket.js';
import User from './models/User.js';
import BookingSlot from './models/BookingSlot.js';
import Notification from './models/Notification.js';
import Department from './models/Department.js';
import SystemSetting from './models/SystemSetting.js';
import { sendAppointmentReminders } from './utils/reminders.js';
import { seedDailyAssessments } from './utils/seedAssessments.js';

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

const app = createApp();
const server = http.createServer(app);
initSocket(server, getAllowedOrigins());

async function bootstrapDefaults() {
  await Promise.all([
    User.init(),
    BookingSlot.init(),
    Notification.init(),
    seedDailyAssessments()
  ]);

  const existingDepts = await Department.countDocuments();
  if (existingDepts === 0) {
    await Department.insertMany([
      { name: 'General Medicine', code: 'GEN', description: 'Primary adult medical care and preventive health' },
      { name: 'Cardiology', code: 'CARD', description: 'Heart and cardiovascular diagnostics and care' },
      { name: 'Pediatrics', code: 'PED', description: 'Infant, child, and adolescent healthcare' },
      { name: 'Dermatology', code: 'DERM', description: 'Skin, hair, and nail specialist consultations' }
    ]).catch(() => {});
  }

  const hasSettings = await SystemSetting.exists({ key: 'global' });
  if (!hasSettings) {
    await SystemSetting.create({ key: 'global' }).catch(() => {});
  }

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (!existing) {
      if (process.env.ADMIN_PASSWORD.length < 12 || process.env.ADMIN_PASSWORD.length > 72) {
        throw new Error('ADMIN_PASSWORD must be between 12 and 72 characters');
      }
      await User.create({
        name: 'CareConnect Administrator',
        email,
        password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
        role: 'admin',
        approved: true
      });
      console.log('Bootstrap administrator created');
    }
  }
}

async function start() {
  await connectDatabase();
  await bootstrapDefaults();
  await sendAppointmentReminders();
  const reminderTimer = setInterval(() => {
    sendAppointmentReminders().catch(error => console.error('Appointment reminder check failed:', error.message));
  }, 15 * 60 * 1000);
  reminderTimer.unref();

  const port = Number(process.env.PORT) || 5000;
  server.listen(port, () => console.log(`CareConnect API & Socket.io listening on port ${port}`));
}

start().catch(error => {
  console.error('Server startup failed:', error.message);
  process.exit(1);
});
