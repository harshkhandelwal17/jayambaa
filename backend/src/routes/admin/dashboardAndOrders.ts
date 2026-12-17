import { Router } from 'express';
import { z } from 'zod';
import { Order, OrderStatus } from '../../models/Order';
import { OrderRevision } from '../../models/OrderRevision';
import { ProductionJob } from '../../models/ProductionJob';
import { Customer } from '../../models/Customer';
import { Notification } from '../../models/Notification';
import { getNextSequence } from '../../models/Counter';
import { validateBody } from '../../middleware/errorAndValidation';
import { requirePermission } from '../../middleware/auth';
import { validateAndBuildOrderLine, resolveEffectivePricingPolicy } from '../../services/configEngineService';
import { assertValidOrderTransition, isReleasedOrInProduction } from '../../services/orderStateMachine';
import { createNotification, buildManualWhatsAppLink } from '../../services/notificationService';
import { recordAuditLog } from '../../services/auditService';
import { generateOrderPdfBuffer, PdfDocumentKind } from '../../services/pdfService';
import { AppError } from '../../utils/errors';

const router = Router();

router.get('/dashboard', async (_req, res, next) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      newToday,
      awaitingReview,
      confirmed,
      releasedToProduction,
      inProduction,
      completed,
      pendingOrdersAgg,
      recentOrders,
      unreadNotifications,
    ] = await Promise.all([
      Order.countDocuments({ createdAt: { $gte: startOfToday } }),
      Order.countDocuments({ status: { $in: ['RECEIVED', 'UNDER_REVIEW'] } }),
      Order.countDocuments({ status: 'CONFIRMED' }),
      Order.countDocuments({ status: 'RELEASED_TO_PRODUCTION' }),
      Order.countDocuments({ status: 'IN_PRODUCTION' }),
      Order.countDocuments({ status: 'COMPLETED' }),
      Order.aggregate([
        { $match: { status: { $nin: ['COMPLETED', 'CANCELLED'] } } },
        { $group: { _id: null, totalQty: { $sum: '$totalQuantityPieces' }, count: { $sum: 1 } } },
      ]),
      Order.find().sort({ createdAt: -1 }).limit(10).lean(),
      Notification.countDocuments({ targetRole: 'ADMIN', isRead: false }),
    ]);

    res.json({
      success: true,
      stats: {
        newToday,
        awaitingReview,
        confirmed,
        releasedToProduction,
        inProduction,
        completed,
        pendingQuantitiesPieces: pendingOrdersAgg[0]?.totalQty || 0,
        pendingOrderCount: pendingOrdersAgg[0]?.count || 0,
        unreadNotifications,
      },
      recentActivity: recentOrders,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const { status, search, customerId, dateFrom, dateTo } = req.query as Record<string, string | undefined>;
    const filter: Record<string, unknown> = {};

    if (status && status !== 'ALL') {
      filter.status = status;
    }
    if (customerId) {
      filter.customerId = customerId;
    }
    if (dateFrom || dateTo) {
      const createdAt: Record<string, Date> = {};
      if (dateFrom) createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        createdAt.$lte = end;
      }
      filter.createdAt = createdAt;
    }
    if (search && search.trim()) {
      const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(q, 'i');
      filter.$or = [
        { orderNumber: rx },
        { 'customerSnapshot.companyName': rx },
        { 'customerSnapshot.contactName': rx },
        { 'customerSnapshot.customerCode': rx },
        { 'items.productName': rx },
      ];
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).lean();
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    const [revisions, productionJobs] = await Promise.all([
      OrderRevision.find({ orderId: order._id }).sort({ revisionNumber: -1 }).lean(),
      ProductionJob.find({ orderId: order._id }).sort({ revisionNumber: -1 }).lean(),
    ]);

    const whatsappLink = buildManualWhatsAppLink(
      order.customerSnapshot.mobile,
      `Hello ${order.customerSnapshot.contactName}, regarding your Amba Plastolite order ${order.orderNumber} (Status: ${order.status}, ${order.totalQuantityPieces} pcs).`
    );

    res.json({ success: true, order, revisions, productionJobs, whatsappLink });
  } catch (err) {
    next(err);
  }
});

