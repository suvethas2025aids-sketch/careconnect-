import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from './models/User.js';
import Appointment from './models/Appointment.js';
import ConsultationSession from './models/ConsultationSession.js';
import { ACCESS_COOKIE } from './middleware/auth.js';
import { sanitizeString } from './middleware/sanitize.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  return cookieHeader.split(';').reduce((acc, part) => {
    const [key, ...rest] = part.trim().split('=');
    if (key) acc[key] = decodeURIComponent(rest.join('='));
    return acc;
  }, {});
}

export function getIO() {
  return ioInstance;
}

export function initSocket(httpServer, allowedOrigins) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        let normalized = origin || '';
        while (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
        const localDev = process.env.NODE_ENV !== 'production' &&
          /^http:\/\/(localhost|127\.0\.0\.1):(5173|5174|5175|5176|5177|5178|5179)$/.test(normalized || '');
        if (!normalized || allowedOrigins.includes(normalized) || localDev) {
          return callback(null, true);
        }
        callback(new Error('Origin is not allowed by Socket CORS'));
      },
      credentials: true
    }
  });

  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie || '');
      const token = cookies[ACCESS_COOKIE] || socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findOne({ _id: payload.id, active: true })
        .select('_id name email role approved tokenVersion');
      if (!user || (typeof payload.tv === 'number' && payload.tv !== user.tokenVersion)) {
        return next(new Error('Session invalid'));
      }
      socket.user = {
        id: String(user._id),
        name: user.name,
        role: user.role,
        approved: user.approved
      };
      next();
    } catch {
      next(new Error('Invalid or expired session'));
    }
  });

  ioInstance.on('connection', socket => {
    socket.join(`user:${socket.user.id}`);

    socket.on('consultation:join', async ({ appointmentId }, ack) => {
      try {
        if (!appointmentId || !['patient', 'doctor'].includes(socket.user.role)) {
          return ack?.({ ok: false, error: 'Unauthorized' });
        }
        const scope = socket.user.role === 'patient'
          ? { patient: socket.user.id }
          : { doctor: socket.user.id };
        const appointment = await Appointment.findOne({
          _id: appointmentId,
          ...scope,
          type: 'online',
          status: { $in: ['Confirmed', 'Completed'] }
        });
        if (!appointment) return ack?.({ ok: false, error: 'Consultation room not accessible' });

        const roomName = `consultation:${appointmentId}`;
        socket.join(roomName);
        socket.to(roomName).emit('consultation:peer-joined', {
          userId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role
        });
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'Unable to join consultation room' });
      }
    });

    socket.on('consultation:leave', ({ appointmentId }) => {
      if (!appointmentId) return;
      const roomName = `consultation:${appointmentId}`;
      socket.leave(roomName);
      socket.to(roomName).emit('consultation:peer-left', {
        userId: socket.user.id,
        name: socket.user.name
      });
    });

    socket.on('webrtc:offer', ({ appointmentId, offer }) => {
      if (!appointmentId || !offer) return;
      const roomName = `consultation:${appointmentId}`;
      if (!socket.rooms.has(roomName)) return;
      socket.to(roomName).emit('webrtc:offer', { offer, from: socket.user.id });
    });

    socket.on('webrtc:answer', ({ appointmentId, answer }) => {
      if (!appointmentId || !answer) return;
      const roomName = `consultation:${appointmentId}`;
      if (!socket.rooms.has(roomName)) return;
      socket.to(roomName).emit('webrtc:answer', { answer, from: socket.user.id });
    });

    socket.on('webrtc:ice-candidate', ({ appointmentId, candidate }) => {
      if (!appointmentId || !candidate) return;
      const roomName = `consultation:${appointmentId}`;
      if (!socket.rooms.has(roomName)) return;
      socket.to(roomName).emit('webrtc:ice-candidate', { candidate, from: socket.user.id });
    });

    socket.on('consultation:message', async ({ appointmentId, text }, ack) => {
      try {
        const roomName = `consultation:${appointmentId}`;
        if (!socket.rooms.has(roomName)) return ack?.({ ok: false, error: 'Not in consultation room' });
        const clean = sanitizeString(String(text || '').trim()).slice(0, 2000);
        if (!clean) return ack?.({ ok: false, error: 'Message cannot be empty' });

        const message = {
          sender: socket.user.id,
          senderName: socket.user.name,
          senderRole: socket.user.role,
          text: clean,
          sentAt: new Date()
        };
        await ConsultationSession.findOneAndUpdate(
          { appointment: appointmentId },
          { $push: { messages: message } }
        );
        ioInstance.to(roomName).emit('consultation:message', message);
        ack?.({ ok: true, message });
      } catch {
        ack?.({ ok: false, error: 'Failed to send message' });
      }
    });
  });

  return ioInstance;
}
