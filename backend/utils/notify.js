import Notification from '../models/Notification.js';
import { getIO } from '../socket.js';

export async function notify(userId, title, message, type = 'general', appointmentId = undefined) {
  const doc = await Notification.create({
    user: userId,
    ...(appointmentId ? { appointment: appointmentId } : {}),
    title: String(title).slice(0, 120),
    message: String(message).slice(0, 500),
    type
  });
  const io = getIO();
  if (io) {
    io.to(`user:${String(userId)}`).emit('notification:new', doc);
  }
  return doc;
}
