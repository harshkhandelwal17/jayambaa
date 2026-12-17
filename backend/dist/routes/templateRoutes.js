"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const OrderTemplate_1 = require("../models/OrderTemplate");
const DraftOrder_1 = require("../models/DraftOrder");
const auth_1 = require("../middleware/auth");
const errorAndValidation_1 = require("../middleware/errorAndValidation");
const configEngineService_1 = require("../services/configEngineService");
const errors_1 = require("../utils/errors");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate, (0, auth_1.authorize)('CUSTOMER'));
router.get('/', async (req, res, next) => {
    try {
        const templates = await OrderTemplate_1.OrderTemplate.find({ customerId: req.auth.customer._id })
            .sort({ updatedAt: -1 })
            .lean();
        res.json({ success: true, templates });
    }
    catch (err) {
        next(err);
    }
});
const createTemplateSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(80),
    kind: zod_1.z.enum(['TEMPLATE', 'FAVORITE_ITEM']).default('TEMPLATE'),
    note: zod_1.z.string().max(400).optional(),
    fromDraft: zod_1.z.boolean().optional().default(true),
    items: zod_1.z.array(zod_1.z.any()).optional(),
});
router.post('/', (0, errorAndValidation_1.validateBody)(createTemplateSchema), async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        let items = req.body.items || [];
        if (req.body.fromDraft) {
            const draft = await DraftOrder_1.DraftOrder.findOne({ customerId: customer._id }).lean();
            if (!draft || draft.items.length === 0) {
                throw new errors_1.AppError('Your basket is empty, nothing to save as template', 400, 'EMPTY_BASKET');
            }
            items = draft.items;
        }
        if (!items.length) {
            throw new errors_1.AppError('At least one product item is required', 400, 'EMPTY_ITEMS');
        }
        const template = await OrderTemplate_1.OrderTemplate.create({
            customerId: customer._id,
            name: req.body.name,
            kind: req.body.kind,
            items,
            note: req.body.note || '',
        });
        res.status(201).json({ success: true, template });
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/load-to-draft', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const tpl = await OrderTemplate_1.OrderTemplate.findOne({ _id: req.params.id, customerId: customer._id }).lean();
        if (!tpl)
            throw new errors_1.AppError('Template not found', 404, 'TEMPLATE_NOT_FOUND');
        let draft = await DraftOrder_1.DraftOrder.findOne({ customerId: customer._id });
        if (!draft)
            draft = new DraftOrder_1.DraftOrder({ customerId: customer._id, items: [], orderNote: '' });
        const warnings = [];
        for (const item of tpl.items) {
            try {
                const line = await (0, configEngineService_1.validateAndBuildOrderLine)({
                    productId: item.productId.toString(),
                    variantKey: item.variantKey,
                    capRequired: item.capRequired,
                    capTypeId: item.capTypeId?.toString(),
                    capColourId: item.capColourId?.toString(),
                    secondaryCapColourId: item.secondaryCapColourId?.toString(),
                    selectedAccessories: item.accessories.map((a) => ({ code: a.code, quantity: a.quantity })),
                    quantityMode: item.quantityMode,
                    quantityValue: item.quantityMode === 'PACKS' ? item.packCount : item.quantityPieces,
                    itemNotes: item.itemNotes,
                }, customer);
                draft.items.push(line);
            }
            catch (err) {
                warnings.push(`${item.productName} (${item.capacityLabel}): ${err.message}`);
            }
        }
        if (tpl.note)
            draft.orderNote = tpl.note;
        await draft.save();
        res.json({ success: true, warnings, draft });
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:id', async (req, res, next) => {
    try {
        await OrderTemplate_1.OrderTemplate.deleteOne({ _id: req.params.id, customerId: req.auth.customer._id });
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=templateRoutes.js.map