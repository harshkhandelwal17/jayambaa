"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const argon2_1 = __importDefault(require("argon2"));
const zod_1 = require("zod");
const Customer_1 = require("../../models/Customer");
const Order_1 = require("../../models/Order");
const User_1 = require("../../models/User");
const CustomerPricing_1 = require("../../models/CustomerPricing");
const Counter_1 = require("../../models/Counter");
const errorAndValidation_1 = require("../../middleware/errorAndValidation");
const auth_1 = require("../../middleware/auth");
const auditService_1 = require("../../services/auditService");
const errors_1 = require("../../utils/errors");
const router = (0, express_1.Router)();
router.get('/customers', async (req, res, next) => {
    try {
        const { search, status } = req.query;
        const filter = {};
        if (status && status !== 'ALL')
            filter.status = status;
        if (search && search.trim()) {
            const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const rx = new RegExp(q, 'i');
            filter.$or = [{ companyName: rx }, { contactName: rx }, { customerCode: rx }, { mobile: rx }, { city: rx }];
        }
        const [customersRaw, khataAgg] = await Promise.all([
            Customer_1.Customer.find(filter).sort({ createdAt: -1 }).lean(),
            Order_1.Order.aggregate([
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
        const khataMap = new Map();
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
    }
    catch (err) {
        next(err);
    }
});
const createCustomerSchema = zod_1.z.object({
    customerCode: zod_1.z.string().trim().optional(),
    contactName: zod_1.z.string().trim().min(2),
    companyName: zod_1.z.string().trim().min(2),
    mobile: zod_1.z.string().trim().min(8).max(15),
    password: zod_1.z.string().min(6),
    billingAddress: zod_1.z.string().trim().min(3),
    deliveryAddress: zod_1.z.string().trim().min(3),
    city: zod_1.z.string().trim().min(2),
    state: zod_1.z.string().trim().min(2),
    gstNumber: zod_1.z.string().trim().optional().default(''),
    internalNotes: zod_1.z.string().optional().default(''),
    status: zod_1.z.enum(['ACTIVE', 'DISABLED']).optional().default('ACTIVE'),
    allowedProductIds: zod_1.z.array(zod_1.z.string()).optional().default([]),
    blockedProductIds: zod_1.z.array(zod_1.z.string()).optional().default([]),
    pricingMode: zod_1.z.enum(['INHERIT', 'HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED']).optional().default('INHERIT'),
    preferredLanguage: zod_1.z.enum(['en', 'hi']).optional().default('en'),
});
router.post('/customers', (0, auth_1.requirePermission)('customers:write'), (0, errorAndValidation_1.validateBody)(createCustomerSchema), async (req, res, next) => {
    try {
        let customerCode = req.body.customerCode?.toUpperCase();
        if (!customerCode) {
            const seq = await (0, Counter_1.getNextSequence)('CUSTOMER_CODE');
            customerCode = `CUST-${String(seq).padStart(4, '0')}`;
        }
        const existing = await Customer_1.Customer.findOne({
            $or: [{ customerCode }, { mobile: req.body.mobile }],
        });
        if (existing) {
            throw new errors_1.AppError('Customer with this Customer ID or Mobile already exists', 409, 'DUPLICATE_CUSTOMER');
        }
        const passwordHash = await argon2_1.default.hash(req.body.password, { type: argon2_1.default.argon2id });
        const customer = await Customer_1.Customer.create({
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
        const user = await User_1.User.create({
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
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'CUSTOMER_CREATED',
            entityType: 'Customer',
            entityId: customer._id.toString(),
            metadata: { customerCode, companyName: customer.companyName },
            ipAddress: req.ip,
        });
        res.status(201).json({ success: true, customer });
    }
    catch (err) {
        next(err);
    }
});
const updateCustomerSchema = createCustomerSchema.partial().omit({ password: true, customerCode: true });
router.put('/customers/:id', (0, auth_1.requirePermission)('customers:write'), (0, errorAndValidation_1.validateBody)(updateCustomerSchema), async (req, res, next) => {
    try {
        const customer = await Customer_1.Customer.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!customer)
            throw new errors_1.AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
        if (customer.userId) {
            const userUpdate = {};
            if (req.body.contactName)
                userUpdate.name = req.body.contactName;
            if (req.body.mobile)
                userUpdate.mobile = req.body.mobile;
            if (req.body.status)
                userUpdate.isActive = req.body.status === 'ACTIVE';
            await User_1.User.updateOne({ _id: customer.userId }, { $set: userUpdate });
            if (req.body.status === 'DISABLED') {
                await (0, auth_1.revokeAllUserSessions)(customer.userId.toString());
            }
        }
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'CUSTOMER_UPDATED',
            entityType: 'Customer',
            entityId: customer._id.toString(),
            ipAddress: req.ip,
        });
        res.json({ success: true, customer });
    }
    catch (err) {
        next(err);
    }
});
router.post('/customers/:id/reset-password', (0, auth_1.requirePermission)('customers:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({ newPassword: zod_1.z.string().min(6) })), async (req, res, next) => {
    try {
        const customer = await Customer_1.Customer.findById(req.params.id);
        if (!customer || !customer.userId)
            throw new errors_1.AppError('Customer user not found', 404, 'NOT_FOUND');
        const passwordHash = await argon2_1.default.hash(req.body.newPassword, { type: argon2_1.default.argon2id });
        await User_1.User.updateOne({ _id: customer.userId }, { $set: { passwordHash, passwordChangedAt: new Date() } });
        await (0, auth_1.revokeAllUserSessions)(customer.userId.toString());
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'CUSTOMER_PASSWORD_RESET',
            entityType: 'Customer',
            entityId: customer._id.toString(),
            ipAddress: req.ip,
        });
        res.json({ success: true, message: 'Password reset and active sessions revoked.' });
    }
    catch (err) {
        next(err);
    }
});
router.get('/customers/:id/pricing', async (req, res, next) => {
    try {
        const pricing = await CustomerPricing_1.CustomerPricing.find({ customerId: req.params.id }).populate('productId', 'name modelCode').lean();
        res.json({ success: true, pricing });
    }
    catch (err) {
        next(err);
    }
});
router.put('/customers/:id/pricing', (0, auth_1.requirePermission)('customers:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({
    entries: zod_1.z.array(zod_1.z.object({
        productId: zod_1.z.string(),
        variantKey: zod_1.z.string(),
        pricePaise: zod_1.z.number().int().nonnegative(),
        notes: zod_1.z.string().optional(),
    })),
})), async (req, res, next) => {
    try {
        for (const entry of req.body.entries) {
            await CustomerPricing_1.CustomerPricing.findOneAndUpdate({ customerId: req.params.id, productId: entry.productId, variantKey: entry.variantKey }, {
                $set: {
                    pricePaise: entry.pricePaise,
                    notes: entry.notes || '',
                    updatedBy: req.auth.user._id,
                },
            }, { upsert: true });
        }
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
const collectPaymentSchema = zod_1.z.object({
    amountPaise: zod_1.z.number().int().positive(),
    paymentMode: zod_1.z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE']).default('CASH'),
    paymentNote: zod_1.z.string().max(400).optional().default(''),
});
router.post('/customers/:id/collect-payment', (0, auth_1.requirePermission)('orders:write'), (0, errorAndValidation_1.validateBody)(collectPaymentSchema), async (req, res, next) => {
    try {
        const customer = await Customer_1.Customer.findById(req.params.id);
        if (!customer)
            throw new errors_1.AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
        const dueOrders = await Order_1.Order.find({
            customerId: customer._id,
            status: { $ne: 'CANCELLED' },
            $expr: { $lt: [{ $ifNull: ['$paidAmountPaise', 0] }, '$totalAmountPaise'] },
        }).sort({ createdAt: 1 });
        if (dueOrders.length === 0) {
            throw new errors_1.AppError('No pending Khata due for this customer', 400, 'NO_KHATA_DUE');
        }
        let remaining = req.body.amountPaise;
        let appliedPaise = 0;
        const appliedOrders = [];
        for (const order of dueOrders) {
            if (remaining <= 0)
                break;
            const alreadyPaid = order.paidAmountPaise || 0;
            const orderDue = Math.max(0, order.totalAmountPaise - alreadyPaid);
            if (orderDue <= 0)
                continue;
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
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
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
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=customersAndPricing.js.map