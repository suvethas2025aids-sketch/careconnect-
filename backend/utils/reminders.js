import Appointment from '../models/Appointment.js';
import Notification from '../models/Notification.js';

export async function sendAppointmentReminders() {
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const date = tomorrow.toISOString().slice(0, 10);
  const appointments = await Appointment.find({
    date, status: 'Confirmed', reminderSentAt: null
  }).select('_id patient doctor date time');

  for (const appointment of appointments) {
    try {
      await Notification.updateOne(
        { user: appointment.patient, appointment: appointment.id, type: 'reminder' },
        { $setOnInsert: {
          user: appointment.patient,
          appointment: appointment.id,
          title: 'Appointment reminder',
          message: `Your appointment is tomorrow at ${appointment.time}.`,
          type: 'reminder'
        } },
        { upsert: true }
      );
      await Appointment.updateOne(
        { _id: appointment.id, reminderSentAt: null },
        { reminderSentAt: new Date() }
      );
    } catch (error) {
      if (error.code !== 11000) console.error(`Could not send appointment reminder ${appointment.id}:`, error.message);
    }
  }
}
