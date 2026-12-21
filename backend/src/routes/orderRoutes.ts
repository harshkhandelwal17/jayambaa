import { Router } from 'express';
import { z } from 'zod';
import { Order } from '../models/Order';
import { OrderRevision } from '../models/OrderRevision';
import { DraftOrder } from '../models/DraftOrder';
import { Product } from '../models/Product';
import { getNextSequence } from '../models/Counter';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/errorAndValidation';
import {
  isProductAllowedForCustomer,
  resolveEffectivePricingPolicy,
  validateAndBuildOrderLine,
} from '../services/configEngineService';
import { createNotification } from '../services/notificationService';
import { recordAuditLog } from '../services/auditService';
import { generateOrderPdfBuffer } from '../services/pdfService';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate, authorize('CUSTOMER'));

function sanitizeOrderForCustomer(order: Record<string, unknown>, forceHidePrice?: boolean) {
  const hide = forceHidePrice || order.pricingModeSnapshot === 'HIDDEN';
  const cloned = { ...order };
  delete cloned.internalNotes;
  if (hide) {
    cloned.totalAmountPaise = 0;
    if (Array.isArray(cloned.items)) {
      cloned.items = cloned.items.map((i: Record<string, unknown>) => ({
        ...i,
        unitPricePaise: 0,
        lineTotalPaise: 0,
      }));
    }
  }
  return cloned;
}

const submitOrderSchema = z.object({
  customerNote: z.string().max(1000).optional().default(''),
  source: z.enum(['CUSTOMER_WEB', 'REPEAT_ORDER']).optional().default('CUSTOMER_WEB'),
});

