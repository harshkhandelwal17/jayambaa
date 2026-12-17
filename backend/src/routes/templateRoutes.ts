import { Router } from 'express';
import { z } from 'zod';
import { OrderTemplate } from '../models/OrderTemplate';
import { DraftOrder } from '../models/DraftOrder';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/errorAndValidation';
import { validateAndBuildOrderLine } from '../services/configEngineService';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate, authorize('CUSTOMER'));

router.get('/', async (req, res, next) => {
  try {
    const templates = await OrderTemplate.find({ customerId: req.auth!.customer!._id })
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ success: true, templates });
  } catch (err) {
    next(err);
  }
});

const createTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.enum(['TEMPLATE', 'FAVORITE_ITEM']).default('TEMPLATE'),
  note: z.string().max(400).optional(),
  fromDraft: z.boolean().optional().default(true),
  items: z.array(z.any()).optional(),
});

router.post('/', validateBody(createTemplateSchema), async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    let items = req.body.items || [];

    if (req.body.fromDraft) {
      const draft = await DraftOrder.findOne({ customerId: customer._id }).lean();
      if (!draft || draft.items.length === 0) {
        throw new AppError('Your basket is empty, nothing to save as template', 400, 'EMPTY_BASKET');
      }
      items = draft.items;
    }

    if (!items.length) {
      throw new AppError('At least one product item is required', 400, 'EMPTY_ITEMS');
    }

    const template = await OrderTemplate.create({
      customerId: customer._id,
      name: req.body.name,
      kind: req.body.kind,
      items,
      note: req.body.note || '',
    });

    res.status(201).json({ success: true, template });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/load-to-draft', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const tpl = await OrderTemplate.findOne({ _id: req.params.id, customerId: customer._id }).lean();
    if (!tpl) throw new AppError('Template not found', 404, 'TEMPLATE_NOT_FOUND');

    let draft = await DraftOrder.findOne({ customerId: customer._id });
    if (!draft) draft = new DraftOrder({ customerId: customer._id, items: [], orderNote: '' });

    const warnings: string[] = [];
    for (const item of tpl.items) {
      try {
        const line = await validateAndBuildOrderLine(
          {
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
          },
          customer
        );
        draft.items.push(line);
      } catch (err) {
        warnings.push(`${item.productName} (${item.capacityLabel}): ${(err as Error).message}`);
      }
    }
    if (tpl.note) draft.orderNote = tpl.note;
    await draft.save();

    res.json({ success: true, warnings, draft });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await OrderTemplate.deleteOne({ _id: req.params.id, customerId: req.auth!.customer!._id });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
