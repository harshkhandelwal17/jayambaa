"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const DraftOrder_1 = require("../models/DraftOrder");
const auth_1 = require("../middleware/auth");
const errorAndValidation_1 = require("../middleware/errorAndValidation");
const configEngineService_1 = require("../services/configEngineService");
const errors_1 = require("../utils/errors");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate, (0, auth_1.authorize)('CUSTOMER'));
const lineInputSchema = zod_1.z.object({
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
    itemNotes: zod_1.z.string().max(400).optional(),
});
function maskDraftPrices(draft, showPrices) {
    if (showPrices)
        return draft;
    return {
        ...draft,
        items: draft.items.map((item) => ({
            ...item,
            unitPricePaise: 0,
            lineTotalPaise: 0,
        })),
    };
}
router.get('/', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const policy = await (0, configEngineService_1.resolveEffectivePricingPolicy)(customer);
        const draft = await DraftOrder_1.DraftOrder.findOne({ customerId: customer._id }).lean();
        res.json({
            success: true,
            pricingPolicy: policy,
            draft: draft ? maskDraftPrices(draft, policy.showPrices) : { customerId: customer._id, items: [], orderNote: '' },
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/items', (0, errorAndValidation_1.validateBody)(lineInputSchema), async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const policy = await (0, configEngineService_1.resolveEffectivePricingPolicy)(customer);
        const builtLine = await (0, configEngineService_1.validateAndBuildOrderLine)(req.body, customer);
        let draft = await DraftOrder_1.DraftOrder.findOne({ customerId: customer._id });
        if (!draft) {
            draft = new DraftOrder_1.DraftOrder({ customerId: customer._id, items: [], orderNote: '' });
        }
        const existingIdx = draft.items.findIndex((i) => i.lineId === builtLine.lineId);
        if (existingIdx >= 0) {
            draft.items[existingIdx] = builtLine;
        }
        else {
            draft.items.push(builtLine);
        }
        await draft.save();
        res.json({
            success: true,
            pricingPolicy: policy,
            addedLine: builtLine,
            draft: maskDraftPrices(draft.toObject(), policy.showPrices),
        });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/note', (0, errorAndValidation_1.validateBody)(zod_1.z.object({ orderNote: zod_1.z.string().max(1000) })), async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const draft = await DraftOrder_1.DraftOrder.findOneAndUpdate({ customerId: customer._id }, { $set: { orderNote: req.body.orderNote } }, { new: true, upsert: true }).lean();
        res.json({ success: true, draft });
    }
    catch (err) {
        next(err);
    }
});
router.delete('/items/:lineId', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const [draft, pricingPolicy] = await Promise.all([
            DraftOrder_1.DraftOrder.findOne({ customerId: customer._id }),
            (0, configEngineService_1.resolveEffectivePricingPolicy)(customer),
        ]);
        if (!draft)
            throw new errors_1.AppError('Draft basket not found', 404, 'DRAFT_NOT_FOUND');
        draft.items = draft.items.filter((i) => i.lineId !== req.params.lineId);
        await draft.save();
        res.json({ success: true, draft: maskDraftPrices(draft, pricingPolicy.showPrices) });
    }
    catch (err) {
        next(err);
    }
});
router.post('/items/:lineId/duplicate', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const [draft, pricingPolicy] = await Promise.all([
            DraftOrder_1.DraftOrder.findOne({ customerId: customer._id }),
            (0, configEngineService_1.resolveEffectivePricingPolicy)(customer),
        ]);
        if (!draft)
            throw new errors_1.AppError('Draft basket not found', 404, 'DRAFT_NOT_FOUND');
        const source = draft.items.find((i) => i.lineId === req.params.lineId);
        if (!source)
            throw new errors_1.AppError('Line item not found', 404, 'ITEM_NOT_FOUND');
        const clone = {
            ...JSON.parse(JSON.stringify(source)),
            lineId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        };
        draft.items.push(clone);
        await draft.save();
        res.json({ success: true, draft: maskDraftPrices(draft, pricingPolicy.showPrices) });
    }
    catch (err) {
        next(err);
    }
});
router.delete('/', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        await DraftOrder_1.DraftOrder.findOneAndUpdate({ customerId: customer._id }, { $set: { items: [], orderNote: '' } }, { upsert: true });
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=draftRoutes.js.map