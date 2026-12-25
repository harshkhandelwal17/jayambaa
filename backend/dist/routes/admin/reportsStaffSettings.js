"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const mongoose_1 = __importDefault(require("mongoose"));
const multer_1 = __importDefault(require("multer"));
const argon2_1 = __importDefault(require("argon2"));
const XLSX = __importStar(require("xlsx"));
const zod_1 = require("zod");
const Order_1 = require("../../models/Order");
const User_1 = require("../../models/User");
const Settings_1 = require("../../models/Settings");
const Notification_1 = require("../../models/Notification");
const AuditLog_1 = require("../../models/AuditLog");
const ProductionJob_1 = require("../../models/ProductionJob");
const errorAndValidation_1 = require("../../middleware/errorAndValidation");
const auth_1 = require("../../middleware/auth");
const mediaService_1 = require("../../services/mediaService");
const auditService_1 = require("../../services/auditService");
const errors_1 = require("../../utils/errors");
const router = (0, express_1.Router)();
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
// Media Upload (Cloudinary / Local)
router.get('/media/config', (_req, res) => {
    res.json({
        success: true,
        cloudinaryConfigured: (0, mediaService_1.isCloudinaryConfigured)(),
    });
});
router.get('/media/signature', (0, auth_1.requirePermission)('catalogue:write'), (req, res, next) => {
    try {
        const sig = (0, mediaService_1.getCloudinarySignature)(req.query.folder || undefined);
        res.json({ success: true, ...sig });
    }
    catch (err) {
        next(err);
    }
});
router.post('/media/upload', upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file)
            throw new errors_1.AppError('No image file provided', 400, 'NO_FILE');
        const asset = await (0, mediaService_1.uploadImageAsset)({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
            entityType: req.body?.entityType,
            entityId: req.body?.entityId,
            uploadedBy: req.auth.user._id.toString(),
        });
        res.status(201).json({ success: true, asset });
    }
    catch (err) {
        next(err);
    }
});
function buildReportsMatch(query) {
    const { dateFrom, dateTo, customerId, productId, status, source, priority, search } = query;
    const match = {};
    if (status && status !== 'ALL') {
        match.status = status;
    }
    else if (!status) {
        match.status = { $ne: 'CANCELLED' };
    }
    if (source && ['CUSTOMER_WEB', 'ADMIN_PHONE', 'REPEAT_ORDER'].includes(source)) {
        match.source = source;
    }
    if (priority && ['NORMAL', 'HIGH', 'URGENT'].includes(priority)) {
        match.priority = priority;
    }
    if (customerId && mongoose_1.default.isValidObjectId(customerId)) {
        match.customerId = new mongoose_1.default.Types.ObjectId(customerId);
    }
    if (productId && mongoose_1.default.isValidObjectId(productId)) {
        match['items.productId'] = new mongoose_1.default.Types.ObjectId(productId);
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
        const match = buildReportsMatch(req.query);
        const [financialAgg, dailyOrders, customerWise, productWise, capacityWise, capColourWise, accessoryWise, pendingOrders, productionCompletion, frequentConfigs, orderLedger, sourceWise, statusWise,] = await Promise.all([
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
            Order_1.Order.find({ status: { $nin: ['COMPLETED', 'CANCELLED'] } })
                .select('orderNumber customerSnapshot.companyName status totalQuantityPieces totalAmountPaise priority createdAt')
                .sort({ createdAt: -1 })
                .limit(50)
                .lean(),
            ProductionJob_1.ProductionJob.aggregate([
                { $match: { superseded: false } },
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            Order_1.Order.aggregate([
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
            Order_1.Order.find(match)
                .select('orderNumber customerSnapshot status priority source totalLines totalQuantityPieces totalAmountPaise paidAmountPaise paymentStatus paymentMode pricingModeSnapshot createdAt items.productName items.capacityLabel items.quantityPieces items.lineTotalPaise')
                .sort({ createdAt: -1 })
                .limit(100)
                .lean(),
            Order_1.Order.aggregate([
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
            Order_1.Order.aggregate([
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
    }
    catch (err) {
        next(err);
    }
});
// Structured Multi-Sheet Excel (.xlsx) Export
router.get('/reports/export.xlsx', async (req, res, next) => {
    try {
        const match = buildReportsMatch(req.query);
        const { dateFrom, dateTo } = req.query;
        const orders = await Order_1.Order.find(match).sort({ createdAt: -1 }).limit(2000).lean();
        const toINR = (paise) => Number(((paise || 0) / 100).toFixed(2));
        let totalPieces = 0;
        let totalAmountPaise = 0;
        let totalPaidPaise = 0;
        let confirmedAmountPaise = 0;
        let completedAmountPaise = 0;
        let pendingAmountPaise = 0;
        const customerMap = new Map();
        const productMap = new Map();
        const capMap = new Map();
        const accMap = new Map();
        const orderRows = [];
        const itemRows = [];
        for (const o of orders) {
            totalPieces += o.totalQuantityPieces || 0;
            totalAmountPaise += o.totalAmountPaise || 0;
            const oPaid = o.paidAmountPaise || 0;
            totalPaidPaise += oPaid;
            if (['CONFIRMED', 'RELEASED_TO_PRODUCTION', 'IN_PRODUCTION', 'READY', 'COMPLETED'].includes(o.status)) {
                confirmedAmountPaise += o.totalAmountPaise || 0;
            }
            if (o.status === 'COMPLETED')
                completedAmountPaise += o.totalAmountPaise || 0;
            if (['RECEIVED', 'UNDER_REVIEW'].includes(o.status))
                pendingAmountPaise += o.totalAmountPaise || 0;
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
                    }
                    else {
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
        const appendSheet = (name, rows) => {
            const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: 'No records for selected filters' }]);
            XLSX.utils.book_append_sheet(wb, ws, name);
        };
        appendSheet('Summary', summaryRows);
        appendSheet('Customer_Orders', orderRows);
        appendSheet('Order_Items_Detail', itemRows);
        appendSheet('Customer_Summary', customerSummaryRows);
        appendSheet('Product_Demand', productRows);
        appendSheet('Cap_&_Accessories', capAccRows);
        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        const fileLabel = `${dateFrom || 'all'}-to-${dateTo || 'latest'}`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="amba-plastolite-report-${fileLabel}.xlsx"`);
        res.send(buffer);
    }
    catch (err) {
        next(err);
    }
});
// Staff management
router.get('/staff', async (_req, res, next) => {
    try {
        const staff = await User_1.User.find({ role: { $in: ['ADMIN', 'PRODUCTION'] } })
            .sort({ createdAt: -1 })
            .lean();
        res.json({ success: true, staff });
    }
    catch (err) {
        next(err);
    }
});
router.post('/staff', (0, auth_1.requirePermission)('staff:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({
    identifier: zod_1.z.string().trim().min(3),
    name: zod_1.z.string().trim().min(2),
    mobile: zod_1.z.string().trim().optional(),
    email: zod_1.z.string().email().optional(),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(['ADMIN', 'PRODUCTION']),
    permissions: zod_1.z.array(zod_1.z.string()).default([]),
})), async (req, res, next) => {
    try {
        const passwordHash = await argon2_1.default.hash(req.body.password, { type: argon2_1.default.argon2id });
        const user = await User_1.User.create({
            identifier: req.body.identifier,
            name: req.body.name,
            mobile: req.body.mobile,
            email: req.body.email,
            passwordHash,
            role: req.body.role,
            permissions: req.body.permissions,
            isActive: true,
        });
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'STAFF_CREATED',
            entityType: 'User',
            entityId: user._id.toString(),
            metadata: { role: user.role, identifier: user.identifier },
        });
        res.status(201).json({ success: true, user });
    }
    catch (err) {
        next(err);
    }
});
router.put('/staff/:id', (0, auth_1.requirePermission)('staff:write'), async (req, res, next) => {
    try {
        if (req.body.isActive === false) {
            if (req.params.id === req.auth.user._id.toString()) {
                throw new errors_1.AppError('Aap apna khud ka Admin account disable nahi kar sakte.', 400, 'SELF_DISABLE_BLOCKED');
            }
            const targetUser = await User_1.User.findById(req.params.id).select('role').lean();
            if (targetUser?.role === 'ADMIN') {
                const otherActiveAdmins = await User_1.User.countDocuments({
                    role: 'ADMIN',
                    isActive: true,
                    _id: { $ne: req.params.id },
                });
                if (otherActiveAdmins === 0) {
                    throw new errors_1.AppError('Kam se kam ek active Admin account rehna zaroori hai.', 400, 'LAST_ADMIN_BLOCKED');
                }
            }
        }
        const update = {};
        if (req.body.name)
            update.name = req.body.name;
        if (req.body.role)
            update.role = req.body.role;
        if (Array.isArray(req.body.permissions))
            update.permissions = req.body.permissions;
        if (typeof req.body.isActive === 'boolean')
            update.isActive = req.body.isActive;
        if (req.body.newPassword) {
            update.passwordHash = await argon2_1.default.hash(req.body.newPassword, { type: argon2_1.default.argon2id });
            update.passwordChangedAt = new Date();
        }
        const user = await User_1.User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
        if (!user)
            throw new errors_1.AppError('Staff user not found', 404, 'NOT_FOUND');
        if (req.body.isActive === false || req.body.newPassword) {
            await (0, auth_1.revokeAllUserSessions)(user._id.toString());
        }
        res.json({ success: true, user });
    }
    catch (err) {
        next(err);
    }
});
// Settings, Notifications, Audit Logs
router.get('/settings', async (_req, res, next) => {
    try {
        const existing = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
        const settings = existing || (await Settings_1.Settings.create({ key: 'GLOBAL' })).toObject();
        res.json({ success: true, settings });
    }
    catch (err) {
        next(err);
    }
});
router.put('/settings', (0, auth_1.requirePermission)('settings:write'), async (req, res, next) => {
    try {
        const settings = await Settings_1.Settings.findOneAndUpdate({ key: 'GLOBAL' }, { $set: req.body }, { new: true, upsert: true });
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'SETTINGS_UPDATED',
            entityType: 'Settings',
            entityId: settings._id.toString(),
        });
        res.json({ success: true, settings });
    }
    catch (err) {
        next(err);
    }
});
router.get('/notifications', async (_req, res, next) => {
    try {
        const notifications = await Notification_1.Notification.find({ targetRole: 'ADMIN' }).sort({ createdAt: -1 }).limit(40).lean();
        res.json({ success: true, notifications });
    }
    catch (err) {
        next(err);
    }
});
router.post('/notifications/read-all', async (_req, res, next) => {
    try {
        await Notification_1.Notification.updateMany({ targetRole: 'ADMIN', isRead: false }, { $set: { isRead: true } });
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
router.get('/audit-logs', async (_req, res, next) => {
    try {
        const logs = await AuditLog_1.AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
        res.json({ success: true, logs });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=reportsStaffSettings.js.map