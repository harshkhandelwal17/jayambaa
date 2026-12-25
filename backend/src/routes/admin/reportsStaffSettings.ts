import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import argon2 from 'argon2';
import * as XLSX from 'xlsx';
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

function buildReportsMatch(query: Record<string, unknown>): Record<string, unknown> {
  const { dateFrom, dateTo, customerId, productId, status, source, priority, search } = query as Record<string, string | undefined>;
  const match: Record<string, unknown> = {};

  if (status && status !== 'ALL') {
    match.status = status;
  } else if (!status) {
    match.status = { $ne: 'CANCELLED' };
  }

  if (source && ['CUSTOMER_WEB', 'ADMIN_PHONE', 'REPEAT_ORDER'].includes(source)) {
    match.source = source;
  }

  if (priority && ['NORMAL', 'HIGH', 'URGENT'].includes(priority)) {
    match.priority = priority;
  }

  if (customerId && mongoose.isValidObjectId(customerId)) {
    match.customerId = new mongoose.Types.ObjectId(customerId);
  }

  if (productId && mongoose.isValidObjectId(productId)) {
    match['items.productId'] = new mongoose.Types.ObjectId(productId);
  }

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

  if (search && search.trim()) {
    const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(q, 'i');
    match.$or = [
      { orderNumber: rx },
      { 'customerSnapshot.companyName': rx },
      { 'customerSnapshot.contactName': rx },
      { 'customerSnapshot.customerCode': rx },
      { 'items.productName': rx },
    ];
  }

  return match;
}

