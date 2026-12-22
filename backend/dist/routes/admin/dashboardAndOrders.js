"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Order_1 = require("../../models/Order");
const OrderRevision_1 = require("../../models/OrderRevision");
const ProductionJob_1 = require("../../models/ProductionJob");
const Customer_1 = require("../../models/Customer");
const Notification_1 = require("../../models/Notification");
const Counter_1 = require("../../models/Counter");
const errorAndValidation_1 = require("../../middleware/errorAndValidation");
const auth_1 = require("../../middleware/auth");
const configEngineService_1 = require("../../services/configEngineService");
const orderStateMachine_1 = require("../../services/orderStateMachine");
const notificationService_1 = require("../../services/notificationService");
const auditService_1 = require("../../services/auditService");
const pdfService_1 = require("../../services/pdfService");
const errors_1 = require("../../utils/errors");
const router = (0, express_1.Router)();
router.get('/dashboard', async (_req, res, next) => {
    try {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const [facetResult, recentOrders, unreadNotifications] = await Promise.all([
            Order_1.Order.aggregate([
                {
                    $facet: {
                        newToday: [{ $match: { createdAt: { $gte: startOfToday } } }, { $count: 'c' }],
                        awaitingReview: [{ $match: { status: { $in: ['RECEIVED', 'UNDER_REVIEW'] } } }, { $count: 'c' }],
                        confirmed: [{ $match: { status: 'CONFIRMED' } }, { $count: 'c' }],
                        releasedToProduction: [{ $match: { status: 'RELEASED_TO_PRODUCTION' } }, { $count: 'c' }],
                        inProduction: [{ $match: { status: 'IN_PRODUCTION' } }, { $count: 'c' }],
                        completed: [{ $match: { status: 'COMPLETED' } }, { $count: 'c' }],
                        pending: [
                            { $match: { status: { $nin: ['COMPLETED', 'CANCELLED'] } } },
                            { $group: { _id: null, totalQty: { $sum: '$totalQuantityPieces' }, count: { $sum: 1 } } },
                        ],
                    },
                },
            ]),
            Order_1.Order.find().sort({ createdAt: -1 }).limit(10).lean(),
            Notification_1.Notification.countDocuments({ targetRole: 'ADMIN', isRead: false }),
        ]);
        const f = facetResult[0] || {};
        res.json({
            success: true,
            stats: {
                newToday: f.newToday?.[0]?.c || 0,
                awaitingReview: f.awaitingReview?.[0]?.c || 0,
                confirmed: f.confirmed?.[0]?.c || 0,
                releasedToProduction: f.releasedToProduction?.[0]?.c || 0,
                inProduction: f.inProduction?.[0]?.c || 0,
                completed: f.completed?.[0]?.c || 0,
                pendingQuantitiesPieces: f.pending?.[0]?.totalQty || 0,
                pendingOrderCount: f.pending?.[0]?.count || 0,
                unreadNotifications,
            },
            recentActivity: recentOrders,
        });
    }
    catch (err) {
        next(err);
    }
});
router.get('/orders', async (req, res, next) => {
    try {
        const { status, search, customerId, dateFrom, dateTo, sort, paymentStatus } = req.query;
        const filter = {};
        if (status === 'ACTIVE') {
            filter.status = { $nin: ['COMPLETED', 'CANCELLED'] };
        }
        else if (status && status !== 'ALL') {
            filter.status = status;
        }
        if (paymentStatus === 'DUE') {
            filter.paymentStatus = { $in: ['UNPAID', 'PARTIAL'] };
            if (!status || status === 'ALL') {
                filter.status = { $ne: 'CANCELLED' };
            }
        }
        else if (paymentStatus && ['UNPAID', 'PARTIAL', 'PAID'].includes(paymentStatus)) {
            filter.paymentStatus = paymentStatus;
        }
        if (customerId) {
            filter.customerId = customerId;
        }
        if (dateFrom || dateTo) {
            const createdAt = {};
            if (dateFrom)
                createdAt.$gte = new Date(dateFrom);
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
        const [ordersRaw, countsAgg] = await Promise.all([
            Order_1.Order.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
            Order_1.Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        ]);
        const stageCounts = {};
        let totalAll = 0;
        let totalActive = 0;
        for (const row of countsAgg) {
            stageCounts[row._id] = row.count;
            totalAll += row.count;
            if (row._id !== 'COMPLETED' && row._id !== 'CANCELLED') {
                totalActive += row.count;
            }
        }
        stageCounts.ALL = totalAll;
        stageCounts.ACTIVE = totalActive;
        const STAGE_PRIORITY = {
            RECEIVED: 1,
            UNDER_REVIEW: 2,
            READY: 3,
            CONFIRMED: 4,
            RELEASED_TO_PRODUCTION: 5,
            IN_PRODUCTION: 6,
            COMPLETED: 7,
            CANCELLED: 8,
        };
        const orders = sort === 'oldest'
            ? [...ordersRaw].reverse()
            : sort === 'newest'
                ? ordersRaw
                : [...ordersRaw].sort((a, b) => {
                    const pa = STAGE_PRIORITY[a.status] ?? 99;
                    const pb = STAGE_PRIORITY[b.status] ?? 99;
                    if (pa !== pb)
                        return pa - pb;
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                });
        res.json({ success: true, orders, stageCounts });
    }
    catch (err) {
        next(err);
    }
});
router.get('/orders/:id', async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id).lean();
        if (!order)
            throw new errors_1.AppError('Order not found', 404, 'ORDER_NOT_FOUND');
        const [revisions, productionJobs] = await Promise.all([
            OrderRevision_1.OrderRevision.find({ orderId: order._id }).sort({ revisionNumber: -1 }).lean(),
            ProductionJob_1.ProductionJob.find({ orderId: order._id }).sort({ revisionNumber: -1 }).lean(),
        ]);
        const whatsappLink = (0, notificationService_1.buildManualWhatsAppLink)(order.customerSnapshot.mobile, `Hello ${order.customerSnapshot.contactName}, regarding your Amba Plastolite order ${order.orderNumber} (Status: ${order.status}, ${order.totalQuantityPieces} pcs).`);
        res.json({ success: true, order, revisions, productionJobs, whatsappLink });
    }
    catch (err) {
        next(err);
    }
});
const adminOrderLineSchema = zod_1.z.object({
    lineId: zod_1.z.string().optional(),
    productId: zod_1.z.string(),
    variantKey: zod_1.z.string(),
    capRequired: zod_1.z.boolean().optional().default(true),
    capTypeId: zod_1.z.string().optional(),
    capColourId: zod_1.z.string().optional(),
    secondaryCapColourId: zod_1.z.string().optional(),
    capSplit: zod_1.z.array(zod_1.z.object({ capColourId: zod_1.z.string(), quantity: zod_1.z.number().int().positive() })).optional(),
    selectedAccessories: zod_1.z.array(zod_1.z.object({ code: zod_1.z.string(), quantity: zod_1.z.number().int().positive().optional() })).optional(),
    quantityMode: zod_1.z.enum(['PIECES', 'PACKS']).default('PIECES'),
    quantityValue: zod_1.z.number().positive(),
    overrideUnitPricePaise: zod_1.z.number().int().nonnegative().optional(),
    itemNotes: zod_1.z.string().max(400).optional(),
});
const createAdminOrderSchema = zod_1.z.object({
    customerId: zod_1.z.string(),
    items: zod_1.z.array(adminOrderLineSchema).min(1),
    customerNote: zod_1.z.string().max(1000).optional().default(''),
    internalNotes: zod_1.z.string().max(1000).optional().default(''),
    productionInstructions: zod_1.z.string().max(1000).optional().default(''),
    priority: zod_1.z.enum(['NORMAL', 'HIGH', 'URGENT']).optional().default('NORMAL'),
    autoConfirm: zod_1.z.boolean().optional().default(false),
    autoReleaseToProduction: zod_1.z.boolean().optional().default(false),
});
router.get('/customers/:customerId/last-order', async (req, res, next) => {
    try {
        const lastOrder = await Order_1.Order.findOne({ customerId: req.params.customerId })
            .sort({ createdAt: -1 })
            .lean();
        res.json({ success: true, order: lastOrder || null });
    }
    catch (err) {
        next(err);
    }
});
router.post('/orders', (0, auth_1.requirePermission)('orders:write'), (0, errorAndValidation_1.validateBody)(createAdminOrderSchema), async (req, res, next) => {
    try {
        const customer = await Customer_1.Customer.findById(req.body.customerId);
        if (!customer)
            throw new errors_1.AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
        const [builtItems, policy] = await Promise.all([
            Promise.all(req.body.items.map(async (raw) => {
                const built = await (0, configEngineService_1.validateAndBuildOrderLine)(raw, customer);
                if (typeof raw.overrideUnitPricePaise === 'number') {
                    built.unitPricePaise = raw.overrideUnitPricePaise;
                    built.lineTotalPaise = raw.overrideUnitPricePaise * built.quantityPieces;
                }
                return built;
            })),
            (0, configEngineService_1.resolveEffectivePricingPolicy)(customer),
        ]);
        const totalQuantityPieces = builtItems.reduce((s, i) => s + i.quantityPieces, 0);
        const totalAmountPaise = builtItems.reduce((s, i) => s + i.lineTotalPaise, 0);
        const year = new Date().getFullYear();
        const seq = await (0, Counter_1.getNextSequence)(`ORDER_${year}`);
        const orderNumber = `APL-${year}-${String(seq).padStart(4, '0')}`;
        const shouldRelease = Boolean(req.body.autoReleaseToProduction);
        const shouldConfirm = shouldRelease || Boolean(req.body.autoConfirm);
        const initialStatus = shouldRelease
            ? 'RELEASED_TO_PRODUCTION'
            : shouldConfirm
                ? 'CONFIRMED'
                : 'RECEIVED';
        const order = await Order_1.Order.create({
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
            ...(shouldConfirm ? { confirmedAt: new Date(), confirmedBy: req.auth.user._id } : {}),
            ...(shouldRelease ? { releasedAt: new Date(), releasedBy: req.auth.user._id } : {}),
            createdBy: req.auth.user._id,
        });
        await OrderRevision_1.OrderRevision.create({
            orderId: order._id,
            orderNumber: order.orderNumber,
            revisionNumber: 1,
            superseded: false,
            statusAtRevision: initialStatus,
            changedBy: req.auth.user._id,
            changedByName: req.auth.user.name,
            changedByRole: req.auth.user.role,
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
            await ProductionJob_1.ProductionJob.create({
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
                    capSplit: item.capSplit || [],
                    includedComponents: item.includedComponents,
                    accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
                    packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
                    targetQuantity: item.quantityPieces,
                    completedQuantity: 0,
                })),
                approvedAt: order.confirmedAt || new Date(),
                approvedByName: req.auth.user.name,
            });
            await (0, notificationService_1.createNotification)({
                targetRole: 'PRODUCTION',
                type: 'RELEASED_TO_PRODUCTION',
                title: `Production Released: ${order.orderNumber}`,
                message: `${order.customerSnapshot.companyName} — ${order.totalQuantityPieces} pcs ready for manufacturing.`,
                orderId: order._id,
                orderNumber: order.orderNumber,
            });
        }
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'ADMIN_ORDER_CREATED',
            entityType: 'Order',
            entityId: order._id.toString(),
            metadata: { orderNumber, customerCode: customer.customerCode, initialStatus },
            ipAddress: req.ip,
        });
        res.status(201).json({ success: true, order });
    }
    catch (err) {
        next(err);
    }
});
const editOrderSchema = zod_1.z.object({
    version: zod_1.z.number().int().positive(),
    changeReason: zod_1.z.string().trim().min(3, 'Revision reason is required'),
    items: zod_1.z.array(adminOrderLineSchema).min(1),
    customerNote: zod_1.z.string().max(1000).optional(),
    internalNotes: zod_1.z.string().max(1000).optional(),
    productionInstructions: zod_1.z.string().max(1000).optional(),
    priority: zod_1.z.enum(['NORMAL', 'HIGH', 'URGENT']).optional(),
});
router.put('/orders/:id', (0, auth_1.requirePermission)('orders:write'), (0, errorAndValidation_1.validateBody)(editOrderSchema), async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errors_1.AppError('Order not found', 404, 'ORDER_NOT_FOUND');
        if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
            throw new errors_1.AppError(`Cannot modify an order that is ${order.status}`, 400, 'ORDER_LOCKED');
        }
        if (order.version !== req.body.version) {
            throw new errors_1.AppError('This order was updated by another administrator. Please reload before saving.', 409, 'VERSION_CONFLICT', { currentVersion: order.version });
        }
        const customer = await Customer_1.Customer.findById(order.customerId);
        const builtItems = await Promise.all(req.body.items.map(async (raw) => {
            const built = await (0, configEngineService_1.validateAndBuildOrderLine)(raw, customer);
            if (typeof raw.overrideUnitPricePaise === 'number') {
                built.unitPricePaise = raw.overrideUnitPricePaise;
                built.lineTotalPaise = raw.overrideUnitPricePaise * built.quantityPieces;
            }
            return built;
        }));
        const diffSummary = [];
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
        const postRelease = (0, orderStateMachine_1.isReleasedOrInProduction)(order.status);
        await OrderRevision_1.OrderRevision.updateMany({ orderId: order._id, superseded: false }, { $set: { superseded: true } });
        const totalAmountPaise = builtItems.reduce((s, i) => s + i.lineTotalPaise, 0);
        order.items = builtItems;
        order.totalLines = builtItems.length;
        order.totalQuantityPieces = nextQty;
        order.totalAmountPaise = totalAmountPaise;
        const currentPaid = order.paidAmountPaise || 0;
        order.paymentStatus =
            totalAmountPaise > 0 && currentPaid >= totalAmountPaise
                ? 'PAID'
                : currentPaid > 0
                    ? 'PARTIAL'
                    : 'UNPAID';
        if (req.body.customerNote !== undefined)
            order.customerNote = req.body.customerNote;
        if (req.body.internalNotes !== undefined)
            order.internalNotes = req.body.internalNotes;
        if (req.body.productionInstructions !== undefined)
            order.productionInstructions = req.body.productionInstructions;
        if (req.body.priority !== undefined)
            order.priority = req.body.priority;
        order.currentRevision = nextRevision;
        order.version += 1;
        await order.save();
        await OrderRevision_1.OrderRevision.create({
            orderId: order._id,
            orderNumber: order.orderNumber,
            revisionNumber: nextRevision,
            superseded: false,
            statusAtRevision: order.status,
            changedBy: req.auth.user._id,
            changedByName: req.auth.user.name,
            changedByRole: req.auth.user.role,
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
            await ProductionJob_1.ProductionJob.updateMany({ orderId: order._id, superseded: false }, { $set: { superseded: true, status: 'SUPERSEDED' } });
            await ProductionJob_1.ProductionJob.create({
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
                    capSplit: item.capSplit || [],
                    includedComponents: item.includedComponents,
                    accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
                    packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
                    targetQuantity: item.quantityPieces,
                    completedQuantity: 0,
                })),
                approvedAt: new Date(),
                approvedByName: req.auth.user.name,
            });
            await (0, notificationService_1.createNotification)({
                targetRole: 'PRODUCTION',
                type: 'ORDER_REVISED',
                title: `REVISED Production Order ${order.orderNumber} (R${nextRevision})`,
                message: `Previous job sheet superseded. Reason: ${req.body.changeReason}. Acknowledgment required.`,
                orderId: order._id,
                orderNumber: order.orderNumber,
            });
        }
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'ORDER_REVISED',
            entityType: 'Order',
            entityId: order._id.toString(),
            metadata: { orderNumber: order.orderNumber, revisionNumber: nextRevision, reason: req.body.changeReason },
            ipAddress: req.ip,
        });
        res.json({ success: true, order });
    }
    catch (err) {
        next(err);
    }
});
const statusSchema = zod_1.z.object({
    status: zod_1.z.enum([
        'RECEIVED',
        'UNDER_REVIEW',
        'CONFIRMED',
        'RELEASED_TO_PRODUCTION',
        'IN_PRODUCTION',
        'READY',
        'COMPLETED',
        'CANCELLED',
    ]),
    reason: zod_1.z.string().max(400).optional().default(''),
    confirmAndRelease: zod_1.z.boolean().optional().default(false),
});
router.post('/orders/:id/status', (0, auth_1.requirePermission)('orders:write'), (0, errorAndValidation_1.validateBody)(statusSchema), async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errors_1.AppError('Order not found', 404, 'ORDER_NOT_FOUND');
        const nextStatus = req.body.status;
        if (req.body.confirmAndRelease &&
            nextStatus === 'RELEASED_TO_PRODUCTION' &&
            (order.status === 'RECEIVED' || order.status === 'UNDER_REVIEW')) {
            (0, orderStateMachine_1.assertValidOrderTransition)(order.status, 'CONFIRMED');
            order.confirmedAt = new Date();
            order.confirmedBy = req.auth.user._id;
            (0, orderStateMachine_1.assertValidOrderTransition)('CONFIRMED', 'RELEASED_TO_PRODUCTION');
        }
        else {
            (0, orderStateMachine_1.assertValidOrderTransition)(order.status, nextStatus);
        }
        order.status = nextStatus;
        order.version += 1;
        if (nextStatus === 'CONFIRMED' || (req.body.confirmAndRelease && nextStatus === 'RELEASED_TO_PRODUCTION')) {
            if (!order.confirmedAt) {
                order.confirmedAt = new Date();
                order.confirmedBy = req.auth.user._id;
            }
            await (0, notificationService_1.createNotification)({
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
            if (!order.confirmedAt) {
                order.confirmedAt = new Date();
                order.confirmedBy = req.auth.user._id;
            }
            order.releasedAt = new Date();
            order.releasedBy = req.auth.user._id;
            const existingActive = await ProductionJob_1.ProductionJob.findOne({ orderId: order._id, superseded: false });
            if (!existingActive) {
                await ProductionJob_1.ProductionJob.create({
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
                        capSplit: item.capSplit || [],
                        includedComponents: item.includedComponents,
                        accessories: item.accessories.map((a) => ({ code: a.code, label: a.label, quantity: a.quantity })),
                        packingInfo: `${item.packCount} packs x ${item.piecesPerPack} pcs`,
                        targetQuantity: item.quantityPieces,
                        completedQuantity: 0,
                    })),
                    approvedAt: order.confirmedAt || new Date(),
                    approvedByName: req.auth.user.name,
                });
            }
            await (0, notificationService_1.createNotification)({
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
            await (0, notificationService_1.createNotification)({
                targetRole: 'CUSTOMER',
                customerId: order.customerId,
                type: 'PRODUCTION_COMPLETED',
                title: `Order ${order.orderNumber} Completed`,
                message: `Your order (${order.totalQuantityPieces} pcs) has been completed by Amba Plastolite.`,
                orderId: order._id,
                orderNumber: order.orderNumber,
                whatsappTargetPhone: order.customerSnapshot.mobile,
            });
        }
        if (nextStatus === 'CANCELLED') {
            order.cancelledAt = new Date();
            order.cancellationReason = req.body.reason || 'Cancelled by administrator';
            await ProductionJob_1.ProductionJob.updateMany({ orderId: order._id, superseded: false }, { $set: { superseded: true, status: 'SUPERSEDED' } });
        }
        await order.save();
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: `ORDER_STATUS_${nextStatus}`,
            entityType: 'Order',
            entityId: order._id.toString(),
            metadata: { orderNumber: order.orderNumber, reason: req.body.reason },
            ipAddress: req.ip,
        });
        res.json({ success: true, order });
    }
    catch (err) {
        next(err);
    }
});
const paymentUpdateSchema = zod_1.z.object({
    paymentStatus: zod_1.z.enum(['UNPAID', 'PARTIAL', 'PAID']),
    paidAmountPaise: zod_1.z.number().int().nonnegative().optional(),
    paymentMode: zod_1.z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT']).optional(),
    paymentNote: zod_1.z.string().max(400).optional(),
});
router.patch('/orders/:id/payment', (0, auth_1.requirePermission)('orders:write'), (0, errorAndValidation_1.validateBody)(paymentUpdateSchema), async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errors_1.AppError('Order not found', 404, 'ORDER_NOT_FOUND');
        const total = order.totalAmountPaise || 0;
        let paid = 0;
        let nextStatus = req.body.paymentStatus;
        if (nextStatus === 'PAID') {
            paid = total;
        }
        else if (nextStatus === 'UNPAID') {
            paid = 0;
        }
        else {
            paid = Math.min(total, Math.max(0, req.body.paidAmountPaise ?? order.paidAmountPaise ?? 0));
            if (total > 0 && paid >= total)
                nextStatus = 'PAID';
            else if (paid === 0)
                nextStatus = 'UNPAID';
        }
        order.paymentStatus = nextStatus;
        order.paidAmountPaise = paid;
        if (req.body.paymentMode) {
            order.paymentMode = req.body.paymentMode;
        }
        else if (nextStatus === 'UNPAID') {
            order.paymentMode = 'CREDIT';
        }
        if (req.body.paymentNote !== undefined)
            order.paymentNote = req.body.paymentNote;
        order.paymentUpdatedAt = new Date();
        await order.save();
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'ORDER_PAYMENT_UPDATED',
            entityType: 'Order',
            entityId: order._id.toString(),
            metadata: {
                orderNumber: order.orderNumber,
                paymentStatus: order.paymentStatus,
                paidAmountPaise: order.paidAmountPaise,
                paymentMode: order.paymentMode,
            },
            ipAddress: req.ip,
        });
        res.json({ success: true, order });
    }
    catch (err) {
        next(err);
    }
});
router.get('/orders/:id/pdf', async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errors_1.AppError('Order not found', 404, 'ORDER_NOT_FOUND');
        const kindParam = req.query.type || 'CONFIRMED_ORDER';
        const validKinds = ['CUSTOMER_RECEIPT', 'CONFIRMED_ORDER', 'PRODUCTION_JOB_SHEET'];
        const kind = validKinds.includes(kindParam)
            ? kindParam
            : 'CONFIRMED_ORDER';
        const revNumber = req.query.revision ? Number(req.query.revision) : order.currentRevision;
        const revision = await OrderRevision_1.OrderRevision.findOne({ orderId: order._id, revisionNumber: revNumber });
        const job = await ProductionJob_1.ProductionJob.findOne({ orderId: order._id, revisionNumber: revNumber });
        const pdf = await (0, pdfService_1.generateOrderPdfBuffer)({
            kind,
            order,
            revision,
            productionJob: job,
            forceShowPrice: kind !== 'PRODUCTION_JOB_SHEET',
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${order.orderNumber}-${kind}-R${revNumber}.pdf"`);
        res.send(pdf);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=dashboardAndOrders.js.map