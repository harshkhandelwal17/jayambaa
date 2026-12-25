import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { Customer } from '../../models/Customer';
import { Order } from '../../models/Order';
import { User } from '../../models/User';
import { CustomerPricing } from '../../models/CustomerPricing';
import { getNextSequence } from '../../models/Counter';
import { validateBody } from '../../middleware/errorAndValidation';
import { requirePermission, revokeAllUserSessions } from '../../middleware/auth';
import { recordAuditLog } from '../../services/auditService';
import { AppError } from '../../utils/errors';

const router = Router();

router.get('/customers', async (req, res, next) => {
  try {
    const { search, status } = req.query as { search?: string; status?: string };
    const filter: Record<string, unknown> = {};
    if (status && status !== 'ALL') filter.status = status;
    if (search && search.trim()) {
      const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(q, 'i');
      filter.$or = [{ companyName: rx }, { contactName: rx }, { customerCode: rx }, { mobile: rx }, { city: rx }];
    }
    const [customersRaw, khataAgg] = await Promise.all([
      Customer.find(filter).sort({ createdAt: -1 }).lean(),
      Order.aggregate([
        { $match: { status: { $ne: 'CANCELLED' } } },
        {
          $group: {
            _id: '$customerId',
            totalBilledPaise: { $sum: '$totalAmountPaise' },
            totalPaidPaise: { $sum: { $ifNull: ['$paidAmountPaise', 0] } },
          },
        },
      ]),
    ]);

    const khataMap = new Map<string, { totalBilledPaise: number; totalPaidPaise: number; khataDuePaise: number }>();
    for (const row of khataAgg) {
      const billed = row.totalBilledPaise || 0;
      const paid = row.totalPaidPaise || 0;
      khataMap.set(String(row._id), {
        totalBilledPaise: billed,
        totalPaidPaise: paid,
        khataDuePaise: Math.max(0, billed - paid),
      });
    }

    const customers = customersRaw.map((c) => ({
      ...c,
      ...(khataMap.get(String(c._id)) || { totalBilledPaise: 0, totalPaidPaise: 0, khataDuePaise: 0 }),
    }));
    res.json({ success: true, customers });
  } catch (err) {
    next(err);
  }
});

const createCustomerSchema = z.object({
  customerCode: z.string().trim().optional(),
  contactName: z.string().trim().min(2),
  companyName: z.string().trim().min(2),
  mobile: z.string().trim().min(8).max(15),
  password: z.string().min(6),
  billingAddress: z.string().trim().min(3),
  deliveryAddress: z.string().trim().min(3),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  gstNumber: z.string().trim().optional().default(''),
  internalNotes: z.string().optional().default(''),
  status: z.enum(['ACTIVE', 'DISABLED']).optional().default('ACTIVE'),
  allowedProductIds: z.array(z.string()).optional().default([]),
  blockedProductIds: z.array(z.string()).optional().default([]),
  pricingMode: z.enum(['INHERIT', 'HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED']).optional().default('INHERIT'),
  preferredLanguage: z.enum(['en', 'hi']).optional().default('en'),
});

router.post('/customers', requirePermission('customers:write'), validateBody(createCustomerSchema), async (req, res, next) => {
  try {
    let customerCode = req.body.customerCode?.toUpperCase();
    if (!customerCode) {
      const seq = await getNextSequence('CUSTOMER_CODE');
      customerCode = `CUST-${String(seq).padStart(4, '0')}`;
    }

    const existing = await Customer.findOne({
      $or: [{ customerCode }, { mobile: req.body.mobile }],
    });
    if (existing) {
      throw new AppError('Customer with this Customer ID or Mobile already exists', 409, 'DUPLICATE_CUSTOMER');
    }

    const passwordHash = await argon2.hash(req.body.password, { type: argon2.argon2id });

    const customer = await Customer.create({
      customerCode,
      contactName: req.body.contactName,
      companyName: req.body.companyName,
      mobile: req.body.mobile,
      billingAddress: req.body.billingAddress,
      deliveryAddress: req.body.deliveryAddress,
      city: req.body.city,
      state: req.body.state,
      gstNumber: req.body.gstNumber,
      internalNotes: req.body.internalNotes,
      status: req.body.status,
      allowedProductIds: req.body.allowedProductIds,
      blockedProductIds: req.body.blockedProductIds,
      pricingMode: req.body.pricingMode,
      preferredLanguage: req.body.preferredLanguage,
    });

    const user = await User.create({
      identifier: customerCode,
      name: req.body.contactName,
      mobile: req.body.mobile,
      passwordHash,
      role: 'CUSTOMER',
      permissions: ['catalogue:read', 'orders:create'],
      customerId: customer._id,
      isActive: req.body.status === 'ACTIVE',
    });

    customer.userId = user._id;
    await customer.save();

    await recordAuditLog({
      actor: req.auth!.user,
      action: 'CUSTOMER_CREATED',
      entityType: 'Customer',
      entityId: customer._id.toString(),
      metadata: { customerCode, companyName: customer.companyName },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, customer });
  } catch (err) {
    next(err);
  }
});

const updateCustomerSchema = createCustomerSchema.partial().omit({ password: true, customerCode: true });

