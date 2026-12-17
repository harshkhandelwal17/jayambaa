import { Router } from 'express';
import multer from 'multer';
import argon2 from 'argon2';
import { z } from 'zod';
import { Order } from '../../models/Order';
import { User } from '../../models/User';
import { Settings } from '../../models/Settings';
import { Notification } from '../../models/Notification';
import { AuditLog } from '../../models/AuditLog';
import { ProductionJob } from '../../models/ProductionJob';
import { validateBody } from '../../middleware/errorAndValidation';
import { requirePermission, revokeAllUserSessions } from '../../middleware/auth';
import { uploadImageAsset, getCloudinarySignature, isCloudinaryConfigured } from '../../services/mediaService';
import { recordAuditLog } from '../../services/auditService';
import { AppError } from '../../utils/errors';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Media Upload (Cloudinary / Local)
router.get('/media/config', (_req, res) => {
  res.json({
    success: true,
    cloudinaryConfigured: isCloudinaryConfigured(),
  });
});

router.get('/media/signature', requirePermission('catalogue:write'), (req, res, next) => {
  try {
    const sig = getCloudinarySignature((req.query.folder as string) || undefined);
    res.json({ success: true, ...sig });
  } catch (err) {
    next(err);
  }
});

router.post('/media/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError('No image file provided', 400, 'NO_FILE');
    const asset = await uploadImageAsset({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      entityType: req.body?.entityType,
      entityId: req.body?.entityId,
      uploadedBy: req.auth!.user._id.toString(),
    });
    res.status(201).json({ success: true, asset });
  } catch (err) {
    next(err);
  }
});

// Operational Reports
router.get('/reports', async (req, res, next) => {
  try {
    const { dateFrom, dateTo } = req.query as { dateFrom?: string; dateTo?: string };
    const match: Record<string, unknown> = { status: { $ne: 'CANCELLED' } };
    if (dateFrom || dateTo) {
      const createdAt: Record<string, Date> = {};
      if (dateFrom) createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        createdAt.$lte = end;
      }
      match.createdAt = createdAt;
    }

    const [
      dailyOrders,
      customerWise,
      productWise,
      capacityWise,
      capColourWise,
      accessoryWise,
      pendingOrders,
      productionCompletion,
      frequentConfigs,
    ] = await Promise.all([
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 30 },
      ]),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$customerSnapshot.customerCode',
            companyName: { $first: '$customerSnapshot.companyName' },
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
          },
        },
        { $sort: { pieces: -1 } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productName',
            modelCode: { $first: '$items.modelCode' },
            pieces: { $sum: '$items.quantityPieces' },
            lines: { $sum: 1 },
          },
        },
        { $sort: { pieces: -1 } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.capacityLabel',
            pieces: { $sum: '$items.quantityPieces' },
          },
        },
        { $sort: { pieces: -1 } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        { $match: { 'items.capRequired': true } },
        {
          $group: {
            _id: '$items.capColourName',
            pieces: { $sum: '$items.quantityPieces' },
          },
        },
        { $sort: { pieces: -1 } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        { $unwind: '$items.accessories' },
        {
          $group: {
            _id: '$items.accessories.label',
            quantity: { $sum: '$items.accessories.quantity' },
          },
        },
        { $sort: { quantity: -1 } },
      ]),
      Order.find({ status: { $nin: ['COMPLETED', 'CANCELLED'] } })
        .select('orderNumber customerSnapshot.companyName status totalQuantityPieces priority createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      ProductionJob.aggregate([
        { $match: { superseded: false } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        {
          $group: {
            _id: {
              product: '$items.productName',
              capacity: '$items.capacityLabel',
              body: '$items.bodyColour',
              cap: '$items.capColourName',
            },
            orders: { $sum: 1 },
            pieces: { $sum: '$items.quantityPieces' },
          },
        },
        { $sort: { orders: -1 } },
        { $limit: 15 },
      ]),
    ]);

    res.json({
      success: true,
      reports: {
        dailyOrders,
        customerWise,
        productWise,
        capacityWise,
        capColourWise,
        accessoryWise,
        pendingOrders,
        productionCompletion,
        frequentConfigs,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Staff management
router.get('/staff', async (_req, res, next) => {
  try {
    const staff = await User.find({ role: { $in: ['ADMIN', 'PRODUCTION'] } })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, staff });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/staff',
  requirePermission('staff:write'),
  validateBody(
    z.object({
      identifier: z.string().trim().min(3),
      name: z.string().trim().min(2),
      mobile: z.string().trim().optional(),
      email: z.string().email().optional(),
      password: z.string().min(6),
      role: z.enum(['ADMIN', 'PRODUCTION']),
      permissions: z.array(z.string()).default([]),
    })
  ),
  async (req, res, next) => {
    try {
      const passwordHash = await argon2.hash(req.body.password, { type: argon2.argon2id });
      const user = await User.create({
        identifier: req.body.identifier,
        name: req.body.name,
        mobile: req.body.mobile,
        email: req.body.email,
        passwordHash,
        role: req.body.role,
        permissions: req.body.permissions,
        isActive: true,
      });
      await recordAuditLog({
        actor: req.auth!.user,
        action: 'STAFF_CREATED',
        entityType: 'User',
        entityId: user._id.toString(),
        metadata: { role: user.role, identifier: user.identifier },
      });
      res.status(201).json({ success: true, user });
    } catch (err) {
      next(err);
    }
  }
);

router.put('/staff/:id', requirePermission('staff:write'), async (req, res, next) => {
  try {
    const update: Record<string, unknown> = {};
    if (req.body.name) update.name = req.body.name;
    if (req.body.role) update.role = req.body.role;
    if (Array.isArray(req.body.permissions)) update.permissions = req.body.permissions;
    if (typeof req.body.isActive === 'boolean') update.isActive = req.body.isActive;
    if (req.body.newPassword) {
      update.passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id });
      update.passwordChangedAt = new Date();
    }
    const user = await User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!user) throw new AppError('Staff user not found', 404, 'NOT_FOUND');
    if (req.body.isActive === false || req.body.newPassword) {
      await revokeAllUserSessions(user._id.toString());
    }
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

// Settings, Notifications, Audit Logs
router.get('/settings', async (_req, res, next) => {
  try {
    const existing = await Settings.findOne({ key: 'GLOBAL' }).lean();
    const settings = existing || (await Settings.create({ key: 'GLOBAL' })).toObject();
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requirePermission('settings:write'), async (req, res, next) => {
  try {
    const settings = await Settings.findOneAndUpdate(
      { key: 'GLOBAL' },
      { $set: req.body },
      { new: true, upsert: true }
    );
    await recordAuditLog({
      actor: req.auth!.user,
      action: 'SETTINGS_UPDATED',
      entityType: 'Settings',
      entityId: settings._id.toString(),
    });
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (_req, res, next) => {
  try {
    const notifications = await Notification.find({ targetRole: 'ADMIN' }).sort({ createdAt: -1 }).limit(40).lean();
    res.json({ success: true, notifications });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', async (_req, res, next) => {
  try {
    await Notification.updateMany({ targetRole: 'ADMIN', isRead: false }, { $set: { isRead: true } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, logs });
  } catch (err) {
    next(err);
  }
});

export default router;
