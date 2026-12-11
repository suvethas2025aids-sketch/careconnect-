import Notification from '../models/Notification.js';
import { httpError } from '../utils/httpError.js';

export async function listNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50);
    res.json({ notifications });
  } catch (error) {
    next(error);
  }
}

export async function markRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      { read: true },
      { new: true }
    );
    if (!notification) throw httpError(404, 'Notification not found');
    res.json({ notification });
  } catch (error) {
    next(error);
  }
}