router.put('/customers/:id', requirePermission('customers:write'), validateBody(updateCustomerSchema), async (req, res, next) => {
  try {
    const customer = await Customer.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    if (!customer) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');

    if (customer.userId) {
      const userUpdate: Record<string, unknown> = {};
      if (req.body.contactName) userUpdate.name = req.body.contactName;
      if (req.body.mobile) userUpdate.mobile = req.body.mobile;
      if (req.body.status) userUpdate.isActive = req.body.status === 'ACTIVE';
      await User.updateOne({ _id: customer.userId }, { $set: userUpdate });
      if (req.body.status === 'DISABLED') {
        await revokeAllUserSessions(customer.userId.toString());
      }
    }

    await recordAuditLog({
      actor: req.auth!.user,
      action: 'CUSTOMER_UPDATED',
      entityType: 'Customer',
      entityId: customer._id.toString(),
      ipAddress: req.ip,
    });

    res.json({ success: true, customer });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/customers/:id/reset-password',
  requirePermission('customers:write'),
  validateBody(z.object({ newPassword: z.string().min(6) })),
  async (req, res, next) => {
    try {
      const customer = await Customer.findById(req.params.id);
      if (!customer || !customer.userId) throw new AppError('Customer user not found', 404, 'NOT_FOUND');

      const passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id });
      await User.updateOne(
        { _id: customer.userId },
        { $set: { passwordHash, passwordChangedAt: new Date() } }
      );
      await revokeAllUserSessions(customer.userId.toString());

      await recordAuditLog({
        actor: req.auth!.user,
        action: 'CUSTOMER_PASSWORD_RESET',
        entityType: 'Customer',
        entityId: customer._id.toString(),
        ipAddress: req.ip,
      });

      res.json({ success: true, message: 'Password reset and active sessions revoked.' });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/customers/:id/pricing', async (req, res, next) => {
  try {
    const pricing = await CustomerPricing.find({ customerId: req.params.id }).populate('productId', 'name modelCode').lean();
    res.json({ success: true, pricing });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/customers/:id/pricing',
  requirePermission('customers:write'),
  validateBody(
    z.object({
      entries: z.array(
        z.object({
          productId: z.string(),
          variantKey: z.string(),
          pricePaise: z.number().int().nonnegative(),
          notes: z.string().optional(),
        })
      ),
    })
  ),
  async (req, res, next) => {
    try {
      for (const entry of req.body.entries) {
        await CustomerPricing.findOneAndUpdate(
          { customerId: req.params.id, productId: entry.productId, variantKey: entry.variantKey },
          {
            $set: {
              pricePaise: entry.pricePaise,
              notes: entry.notes || '',
              updatedBy: req.auth!.user._id,
            },
          },
          { upsert: true }
        );
      }
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  }
);

const collectPaymentSchema = z.object({
  amountPaise: z.number().int().positive(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE']).default('CASH'),
  paymentNote: z.string().max(400).optional().default(''),
});

router.post(
  '/customers/:id/collect-payment',
  requirePermission('orders:write'),
  validateBody(collectPaymentSchema),
  async (req, res, next) => {
    try {
      const customer = await Customer.findById(req.params.id);
      if (!customer) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');

      const dueOrders = await Order.find({
        customerId: customer._id,
        status: { $ne: 'CANCELLED' },
        $expr: { $lt: [{ $ifNull: ['$paidAmountPaise', 0] }, '$totalAmountPaise'] },
      }).sort({ createdAt: 1 });

      if (dueOrders.length === 0) {
        throw new AppError('No pending Khata due for this customer', 400, 'NO_KHATA_DUE');
      }

      let remaining = req.body.amountPaise as number;
      let appliedPaise = 0;
      const appliedOrders: Array<{ orderNumber: string; appliedPaise: number }> = [];

      for (const order of dueOrders) {
        if (remaining <= 0) break;
        const alreadyPaid = order.paidAmountPaise || 0;
        const orderDue = Math.max(0, order.totalAmountPaise - alreadyPaid);
        if (orderDue <= 0) continue;

        const apply = Math.min(remaining, orderDue);
        order.paidAmountPaise = alreadyPaid + apply;
        order.paymentStatus = order.paidAmountPaise >= order.totalAmountPaise ? 'PAID' : 'PARTIAL';
        order.paymentMode = req.body.paymentMode;
        if (req.body.paymentNote) {
          order.paymentNote = req.body.paymentNote;
        }
        order.paymentUpdatedAt = new Date();
        await order.save();

        remaining -= apply;
        appliedPaise += apply;
        appliedOrders.push({ orderNumber: order.orderNumber, appliedPaise: apply });
      }

      await recordAuditLog({
        actor: req.auth!.user,
        action: 'CUSTOMER_KHATA_PAYMENT',
        entityType: 'Customer',
        entityId: customer._id.toString(),
        metadata: {
          customerCode: customer.customerCode,
          companyName: customer.companyName,
          requestedPaise: req.body.amountPaise,
          appliedPaise,
          paymentMode: req.body.paymentMode,
          paymentNote: req.body.paymentNote,
          appliedOrders,
        },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        appliedPaise,
        unappliedPaise: remaining,
        updatedOrdersCount: appliedOrders.length,
        appliedOrders,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
