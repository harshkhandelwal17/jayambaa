import { Router } from 'express';
import { z } from 'zod';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { CapColour } from '../models/CapColour';
import { CapType } from '../models/CapType';
import { Accessory } from '../models/Accessory';
import { CustomerPricing } from '../models/CustomerPricing';
import { Settings } from '../models/Settings';
import { MediaAsset } from '../models/MediaAsset';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/errorAndValidation';
import {
  isProductAllowedForCustomer,
  resolveEffectivePricingPolicy,
  validateAndBuildOrderLine,
} from '../services/configEngineService';
import { AppError } from '../utils/errors';

const router = Router();

router.get('/public-config', async (_req, res, next) => {
  try {
    const settings = await Settings.findOne({ key: 'GLOBAL' }).lean();
    res.json({
      success: true,
      config: {
        companyName: settings?.companyName || 'Amba Plastolite',
        tagline: settings?.tagline || 'Wide Array of High Quality HDPE Bottles',
        phone: settings?.phone || '+91 98260 68066',
        whatsapp: settings?.whatsapp || '+91 98260 68066',
        logoUrl: settings?.logoUrl || '',
        branding: settings?.branding || {
          primary: '#287A38',
          primaryDark: '#185A2A',
          accent: '#F58220',
          background: '#F7F8FA',
          surface: '#FFFFFF',
          text: '#17212B',
          border: '#E4E7EC',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/media/:id', async (req, res, next) => {
  try {
    const asset = await MediaAsset.findById(req.params.id).select('+data mimeType').lean();
    if (!asset || !asset.data) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.isBuffer(asset.data)
      ? asset.data
      : Buffer.from((asset.data as { buffer?: Buffer })?.buffer || (asset.data as unknown as Uint8Array));
    res.setHeader('Content-Type', asset.mimeType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.use(authenticate);

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
    res.json({ success: true, categories });
  } catch (err) {
    next(err);
  }
});

router.get('/cap-colours', async (_req, res, next) => {
  try {
    const capColours = await CapColour.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
    res.json({ success: true, capColours });
  } catch (err) {
    next(err);
  }
});

router.get('/cap-types', async (_req, res, next) => {
  try {
    const capTypes = await CapType.find({ isActive: true }).populate('compatibleColourIds').lean();
    res.json({ success: true, capTypes });
  } catch (err) {
    next(err);
  }
});

router.get('/accessories', async (_req, res, next) => {
  try {
    const accessories = await Accessory.find({ isActive: true }).sort({ name: 1 }).lean();
    res.json({ success: true, accessories });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const { category, search, sort } = req.query as { category?: string; search?: string; sort?: string };
    const customer = req.auth!.customer;

    const filter: Record<string, unknown> = { isActive: true, isArchived: false };
    if (category && category !== 'all') {
      const catDoc = await Category.findOne({ slug: category, isActive: true }).select('_id').lean();
      if (catDoc) {
        filter.categoryId = catDoc._id;
      } else {
        return res.json({
          success: true,
          pricingPolicy: await resolveEffectivePricingPolicy(customer),
          products: [],
        });
      }
    }

    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { nameHi: regex },
        { modelCode: regex },
        { 'variants.capacityLabel': regex },
      ];
    }

    let sortObj: Record<string, 1 | -1> = { sortOrder: 1, name: 1 };
    if (sort === 'name_asc') sortObj = { name: 1 };
    else if (sort === 'name_desc') sortObj = { name: -1 };

    const [pricingPolicy, rawProducts] = await Promise.all([
      resolveEffectivePricingPolicy(customer),
      Product.find(filter)
        .select('-reviewNotes -excludedComponents -description')
        .populate('categoryId', 'name nameHi slug')
        .populate('compatibleCapTypeIds', 'code name nameHi')
        .populate('compatibleCapColourIds', 'code name nameHi hex imageUrl')
        .sort(sortObj)
        .lean(),
    ]);

    const products = rawProducts
      .filter((p) => {
        if (req.auth!.user.role !== 'CUSTOMER') return true;
        return isProductAllowedForCustomer(p as unknown as Parameters<typeof isProductAllowedForCustomer>[0], customer).allowed;
      })
      .map((p) => ({
        ...p,
        variants: p.variants
          .filter((v) => v.isActive)
          .map((v) => ({
            ...v,
            pricePaise: pricingPolicy.showPrices ? v.pricePaise : undefined,
          })),
      }));

    res.json({
      success: true,
      pricingPolicy,
      products,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const customer = req.auth!.customer;
    const pricingPolicy = await resolveEffectivePricingPolicy(customer);

    const product = await Product.findOne({ slug: req.params.slug, isArchived: false })
      .populate('categoryId', 'name nameHi slug')
      .populate('compatibleCapTypeIds')
      .populate('compatibleCapColourIds')
      .populate('accessoryRules.accessoryId')
      .lean();

    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    if (req.auth!.user.role === 'CUSTOMER') {
      const access = isProductAllowedForCustomer(
        product as unknown as Parameters<typeof isProductAllowedForCustomer>[0],
        customer
      );
      if (!access.allowed) {
        throw new AppError(access.reason || 'Product restricted', 403, 'PRODUCT_RESTRICTED');
      }
    }

    const customPricingMap = new Map<string, number>();
    if (customer && pricingPolicy.mode === 'CUSTOMER_SPECIFIC') {
      const rows = await CustomerPricing.find({ customerId: customer._id, productId: product._id }).lean();
      rows.forEach((r) => customPricingMap.set(r.variantKey, r.pricePaise));
    }

    const allCapColours =
      product.compatibleCapColourIds && product.compatibleCapColourIds.length > 0
        ? product.compatibleCapColourIds
        : await CapColour.find({ isActive: true }).sort({ sortOrder: 1 }).lean();

    res.json({
      success: true,
      pricingPolicy,
      product: {
        ...product,
        compatibleCapColourIds: allCapColours,
        variants: product.variants
          .filter((v) => v.isActive)
          .map((v) => ({
            ...v,
            pricePaise: pricingPolicy.showPrices
              ? customPricingMap.get(v.variantKey) ?? v.pricePaise
              : undefined,
          })),
        accessoryRules: product.accessoryRules.map((r) => ({
          ...r,
          pricePaise: pricingPolicy.showPrices ? r.pricePaise : undefined,
          priceByCapacityPaise: pricingPolicy.showPrices ? r.priceByCapacityPaise : undefined,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const validateConfigSchema = z.object({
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
  quantityValue: z.number(),
  itemNotes: z.string().max(400).optional(),
});

router.post('/validate-config', validateBody(validateConfigSchema), async (req, res, next) => {
  try {
    const customer = req.auth!.customer;
    const pricingPolicy = await resolveEffectivePricingPolicy(customer);
    const line = await validateAndBuildOrderLine(req.body, customer);

    res.json({
      success: true,
      pricingPolicy,
      line: pricingPolicy.showPrices
        ? line
        : {
            ...line,
            unitPricePaise: 0,
            lineTotalPaise: 0,
            accessories: line.accessories.map((a) => ({ ...a, unitPricePaise: 0, lineTotalPaise: 0 })),
          },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
