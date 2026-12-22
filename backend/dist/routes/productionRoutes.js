"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const ProductionJob_1 = require("../models/ProductionJob");
const Order_1 = require("../models/Order");
const OrderRevision_1 = require("../models/OrderRevision");
const Notification_1 = require("../models/Notification");
const auth_1 = require("../middleware/auth");
const errorAndValidation_1 = require("../middleware/errorAndValidation");
const notificationService_1 = require("../services/notificationService");
const auditService_1 = require("../services/auditService");
const pdfService_1 = require("../services/pdfService");
const errors_1 = require("../utils/errors");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate, (0, auth_1.authorize)('PRODUCTION', 'ADMIN'));
router.get('/jobs', async (req, res, next) => {
    try {
        const includeSuperseded = req.query.includeSuperseded === 'true';
        const filter = includeSuperseded ? {} : { superseded: false };
        if (req.query.status && req.query.status !== 'ALL') {
            filter.status = req.query.status;
        }
        const jobs = await ProductionJob_1.ProductionJob.find(filter).sort({ priority: -1, createdAt: -1 }).limit(100).lean();
        const unreadNotifications = await Notification_1.Notification.countDocuments({ targetRole: 'PRODUCTION', isRead: false });
        res.json({ success: true, jobs, unreadNotifications });
    }
    catch (err) {
        next(err);
    }
});
router.get('/jobs/consolidated', async (_req, res, next) => {
    try {
        const activeJobs = await ProductionJob_1.ProductionJob.find({
            superseded: false,
            status: { $in: ['RELEASED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'PARTIAL'] },
        }).lean();
        const groups = new Map();
        for (const job of activeJobs) {
            for (const item of job.items) {
                const capCol = item.capRequired
                    ? `${item.capColourName || 'Standard'}${item.secondaryCapColourName ? ` / ${item.secondaryCapColourName}` : ''}`
                    : 'Without Cap';
                const key = `${item.modelCode}::${item.capacityLabel}::${item.bodyColour}::${item.capTypeName || 'Std'}::${capCol}`;
                let group = groups.get(key);
                if (!group) {
                    group = {
                        productName: item.productName,
                        modelCode: item.modelCode,
                        capacityLabel: item.capacityLabel,
                        bodyColour: item.bodyColour,
                        capTypeName: item.capTypeName || 'Standard Cap',
                        capColourName: capCol,
                        accessoriesSummary: {},
                        totalTargetQty: 0,
                        totalCompletedQty: 0,
                        orderRefs: [],
                    };
                    groups.set(key, group);
                }
                group.totalTargetQty += item.targetQuantity;
                group.totalCompletedQty += item.completedQuantity;
                for (const acc of item.accessories) {
                    group.accessoriesSummary[acc.label] = (group.accessoriesSummary[acc.label] || 0) + acc.quantity;
                }
                group.orderRefs.push({
                    jobId: job._id.toString(),
                    orderNumber: job.orderNumber,
                    customerReference: job.customerReference,
                    qty: item.targetQuantity,
                });
            }
        }
        res.json({ success: true, consolidated: Array.from(groups.values()) });
    }
    catch (err) {
        next(err);
    }
});
router.get('/jobs/:id', async (req, res, next) => {
    try {
        const job = await ProductionJob_1.ProductionJob.findById(req.params.id).lean();
        if (!job)
            throw new errors_1.AppError('Production job not found', 404, 'JOB_NOT_FOUND');
        res.json({ success: true, job });
    }
    catch (err) {
        next(err);
    }
});
router.post('/jobs/:id/acknowledge', async (req, res, next) => {
    try {
        const job = await ProductionJob_1.ProductionJob.findById(req.params.id);
        if (!job)
            throw new errors_1.AppError('Production job not found', 404, 'JOB_NOT_FOUND');
        if (job.superseded) {
            throw new errors_1.AppError('This job sheet is superseded by a newer revision. Please open the latest revision.', 400, 'JOB_SUPERSEDED');
        }
        job.acknowledgedAt = new Date();
        job.acknowledgedBy = req.auth.user._id;
        job.acknowledgedByName = req.auth.user.name;
        if (job.status === 'RELEASED')
            job.status = 'ACKNOWLEDGED';
        await job.save();
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'PRODUCTION_JOB_ACKNOWLEDGED',
            entityType: 'ProductionJob',
            entityId: job._id.toString(),
            metadata: { orderNumber: job.orderNumber, revisionNumber: job.revisionNumber },
        });
        res.json({ success: true, job });
    }
    catch (err) {
        next(err);
    }
});
const progressSchema = zod_1.z.object({
    status: zod_1.z.enum(['IN_PROGRESS', 'PARTIAL', 'COMPLETED']),
    staffNotes: zod_1.z.string().max(1000).optional(),
    itemProgress: zod_1.z
        .array(zod_1.z.object({
        lineId: zod_1.z.string(),
        completedQuantity: zod_1.z.number().int().nonnegative(),
    }))
        .optional(),
});
router.patch('/jobs/:id/progress', (0, errorAndValidation_1.validateBody)(progressSchema), async (req, res, next) => {
    try {
        const job = await ProductionJob_1.ProductionJob.findById(req.params.id);
        if (!job)
            throw new errors_1.AppError('Production job not found', 404, 'JOB_NOT_FOUND');
        if (job.superseded) {
            throw new errors_1.AppError('Cannot update a superseded job sheet', 400, 'JOB_SUPERSEDED');
        }
        if (!job.acknowledgedAt) {
            job.acknowledgedAt = new Date();
            job.acknowledgedBy = req.auth.user._id;
            job.acknowledgedByName = req.auth.user.name;
        }
        if (req.body.itemProgress) {
            for (const prog of req.body.itemProgress) {
                const line = job.items.find((i) => i.lineId === prog.lineId);
                if (line) {
                    line.completedQuantity = Math.min(line.targetQuantity, prog.completedQuantity);
                }
            }
        }
        if (req.body.status === 'COMPLETED') {
            job.items.forEach((i) => {
                if (i.completedQuantity < i.targetQuantity)
                    i.completedQuantity = i.targetQuantity;
            });
            job.completedAt = new Date();
        }
        else if (!job.startedAt) {
            job.startedAt = new Date();
        }
        if (req.body.staffNotes !== undefined)
            job.staffNotes = req.body.staffNotes;
        job.status = req.body.status;
        await job.save();
        // Sync parent order status cleanly (do not overwrite COMPLETED/CANCELLED orders)
        const order = await Order_1.Order.findById(job.orderId);
        if (order && order.status !== 'COMPLETED' && order.status !== 'CANCELLED') {
            if (req.body.status === 'IN_PROGRESS' || req.body.status === 'PARTIAL') {
                order.status = 'IN_PRODUCTION';
                order.version += 1;
                await order.save();
            }
            else if (req.body.status === 'COMPLETED') {
                order.status = 'READY';
                order.version += 1;
                await order.save();
                await (0, notificationService_1.createNotification)({
                    targetRole: 'ADMIN',
                    type: 'PRODUCTION_COMPLETED',
                    title: `Production Ready: ${order.orderNumber}`,
                    message: `${job.customerReference} — Production marked complete by ${req.auth.user.name}.`,
                    orderId: order._id,
                    orderNumber: order.orderNumber,
                });
                await (0, notificationService_1.createNotification)({
                    targetRole: 'CUSTOMER',
                    customerId: order.customerId,
                    type: 'PRODUCTION_COMPLETED',
                    title: `Order ${order.orderNumber} Ready`,
                    message: `Your order (${order.totalQuantityPieces} pcs) is manufactured and ready for dispatch.`,
                    orderId: order._id,
                    orderNumber: order.orderNumber,
                    whatsappTargetPhone: order.customerSnapshot.mobile,
                });
            }
        }
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: `PRODUCTION_${req.body.status}`,
            entityType: 'ProductionJob',
            entityId: job._id.toString(),
            metadata: { orderNumber: job.orderNumber },
        });
        res.json({ success: true, job });
    }
    catch (err) {
        next(err);
    }
});
router.get('/jobs/:id/pdf', async (req, res, next) => {
    try {
        const job = await ProductionJob_1.ProductionJob.findById(req.params.id);
        if (!job)
            throw new errors_1.AppError('Production job not found', 404, 'JOB_NOT_FOUND');
        const order = await Order_1.Order.findById(job.orderId);
        if (!order)
            throw new errors_1.AppError('Parent order not found', 404, 'ORDER_NOT_FOUND');
        const revision = await OrderRevision_1.OrderRevision.findOne({
            orderId: order._id,
            revisionNumber: job.revisionNumber,
        });
        const pdf = await (0, pdfService_1.generateOrderPdfBuffer)({
            kind: 'PRODUCTION_JOB_SHEET',
            order,
            revision,
            productionJob: job,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${job.orderNumber}-JOB-R${job.revisionNumber}.pdf"`);
        res.send(pdf);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=productionRoutes.js.map