// Operational & Financial Reports
router.get('/reports', async (req, res, next) => {
  try {
    const match = buildReportsMatch(req.query as Record<string, unknown>);

    const [
      financialAgg,
      dailyOrders,
      customerWise,
      productWise,
      capacityWise,
      capColourWise,
      accessoryWise,
      pendingOrders,
      productionCompletion,
      frequentConfigs,
      orderLedger,
      sourceWise,
      statusWise,
    ] = await Promise.all([
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalPieces: { $sum: '$totalQuantityPieces' },
            totalAmountPaise: { $sum: '$totalAmountPaise' },
            totalPaidPaise: { $sum: { $ifNull: ['$paidAmountPaise', 0] } },
            confirmedAmountPaise: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['CONFIRMED', 'RELEASED_TO_PRODUCTION', 'IN_PRODUCTION', 'READY', 'COMPLETED']] },
                  '$totalAmountPaise',
                  0,
                ],
              },
            },
            completedAmountPaise: {
              $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, '$totalAmountPaise', 0] },
            },
            pendingAmountPaise: {
              $sum: { $cond: [{ $in: ['$status', ['RECEIVED', 'UNDER_REVIEW']] }, '$totalAmountPaise', 0] },
            },
          },
        },
      ]),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
            amountPaise: { $sum: '$totalAmountPaise' },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 31 },
      ]),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$customerSnapshot.customerCode',
            customerId: { $first: '$customerId' },
            companyName: { $first: '$customerSnapshot.companyName' },
            contactName: { $first: '$customerSnapshot.contactName' },
            mobile: { $first: '$customerSnapshot.mobile' },
            city: { $first: '$customerSnapshot.city' },
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
            amountPaise: { $sum: '$totalAmountPaise' },
            paidPaise: { $sum: { $ifNull: ['$paidAmountPaise', 0] } },
          },
        },
        {
          $addFields: {
            duePaise: { $max: [0, { $subtract: ['$amountPaise', '$paidPaise'] }] },
          },
        },
        { $sort: { duePaise: -1, amountPaise: -1, pieces: -1 } },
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
            amountPaise: { $sum: '$items.lineTotalPaise' },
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
            amountPaise: { $sum: '$items.lineTotalPaise' },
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
        .select('orderNumber customerSnapshot.companyName status totalQuantityPieces totalAmountPaise priority createdAt')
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
            amountPaise: { $sum: '$items.lineTotalPaise' },
          },
        },
        { $sort: { orders: -1 } },
        { $limit: 15 },
      ]),
      Order.find(match)
        .select('orderNumber customerSnapshot status priority source totalLines totalQuantityPieces totalAmountPaise paidAmountPaise paymentStatus paymentMode pricingModeSnapshot createdAt items.productName items.capacityLabel items.quantityPieces items.lineTotalPaise')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$source',
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
            amountPaise: { $sum: '$totalAmountPaise' },
          },
        },
        { $sort: { amountPaise: -1 } },
      ]),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$status',
            orders: { $sum: 1 },
            pieces: { $sum: '$totalQuantityPieces' },
            amountPaise: { $sum: '$totalAmountPaise' },
          },
        },
        { $sort: { orders: -1 } },
      ]),
    ]);

    const fin = financialAgg[0] || {
      totalOrders: 0,
      totalPieces: 0,
      totalAmountPaise: 0,
      totalPaidPaise: 0,
      confirmedAmountPaise: 0,
      completedAmountPaise: 0,
      pendingAmountPaise: 0,
    };

    res.json({
      success: true,
      reports: {
        financialSummary: {
          ...fin,
          totalKhataDuePaise: Math.max(0, (fin.totalAmountPaise || 0) - (fin.totalPaidPaise || 0)),
          avgOrderValuePaise: fin.totalOrders > 0 ? Math.round(fin.totalAmountPaise / fin.totalOrders) : 0,
        },
        dailyOrders,
        customerWise,
        productWise,
        capacityWise,
        capColourWise,
        accessoryWise,
        pendingOrders,
        productionCompletion,
        frequentConfigs,
        orderLedger,
        sourceWise,
        statusWise,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Structured Multi-Sheet Excel (.xlsx) Export
router.get('/reports/export.xlsx', async (req, res, next) => {
  try {
    const match = buildReportsMatch(req.query as Record<string, unknown>);
    const { dateFrom, dateTo } = req.query as Record<string, string | undefined>;

    const orders = await Order.find(match).sort({ createdAt: -1 }).limit(2000).lean();

    const toINR = (paise?: number) => Number(((paise || 0) / 100).toFixed(2));

    let totalPieces = 0;
    let totalAmountPaise = 0;
    let totalPaidPaise = 0;
    let confirmedAmountPaise = 0;
    let completedAmountPaise = 0;
    let pendingAmountPaise = 0;

    const customerMap = new Map<
      string,
      { customerCode: string; companyName: string; contactName: string; mobile: string; city: string; orders: number; pieces: number; amountPaise: number; paidPaise: number }
    >();
    const productMap = new Map<string, { productName: string; modelCode: string; pieces: number; amountPaise: number }>();
    const capMap = new Map<string, number>();
    const accMap = new Map<string, number>();

    const orderRows: Array<Record<string, unknown>> = [];
    const itemRows: Array<Record<string, unknown>> = [];

    for (const o of orders) {
      totalPieces += o.totalQuantityPieces || 0;
      totalAmountPaise += o.totalAmountPaise || 0;
      const oPaid = o.paidAmountPaise || 0;
      totalPaidPaise += oPaid;
      if (['CONFIRMED', 'RELEASED_TO_PRODUCTION', 'IN_PRODUCTION', 'READY', 'COMPLETED'].includes(o.status)) {
        confirmedAmountPaise += o.totalAmountPaise || 0;
      }
      if (o.status === 'COMPLETED') completedAmountPaise += o.totalAmountPaise || 0;
      if (['RECEIVED', 'UNDER_REVIEW'].includes(o.status)) pendingAmountPaise += o.totalAmountPaise || 0;

      const cCode = o.customerSnapshot.customerCode;
      const existingCust = customerMap.get(cCode) || {
        customerCode: cCode,
        companyName: o.customerSnapshot.companyName,
        contactName: o.customerSnapshot.contactName,
        mobile: o.customerSnapshot.mobile,
        city: o.customerSnapshot.city,
        orders: 0,
        pieces: 0,
        amountPaise: 0,
        paidPaise: 0,
      };
      existingCust.orders += 1;
      existingCust.pieces += o.totalQuantityPieces || 0;
      existingCust.amountPaise += o.totalAmountPaise || 0;
      existingCust.paidPaise += oPaid;
      customerMap.set(cCode, existingCust);

      const dateStr = new Date(o.createdAt).toLocaleDateString('en-IN');

      orderRows.push({
        'Order No': o.orderNumber,
        Date: dateStr,
        'Customer Code': o.customerSnapshot.customerCode,
        'Company Name': o.customerSnapshot.companyName,
        'Contact Person': o.customerSnapshot.contactName,
        Mobile: o.customerSnapshot.mobile,
        City: o.customerSnapshot.city,
        State: o.customerSnapshot.state,
        'GST Number': o.customerSnapshot.gstNumber || '',
        Status: o.status,
        Priority: o.priority,
        Source: o.source,
        'Total Lines': o.totalLines,
        'Total Pieces': o.totalQuantityPieces,
        'Deal Amount (INR)': toINR(o.totalAmountPaise),
        'Paid Amount (INR)': toINR(oPaid),
        'Khata Due (INR)': toINR(Math.max(0, (o.totalAmountPaise || 0) - oPaid)),
        'Payment Status': o.paymentStatus || 'UNPAID',
        'Payment Mode': o.paymentMode || 'CREDIT',
        'Pricing Mode': o.pricingModeSnapshot,
        'Customer Note': o.customerNote || '',
        'Production Instructions': o.productionInstructions || '',
      });

      for (const item of o.items) {
        const pKey = item.productName;
        const existingProd = productMap.get(pKey) || {
          productName: item.productName,
          modelCode: item.modelCode,
          pieces: 0,
          amountPaise: 0,
        };
        existingProd.pieces += item.quantityPieces || 0;
        existingProd.amountPaise += item.lineTotalPaise || 0;
        productMap.set(pKey, existingProd);

        if (item.capRequired) {
          if (Array.isArray(item.capSplit) && item.capSplit.length > 0) {
            for (const s of item.capSplit) {
              capMap.set(s.capColourName, (capMap.get(s.capColourName) || 0) + (s.quantity || 0));
            }
          } else {
            const capKey = item.capColourName || 'Standard';
            capMap.set(capKey, (capMap.get(capKey) || 0) + (item.quantityPieces || 0));
          }
        }

        for (const acc of item.accessories || []) {
          accMap.set(acc.label, (accMap.get(acc.label) || 0) + (acc.quantity || 0));
        }

        itemRows.push({
          'Order No': o.orderNumber,
          Date: dateStr,
          'Customer Code': o.customerSnapshot.customerCode,
          'Company Name': o.customerSnapshot.companyName,
          Product: item.productName,
          'Model Code': item.modelCode,
          SKU: item.sku,
          Capacity: item.capacityLabel,
          'Body Colour': item.bodyColour,
          'Cap Required': item.capRequired ? 'Yes' : 'No',
          'Cap Type': item.capTypeName || '-',
          'Cap Colour': item.capRequired ? item.capColourName || 'Standard' : 'Without Cap',
          Accessories: (item.accessories || []).map((a) => `${a.label} (${a.quantity})`).join(', ') || 'None',
          Packing: `${item.packCount} x ${item.piecesPerPack}`,
          'Qty (Pieces)': item.quantityPieces,
          'Rate / Pc (INR)': toINR(item.unitPricePaise),
          'Line Deal Total (INR)': toINR(item.lineTotalPaise),
          'Order Status': o.status,
        });
      }
    }

    const summaryRows = [
      { Metric: 'Report Period From', Value: dateFrom || 'Beginning' },
      { Metric: 'Report Period To', Value: dateTo || 'Latest' },
      { Metric: 'Total Orders', Value: orders.length },
      { Metric: 'Total Pieces Ordered', Value: totalPieces },
      { Metric: 'Total Deal Value (INR)', Value: toINR(totalAmountPaise) },
      { Metric: 'Total Collected (INR)', Value: toINR(totalPaidPaise) },
      { Metric: 'Total Khata Due (INR)', Value: toINR(Math.max(0, totalAmountPaise - totalPaidPaise)) },
      { Metric: 'Confirmed & Active Value (INR)', Value: toINR(confirmedAmountPaise) },
      { Metric: 'Completed Value (INR)', Value: toINR(completedAmountPaise) },
      { Metric: 'Pending Review Value (INR)', Value: toINR(pendingAmountPaise) },
      {
        Metric: 'Average Order Value (INR)',
        Value: orders.length > 0 ? toINR(Math.round(totalAmountPaise / orders.length)) : 0,
      },
    ];

    const customerSummaryRows = Array.from(customerMap.values())
      .sort((a, b) => b.amountPaise - a.amountPaise)
      .map((c) => ({
        'Customer Code': c.customerCode,
        'Company Name': c.companyName,
        'Contact Person': c.contactName,
        Mobile: c.mobile,
        City: c.city,
        'Total Orders': c.orders,
        'Total Pieces': c.pieces,
        'Total Deal Value (INR)': toINR(c.amountPaise),
        'Paid (INR)': toINR(c.paidPaise),
        'Khata Due (INR)': toINR(Math.max(0, c.amountPaise - c.paidPaise)),
      }));

    const productRows = Array.from(productMap.values())
      .sort((a, b) => b.pieces - a.pieces)
      .map((p) => ({
        Product: p.productName,
        'Model Code': p.modelCode,
        'Total Pieces': p.pieces,
        'Total Deal Value (INR)': toINR(p.amountPaise),
      }));

    const capAccRows = [
      ...Array.from(capMap.entries()).map(([name, qty]) => ({ Type: 'Cap Colour', Name: name, 'Quantity (Pcs)': qty })),
      ...Array.from(accMap.entries()).map(([name, qty]) => ({ Type: 'Accessory', Name: name, 'Quantity (Pcs)': qty })),
    ];

    const wb = XLSX.utils.book_new();
    const appendSheet = (name: string, rows: Array<Record<string, unknown>>) => {
      const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: 'No records for selected filters' }]);
      XLSX.utils.book_append_sheet(wb, ws, name);
    };

    appendSheet('Summary', summaryRows);
    appendSheet('Customer_Orders', orderRows);
    appendSheet('Order_Items_Detail', itemRows);
    appendSheet('Customer_Summary', customerSummaryRows);
    appendSheet('Product_Demand', productRows);
    appendSheet('Cap_&_Accessories', capAccRows);

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const fileLabel = `${dateFrom || 'all'}-to-${dateTo || 'latest'}`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="amba-plastolite-report-${fileLabel}.xlsx"`);
    res.send(buffer);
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
    if (req.body.isActive === false) {
      if (req.params.id === req.auth!.user._id.toString()) {
        throw new AppError('Aap apna khud ka Admin account disable nahi kar sakte.', 400, 'SELF_DISABLE_BLOCKED');
      }
      const targetUser = await User.findById(req.params.id).select('role').lean();
      if (targetUser?.role === 'ADMIN') {
        const otherActiveAdmins = await User.countDocuments({
          role: 'ADMIN',
          isActive: true,
          _id: { $ne: req.params.id },
        });
        if (otherActiveAdmins === 0) {
          throw new AppError('Kam se kam ek active Admin account rehna zaroori hai.', 400, 'LAST_ADMIN_BLOCKED');
        }
      }
    }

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