router.post('/', validateBody(submitOrderSchema), async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const user = req.auth!.user;
    const idempotencyKey = (req.get('Idempotency-Key') || '').trim();

    if (idempotencyKey) {
      const existing = await Order.findOne({ customerId: customer._id, idempotencyKey }).lean();
      if (existing) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          order: sanitizeOrderForCustomer(existing as unknown as Record<string, unknown>),
        });
      }
    }

    const draft = await DraftOrder.findOne({ customerId: customer._id });
    if (!draft || draft.items.length === 0) {
      throw new AppError('Your order basket is empty. Add at least one product first.', 400, 'EMPTY_BASKET');
    }

    // Authoritative parallel re-validation of every item in draft against latest product rules & permissions
    const [validatedItems, pricingPolicy] = await Promise.all([
      Promise.all(
        draft.items.map((item) =>
          validateAndBuildOrderLine(
            {
              lineId: item.lineId,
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
          )
        )
      ),
      resolveEffectivePricingPolicy(customer),
    ]);

    const totalQuantityPieces = validatedItems.reduce((sum, i) => sum + i.quantityPieces, 0);
    const totalAmountPaise = validatedItems.reduce((sum, i) => sum + i.lineTotalPaise, 0);

    const year = new Date().getFullYear();
    const seq = await getNextSequence(`ORDER_${year}`);
    const orderNumber = `APL-${year}-${String(seq).padStart(4, '0')}`;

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
      status: 'RECEIVED',
      items: validatedItems,
      totalLines: validatedItems.length,
      totalQuantityPieces,
      pricingModeSnapshot: pricingPolicy.mode,
      totalAmountPaise,
      customerNote: req.body.customerNote || draft.orderNote || '',
      internalNotes: '',
      productionInstructions: '',
      priority: 'NORMAL',
      source: req.body.source || 'CUSTOMER_WEB',
      ...(idempotencyKey ? { idempotencyKey } : {}),
      currentRevision: 1,
      version: 1,
      createdBy: user._id,
    });

    await OrderRevision.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      revisionNumber: 1,
      superseded: false,
      statusAtRevision: 'RECEIVED',
      changedBy: user._id,
      changedByName: customer.contactName,
      changedByRole: 'CUSTOMER',
      changeReason: 'Initial customer order submission',
      diffSummary: [`Submitted ${validatedItems.length} product line(s), ${totalQuantityPieces} total pieces`],
      snapshot: {
        items: validatedItems,
        totalLines: validatedItems.length,
        totalQuantityPieces,
        totalAmountPaise,
        customerNote: order.customerNote,
        internalNotes: '',
        productionInstructions: '',
        priority: 'NORMAL',
      },
    });

    // Clear draft after successful persistence
    draft.items = [];
    draft.orderNote = '';
    await draft.save();

    await createNotification({
      targetRole: 'ADMIN',
      type: 'ORDER_RECEIVED',
      title: `New Order ${order.orderNumber}`,
      message: `${customer.companyName} (${customer.customerCode}) placed an order for ${totalQuantityPieces} pcs (${validatedItems.length} lines).`,
      orderId: order._id,
      orderNumber: order.orderNumber,
    });

    await recordAuditLog({
      actor: user,
      action: 'ORDER_SUBMITTED',
      entityType: 'Order',
      entityId: order._id.toString(),
      metadata: { orderNumber: order.orderNumber, totalQuantityPieces },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      order: sanitizeOrderForCustomer(order.toObject() as unknown as Record<string, unknown>),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const [orders, pricingPolicy] = await Promise.all([
      Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(100).lean(),
      resolveEffectivePricingPolicy(customer),
    ]);
    res.json({
      success: true,
      orders: orders.map((o) =>
        sanitizeOrderForCustomer(o as unknown as Record<string, unknown>, !pricingPolicy.showPrices)
      ),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/frequent', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const recentOrders = await Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(30).lean();

    const freqMap = new Map<
      string,
      { count: number; lastOrderedAt: Date; sampleItem: Record<string, unknown> }
    >();

    for (const order of recentOrders) {
      for (const item of order.items) {
        const key = `${item.productId.toString()}::${item.variantKey}::${item.capColourName || 'none'}`;
        const prev = freqMap.get(key);
        if (!prev) {
          freqMap.set(key, {
            count: 1,
            lastOrderedAt: order.createdAt,
            sampleItem: item as unknown as Record<string, unknown>,
          });
        } else {
          prev.count += 1;
        }
      }
    }

    const frequentItems = Array.from(freqMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    res.json({ success: true, frequentItems });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const order = await Order.findOne({ _id: req.params.id, customerId: customer._id }).lean();
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    res.json({
      success: true,
      order: sanitizeOrderForCustomer(order as unknown as Record<string, unknown>),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/repeat', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const sourceOrder = await Order.findOne({ _id: req.params.id, customerId: customer._id }).lean();
    if (!sourceOrder) throw new AppError('Source order not found', 404, 'ORDER_NOT_FOUND');

    const [draftDoc, pricingPolicy, results] = await Promise.all([
      DraftOrder.findOne({ customerId: customer._id }),
      resolveEffectivePricingPolicy(customer),
      Promise.all(
        sourceOrder.items.map(async (item) => {
          try {
            const rebuilt = await validateAndBuildOrderLine(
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
            return { ok: true as const, line: rebuilt };
          } catch (err) {
            const prod = await Product.findById(item.productId).lean();
            const alternatives: string[] = [];
            if (prod && !prod.isArchived && prod.isActive) {
              const access = isProductAllowedForCustomer(
                prod as unknown as Parameters<typeof isProductAllowedForCustomer>[0],
                customer
              );
              if (access.allowed) {
                prod.variants.filter((v) => v.isActive).slice(0, 4).forEach((v) => alternatives.push(v.label));
              }
            }
            return {
              ok: false as const,
              warning: {
                productName: item.productName,
                variantLabel: item.capacityLabel,
                issue: (err as Error).message,
                alternatives,
              },
            };
          }
        })
      ),
    ]);

    const draft = draftDoc || new DraftOrder({ customerId: customer._id, items: [], orderNote: '' });
    const validLines = results.filter((r) => r.ok).map((r) => r.line);
    const warnings = results.filter((r) => !r.ok).map((r) => r.warning);

    if (req.body?.replaceBasket !== false) {
      draft.items = validLines;
    } else {
      draft.items.push(...validLines);
    }
    draft.orderNote = sourceOrder.customerNote || '';
    await draft.save();

    const draftObj = draft.toObject();
    const maskedDraft = pricingPolicy.showPrices
      ? draftObj
      : {
          ...draftObj,
          items: draftObj.items.map((i) => ({ ...i, unitPricePaise: 0, lineTotalPaise: 0 })),
        };

    res.json({
      success: true,
      loadedCount: validLines.length,
      warnings,
      draft: maskedDraft,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/pdf', async (req, res, next) => {
  try {
    const customer = req.auth!.customer!;
    const order = await Order.findOne({ _id: req.params.id, customerId: customer._id });
    if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

    const [latestRev, pricingPolicy] = await Promise.all([
      OrderRevision.findOne({
        orderId: order._id,
        revisionNumber: order.currentRevision,
      }),
      resolveEffectivePricingPolicy(customer),
    ]);

    const kind =
      order.status === 'CONFIRMED' ||
      order.status === 'RELEASED_TO_PRODUCTION' ||
      order.status === 'IN_PRODUCTION' ||
      order.status === 'READY' ||
      order.status === 'COMPLETED'
        ? 'CONFIRMED_ORDER'
        : 'CUSTOMER_RECEIPT';

    const pdf = await generateOrderPdfBuffer({
      kind,
      order,
      revision: latestRev,
      forceHidePrice: !pricingPolicy.showPrices,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${order.orderNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

export default router;
