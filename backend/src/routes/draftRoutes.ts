import { Router } from 'express';
import { z } from 'zod';
import { DraftOrder } from '../models/DraftOrder';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/errorAndValidation';
import { resolveEffectivePricingPolicy, validateAndBuildOrderLine } from '../services/configEngineService';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate, authorize('CUSTOMER'));

const lineInputSchema = z.object({
  lineId: z.string().optional(),
  productId: z.string(),
  variantKey: z.string(),
  capRequired: z.boolean().optional().default(true),
  capTypeId: z.string().optional(),
  capColourId: z.string().optional(),
  secondaryCapColourId: z.string().optional(),
  capSplit: z.array(z.object({ capColourId: z.string(), quantity: z.number().int().positive() })).optional(),
  selectedAccessories: z.array(z.object({ code: z.string(), quantity: z.number().int().positive().optional() })).optional(),
  quantityMode: z.enum(['PIECES', 'PACKS']).default('PIECES'),
  quantityValue: z.number().positive(),
  itemNotes: z.string().max(400).optional(),
});

function maskDraftPrices<T extends { items: Array<object> }>(draft: T, showPrices: boolean) {
  if (showPrices) return draft;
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
    const customer = req.auth!.customer!;
    const policy = await resolveEffectivePricingPolicy(customer);
    const draft = await DraftOrder.findOne({ customerId: customer._id }).lean();
    res.json({
      success: true,
      pricingPolicy: policy,
      draft: draft ? maskDraftPrices(draft, policy.showPrices) : { customerId: customer._id, items: [], orderNote: '' },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/items', validateBody(lineInputSchema), async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const policy = await resolveEffectivePricingPolicy(customer);
    const builtLine = await validateAndBuildOrderLine(req.body, customer);

    let draft = await DraftOrder.findOne({ customerId: customer._id });
    if (!draft) {
      draft = new DraftOrder({ customerId: customer._id, items: [], orderNote: '' });
    }

    const existingIdx = draft.items.findIndex((i) => i.lineId === builtLine.lineId);
    if (existingIdx >= 0) {
      draft.items[existingIdx] = builtLine;
    } else {
      draft.items.push(builtLine);
    }

    await draft.save();
    res.json({
      success: true,
      pricingPolicy: policy,
      addedLine: builtLine,
      draft: maskDraftPrices(draft.toObject(), policy.showPrices),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/note', validateBody(z.object({ orderNote: z.string().max(1000) })), async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const draft = await DraftOrder.findOneAndUpdate(
      { customerId: customer._id },
      { $set: { orderNote: req.body.orderNote } },
      { new: true, upsert: true }
    ).lean();
    res.json({ success: true, draft });
  } catch (err) {
    next(err);
  }
});

router.delete('/items/:lineId', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const [draft, pricingPolicy] = await Promise.all([
      DraftOrder.findOne({ customerId: customer._id }),
      resolveEffectivePricingPolicy(customer),
    ]);
    if (!draft) throw new AppError('Draft basket not found', 404, 'DRAFT_NOT_FOUND');

    draft.items = draft.items.filter((i) => i.lineId !== req.params.lineId);
    await draft.save();
    res.json({ success: true, draft: maskDraftPrices(draft, pricingPolicy.showPrices) });
  } catch (err) {
    next(err);
  }
});

router.post('/items/:lineId/duplicate', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const [draft, pricingPolicy] = await Promise.all([
      DraftOrder.findOne({ customerId: customer._id }),
      resolveEffectivePricingPolicy(customer),
    ]);
    if (!draft) throw new AppError('Draft basket not found', 404, 'DRAFT_NOT_FOUND');

    const source = draft.items.find((i) => i.lineId === req.params.lineId);
    if (!source) throw new AppError('Line item not found', 404, 'ITEM_NOT_FOUND');

    const clone = {
      ...JSON.parse(JSON.stringify(source)),
      lineId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    draft.items.push(clone);
    await draft.save();
    res.json({ success: true, draft: maskDraftPrices(draft, pricingPolicy.showPrices) });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    await DraftOrder.findOneAndUpdate(
      { customerId: customer._id },
      { $set: { items: [], orderNote: '' } },
      { upsert: true }
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