const adminOrderLineSchema = z.object({
  lineId: z.string().optional(),
  productId: z.string(),
  variantKey: z.string(),
  capRequired: z.boolean().optional().default(true),
  capTypeId: z.string().optional(),
  capColourId: z.string().optional(),
  secondaryCapColourId: z.string().optional(),
  selectedAccessories: z.array(z.object({ code: z.string(), quantity: z.number().int().positive().optional() })).optional(),
  quantityMode: z.enum(['PIECES', 'PACKS']).default('PIECES'),
  quantityValue: z.number().positive(),
  overrideUnitPricePaise: z.number().int().nonnegative().optional(),
  itemNotes: z.string().max(400).optional(),
});

const createAdminOrderSchema = z.object({
  customerId: z.string(),
  items: z.array(adminOrderLineSchema).min(1),
  customerNote: z.string().max(1000).optional().default(''),
  internalNotes: z.string().max(1000).optional().default(''),
  productionInstructions: z.string().max(1000).optional().default(''),
  priority: z.enum(['NORMAL', 'HIGH', 'URGENT']).optional().default('NORMAL'),
  autoConfirm: z.boolean().optional().default(false),
  autoReleaseToProduction: z.boolean().optional().default(false),
});

router.get('/customers/:customerId/last-order', async (req, res, next) => {
  try {
    const lastOrder = await Order.findOne({ customerId: req.params.customerId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, order: lastOrder || null });
  } catch (err) {
    next(err);
  }
});

