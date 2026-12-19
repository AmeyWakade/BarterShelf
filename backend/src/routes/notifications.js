import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { Notification } from '../models/Notification.js';

const router = Router();
const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);

router.get('/', requireAuth, async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(60).lean(),
    Notification.countDocuments({ userId: req.user.id, read: false }),
  ]);
  res.json({
    notifications: notifications.map(item => ({
      id: String(item._id),
      title: item.title,
      body: item.body,
      kind: item.kind,
      data: item.data ?? {},
      read: Boolean(item.read),
      createdAt: item.createdAt,
    })),
    unreadCount,
  });
});

router.patch('/read-all', requireAuth, async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, read: false }, { $set: { read: true } });
  res.json({ unreadCount: 0 });
});

router.patch('/:id/read', requireAuth, async (req, res) => {
  if (!idSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid notification id.' });
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { $set: { read: true } },
    { new: true },
  );
  if (!notification) return res.status(404).json({ error: 'Notification not found.' });
  const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
  res.json({ id: String(notification._id), read: true, unreadCount });
});

export default router;
