import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/errorAndValidation';
import { Notification } from '../models/Notification';
import { PushSubscription } from '../models/PushSubscription';
import { getOrCreateVapidKeys } from '../services/notificationService';

const router = Router();
router.use(authenticate);

router.get('/vapid-public-key', async (_req, res, next) => {
  try {
    const keys = await getOrCreateVapidKeys();
    res.json({ success: true, publicKey: keys.publicKey });
  } catch (err) {
    next(err);
  }
});

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

router.post('/subscribe', validateBody(subscribeSchema), async (req, res, next) => {
  try {
    const user = req.auth!.user;
    await PushSubscription.findOneAndUpdate(
      { endpoint: req.body.endpoint },
      {
        userId: user._id,
        role: user.role,
        customerId: user.customerId || undefined,
        endpoint: req.body.endpoint,
        keys: req.body.keys,
      },
      { upsert: true, new: true }
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const user = req.auth!.user;
    const filter: Record<string, unknown> = { targetRole: user.role };
    if (user.role === 'CUSTOMER') {
      filter.customerId = user.customerId;
    }
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(25).lean();
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ success: true, notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', async (req, res, next) => {
  try {
    const user = req.auth!.user;
    const filter: Record<string, unknown> = { targetRole: user.role, isRead: false };
    if (user.role === 'CUSTOMER') {
      filter.customerId = user.customerId;
    }
    await Notification.updateMany(filter, { $set: { isRead: true } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