router.post('/orders', requirePermission('orders:write'), validateBody(createAdminOrderSchema), async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.body.customerId);
    if (!customer) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');

    const builtItems = [];
    for (const raw of req.body.items) {
      const built = await validateAndBuildOrderLine(raw, customer);
      if (typeof raw.overrideUnitPricePaise === 'number') {
        built.unitPricePaise = raw.overrideUnitPricePaise;
        built.lineTotalPaise = raw.overrideUnitPricePaise * built.quantityPieces;
      }
      builtItems.push(built);
    }

    const policy = await resolveEffectivePricingPolicy(customer);
    const totalQuantityPieces = builtItems.reduce((s, i) => s + i.quantityPieces, 0);
    const totalAmountPaise = builtItems.reduce((s, i) => s + i.lineTotalPaise, 0);

    const year = new Date().getFullYear();
    const seq = await getNextSequence(`ORDER_${year}`);
    const orderNumber = `APL-${year}-${String(seq).padStart(4, '0')}`;
    const shouldRelease = Boolean(req.body.autoReleaseToProduction);
    const shouldConfirm = shouldRelease || Boolean(req.body.autoConfirm);
    const initialStatus: OrderStatus = shouldRelease
      ? 'RELEASED_TO_PRODUCTION'
      : shouldConfirm
      ? 'CONFIRMED'
      : 'RECEIVED';

    const order = await Order.create({
      orderNumber,
      customerId: customer._id,
      customerSnapshot: {
        customerCode: customer.customerCode,
        contactName: customer.contactName,
        companyName: customer.companyName,
        mobile: customer.mobile,
        billingAddress: customer.billingAddress,
        deliveryAddress: customer.deliveryAddress,
        city: customer.city,
        state: customer.state,
        gstNumber: customer.gstNumber || '',
      },
      status: initialStatus,
      items: builtItems,
      totalLines: builtItems.length,
      totalQuantityPieces,
      pricingModeSnapshot: policy.mode,
      totalAmountPaise,
      customerNote: req.body.customerNote,
      internalNotes: req.body.internalNotes,
      productionInstructions: req.body.productionInstructions,
      priority: req.body.priority,
      source: 'ADMIN_PHONE',
      currentRevision: 1,
      version: 1,
      ...(shouldConfirm ? { confirmedAt: new Date(), confirmedBy: req.auth!.user._id } : {}),
      ...(shouldRelease ? { releasedAt: new Date(), releasedBy: req.auth!.user._id } : {}),
      createdBy: req.auth!.user._id,
    });

    await OrderRevision.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      revisionNumber: 1,
      superseded: false,
      statusAtRevision: initialStatus,
      changedBy: req.auth!.user._id,
      changedByName: req.auth!.user.name,
      changedByRole: req.auth!.user.role,
      changeReason: 'Telephone order created by administrator',
      diffSummary: [`Created with ${builtItems.length} lines (${totalQuantityPieces} pcs)`],
      snapshot: {
        items: builtItems,
        totalLines: builtItems.length,
        totalQuantityPieces,
        totalAmountPaise,
        customerNote: order.customerNote,
        internalNotes: order.internalNotes,
        productionInstructions: order.productionInstructions,
        priority: order.priority,
      },
    });

    if (shouldRelease) {
      await ProductionJob.create({
        orderId: order._id,
        orderNumber: order.orderNumber,
        revisionNumber: 1,
        superseded: false,
        customerReference: order.customerSnapshot.companyName,
        customerCode: order.customerSnapshot.customerCode,
        priority: order.priority,
        status: 'RELEASED',
        productionInstructions: order.productionInstructions,
        items: order.items.map((item) => ({
          lineId: item.lineId,
          productId: item.productId,
          productName: item.productName,
          modelCode: item.modelCode,
          sku: item.sku,
          productImage: item.productImage,
          capacityLabel: item.capacityLabel,
          bodyColour: item.bodyColour,
          capRequired: item.capRequired,
          capTypeName: item.capTypeName,
          capColourName: item.capColourName,
          secondaryCapColourName: item.secondaryCapColourName,
          includedComponents: item.includedComponents,
          accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
          packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
          targetQuantity: item.quantityPieces,
          completedQuantity: 0,
        })),
        approvedAt: order.confirmedAt || new Date(),
        approvedByName: req.auth!.user.name,
      });

      await createNotification({
        targetRole: 'PRODUCTION',
        type: 'RELEASED_TO_PRODUCTION',
        title: `Production Released: ${order.orderNumber}`,
        message: `${order.customerSnapshot.companyName} — ${order.totalQuantityPieces} pcs ready for manufacturing.`,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    }

    await recordAuditLog({
      actor: req.auth!.user,
      action: 'ADMIN_ORDER_CREATED',
      entityType: 'Order',
      entityId: order._id.toString(),
      metadata: { orderNumber, customerCode: customer.customerCode, initialStatus },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

const editOrderSchema = z.object({
  version: z.number().int().positive(),
  changeReason: z.string().trim().min(3, 'Revision reason is required'),
  items: z.array(adminOrderLineSchema).min(1),
  customerNote: z.string().max(1000).optional(),
  internalNotes: z.string().max(1000).optional(),
  productionInstructions: z.string().max(1000).optional(),
  priority: z.enum(['NORMAL', 'HIGH', 'URGENT']).optional(),
});

router.put('/orders/:id', requirePermission('orders:write'), validateBody(editOrderSchema), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
      throw new AppError(`Cannot modify an order that is ${order.status}`, 400, 'ORDER_LOCKED');
    }

    if (order.version !== req.body.version) {
      throw new AppError(
        'This order was updated by another administrator. Please reload before saving.',
        409,
        'VERSION_CONFLICT',
        { currentVersion: order.version }
      );
    }

    const customer = await Customer.findById(order.customerId);
    const builtItems = [];
    for (const raw of req.body.items) {
      const built = await validateAndBuildOrderLine(raw, customer);
      if (typeof raw.overrideUnitPricePaise === 'number') {
        built.unitPricePaise = raw.overrideUnitPricePaise;
        built.lineTotalPaise = raw.overrideUnitPricePaise * built.quantityPieces;
      }
      builtItems.push(built);
    }

    const diffSummary: string[] = [];
    if (order.items.length !== builtItems.length) {
      diffSummary.push(`Line count changed from ${order.items.length} to ${builtItems.length}`);
    }
    const prevQty = order.totalQuantityPieces;
    const nextQty = builtItems.reduce((s, i) => s + i.quantityPieces, 0);
    if (prevQty !== nextQty) {
      diffSummary.push(`Total quantity changed from ${prevQty} pcs to ${nextQty} pcs`);
    }
    if (req.body.productionInstructions !== undefined && req.body.productionInstructions !== order.productionInstructions) {
      diffSummary.push('Production instructions updated');
    }
    if (diffSummary.length === 0) {
      diffSummary.push('Order specifications/rates adjusted');
    }

    // Mark previous revisions superseded if order was already released to production
    const nextRevision = order.currentRevision + 1;
    const postRelease = isReleasedOrInProduction(order.status);

    await OrderRevision.updateMany(
      { orderId: order._id, superseded: false },
      { $set: { superseded: true } }
    );

    const totalAmountPaise = builtItems.reduce((s, i) => s + i.lineTotalPaise, 0);
    order.items = builtItems;
    order.totalLines = builtItems.length;
    order.totalQuantityPieces = nextQty;
    order.totalAmountPaise = totalAmountPaise;
    if (req.body.customerNote !== undefined) order.customerNote = req.body.customerNote;
    if (req.body.internalNotes !== undefined) order.internalNotes = req.body.internalNotes;
    if (req.body.productionInstructions !== undefined) order.productionInstructions = req.body.productionInstructions;
    if (req.body.priority !== undefined) order.priority = req.body.priority;
    order.currentRevision = nextRevision;
    order.version += 1;
    await order.save();

    await OrderRevision.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      revisionNumber: nextRevision,
      superseded: false,
      statusAtRevision: order.status,
      changedBy: req.auth!.user._id,
      changedByName: req.auth!.user.name,
      changedByRole: req.auth!.user.role,
      changeReason: req.body.changeReason,
      diffSummary,
      snapshot: {
        items: builtItems,
        totalLines: builtItems.length,
        totalQuantityPieces: nextQty,
        totalAmountPaise,
        customerNote: order.customerNote,
        internalNotes: order.internalNotes,
        productionInstructions: order.productionInstructions,
        priority: order.priority,
      },
    });

    if (postRelease) {
      await ProductionJob.updateMany(
        { orderId: order._id, superseded: false },
        { $set: { superseded: true, status: 'SUPERSEDED' } }
      );

      await ProductionJob.create({
        orderId: order._id,
        orderNumber: order.orderNumber,
        revisionNumber: nextRevision,
        superseded: false,
        customerReference: order.customerSnapshot.companyName,
        customerCode: order.customerSnapshot.customerCode,
        priority: order.priority,
        status: 'RELEASED',
        productionInstructions: order.productionInstructions,
        items: builtItems.map((item) => ({
          lineId: item.lineId,
          productId: item.productId,
          productName: item.productName,
          modelCode: item.modelCode,
          sku: item.sku,
          productImage: item.productImage,
          capacityLabel: item.capacityLabel,
          bodyColour: item.bodyColour,
          capRequired: item.capRequired,
          capTypeName: item.capTypeName,
          capColourName: item.capColourName,
          secondaryCapColourName: item.secondaryCapColourName,
          includedComponents: item.includedComponents,
          accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
          packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
          targetQuantity: item.quantityPieces,
          completedQuantity: 0,
        })),
        approvedAt: new Date(),
        approvedByName: req.auth!.user.name,
      });

      await createNotification({
        targetRole: 'PRODUCTION',
        type: 'ORDER_REVISED',
        title: `REVISED Production Order ${order.orderNumber} (R${nextRevision})`,
        message: `Previous job sheet superseded. Reason: ${req.body.changeReason}. Acknowledgment required.`,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    }

    await recordAuditLog({
      actor: req.auth!.user,
      action: 'ORDER_REVISED',
      entityType: 'Order',
      entityId: order._id.toString(),
      metadata: { orderNumber: order.orderNumber, revisionNumber: nextRevision, reason: req.body.changeReason },
      ipAddress: req.ip,
    });

    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

const statusSchema = z.object({
  status: z.enum([
    'RECEIVED',
    'UNDER_REVIEW',
    'CONFIRMED',
    'RELEASED_TO_PRODUCTION',
    'IN_PRODUCTION',
    'READY',
    'COMPLETED',
    'CANCELLED',
  ]),
  reason: z.string().max(400).optional().default(''),
});

router.post('/orders/:id/status', requirePermission('orders:write'), validateBody(statusSchema), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    const nextStatus = req.body.status as OrderStatus;
    assertValidOrderTransition(order.status, nextStatus);

    order.status = nextStatus;
    order.version += 1;

    if (nextStatus === 'CONFIRMED') {
      order.confirmedAt = new Date();
      order.confirmedBy = req.auth!.user._id;
      await createNotification({
        targetRole: 'CUSTOMER',
        customerId: order.customerId,
        type: 'ORDER_CONFIRMED',
        title: `Order ${order.orderNumber} Confirmed`,
        message: `Your order for ${order.totalQuantityPieces} pcs has been confirmed by Amba Plastolite.`,
        orderId: order._id,
        orderNumber: order.orderNumber,
        whatsappTargetPhone: order.customerSnapshot.mobile,
      });
    }

    if (nextStatus === 'RELEASED_TO_PRODUCTION') {
      order.releasedAt = new Date();
      order.releasedBy = req.auth!.user._id;

      const existingActive = await ProductionJob.findOne({ orderId: order._id, superseded: false });
      if (!existingActive) {
        await ProductionJob.create({
          orderId: order._id,
          orderNumber: order.orderNumber,
          revisionNumber: order.currentRevision,
          superseded: false,
          customerReference: order.customerSnapshot.companyName,
          customerCode: order.customerSnapshot.customerCode,
          priority: order.priority,
          status: 'RELEASED',
          productionInstructions: order.productionInstructions,
          items: order.items.map((item) => ({
            lineId: item.lineId,
            productId: item.productId,
            productName: item.productName,
            modelCode: item.modelCode,
            sku: item.sku,
            productImage: item.productImage,
            capacityLabel: item.capacityLabel,
            bodyColour: item.bodyColour,
            capRequired: item.capRequired,
            capTypeName: item.capTypeName,
            capColourName: item.capColourName,
            secondaryCapColourName: item.secondaryCapColourName,
            includedComponents: item.includedComponents,
            accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
            packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
            targetQuantity: item.quantityPieces,
            completedQuantity: 0,
          })),
          approvedAt: order.confirmedAt || new Date(),
          approvedByName: req.auth!.user.name,
        });
      }

      await createNotification({
        targetRole: 'PRODUCTION',
        type: 'RELEASED_TO_PRODUCTION',
        title: `Production Released: ${order.orderNumber}`,
        message: `${order.customerSnapshot.companyName} — ${order.totalQuantityPieces} pcs ready for manufacturing.`,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    }

    if (nextStatus === 'COMPLETED') {
      order.completedAt = new Date();
    }

    if (nextStatus === 'CANCELLED') {
      order.cancelledAt = new Date();
      order.cancellationReason = req.body.reason || 'Cancelled by administrator';
      await ProductionJob.updateMany(
        { orderId: order._id, superseded: false },
        { $set: { superseded: true, status: 'SUPERSEDED' } }
      );
    }

    await order.save();

    await recordAuditLog({
      actor: req.auth!.user,
      action: `ORDER_STATUS_${nextStatus}`,
      entityType: 'Order',
      entityId: order._id.toString(),
      metadata: { orderNumber: order.orderNumber, reason: req.body.reason },
      ipAddress: req.ip,
    });

    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id/pdf', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    const kindParam = (req.query.type as string) || 'CONFIRMED_ORDER';
    const validKinds: PdfDocumentKind[] = ['CUSTOMER_RECEIPT', 'CONFIRMED_ORDER', 'PRODUCTION_JOB_SHEET'];
    const kind: PdfDocumentKind = validKinds.includes(kindParam as PdfDocumentKind)
      ? (kindParam as PdfDocumentKind)
      : 'CONFIRMED_ORDER';

    const revNumber = req.query.revision ? Number(req.query.revision) : order.currentRevision;
    const revision = await OrderRevision.findOne({ orderId: order._id, revisionNumber: revNumber });
    const job = await ProductionJob.findOne({ orderId: order._id, revisionNumber: revNumber });

    const pdf = await generateOrderPdfBuffer({ kind, order, revision, productionJob: job });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${order.orderNumber}-${kind}-R${revNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

export default router;
