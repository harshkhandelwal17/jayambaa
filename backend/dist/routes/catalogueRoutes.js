"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Category_1 = require("../models/Category");
const Product_1 = require("../models/Product");
const CapColour_1 = require("../models/CapColour");
const CapType_1 = require("../models/CapType");
const Accessory_1 = require("../models/Accessory");
const CustomerPricing_1 = require("../models/CustomerPricing");
const Settings_1 = require("../models/Settings");
const MediaAsset_1 = require("../models/MediaAsset");
const auth_1 = require("../middleware/auth");
const errorAndValidation_1 = require("../middleware/errorAndValidation");
const configEngineService_1 = require("../services/configEngineService");
const errors_1 = require("../utils/errors");
const router = (0, express_1.Router)();
router.get('/public-config', async (_req, res, next) => {
    try {
        const settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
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
    }
    catch (err) {
        next(err);
    }
});
router.get('/media/:id', async (req, res, next) => {
    try {
        const asset = await MediaAsset_1.MediaAsset.findById(req.params.id).select('+data mimeType').lean();
        if (!asset || !asset.data) {
            res.status(404).end();
            return;
        }
        const buf = Buffer.isBuffer(asset.data)
            ? asset.data
            : Buffer.from(asset.data?.buffer || asset.data);
        res.setHeader('Content-Type', asset.mimeType || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.send(buf);
    }
    catch (err) {
        next(err);
    }
});
router.use(auth_1.authenticate);
router.get('/categories', async (_req, res, next) => {
    try {
        const categories = await Category_1.Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
        res.json({ success: true, categories });
    }
    catch (err) {
        next(err);
    }
});
router.get('/cap-colours', async (_req, res, next) => {
    try {
        const capColours = await CapColour_1.CapColour.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
        res.json({ success: true, capColours });
    }
    catch (err) {
        next(err);
    }
});
router.get('/cap-types', async (_req, res, next) => {
    try {
        const capTypes = await CapType_1.CapType.find({ isActive: true }).populate('compatibleColourIds').lean();
        res.json({ success: true, capTypes });
    }
    catch (err) {
        next(err);
    }
});
router.get('/accessories', async (_req, res, next) => {
    try {
        const accessories = await Accessory_1.Accessory.find({ isActive: true }).sort({ name: 1 }).lean();
        res.json({ success: true, accessories });
    }
    catch (err) {
        next(err);
    }
});
router.get('/products', async (req, res, next) => {
    try {
        const { category, search, sort } = req.query;
        const customer = req.auth.customer;
        const filter = { isActive: true, isArchived: false };
        if (category && category !== 'all') {
            const catDoc = await Category_1.Category.findOne({ slug: category, isActive: true }).select('_id').lean();
            if (catDoc) {
                filter.categoryId = catDoc._id;
            }
            else {
                return res.json({
                    success: true,
                    pricingPolicy: await (0, configEngineService_1.resolveEffectivePricingPolicy)(customer),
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
        let sortObj = { sortOrder: 1, name: 1 };
        if (sort === 'name_asc')
            sortObj = { name: 1 };
        else if (sort === 'name_desc')
            sortObj = { name: -1 };
        const [pricingPolicy, rawProducts] = await Promise.all([
            (0, configEngineService_1.resolveEffectivePricingPolicy)(customer),
            Product_1.Product.find(filter)
                .select('-reviewNotes -excludedComponents -description')
                .populate('categoryId', 'name nameHi slug')
                .populate('compatibleCapTypeIds', 'code name nameHi')
                .populate('compatibleCapColourIds', 'code name nameHi hex imageUrl')
                .sort(sortObj)
                .lean(),
        ]);
        const products = rawProducts
            .filter((p) => {
            if (req.auth.user.role !== 'CUSTOMER')
                return true;
            return (0, configEngineService_1.isProductAllowedForCustomer)(p, customer).allowed;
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
    }
    catch (err) {
        next(err);
    }
});
router.get('/products/:slug', async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const pricingPolicy = await (0, configEngineService_1.resolveEffectivePricingPolicy)(customer);
        const product = await Product_1.Product.findOne({ slug: req.params.slug, isArchived: false })
            .populate('categoryId', 'name nameHi slug')
            .populate('compatibleCapTypeIds')
            .populate('compatibleCapColourIds')
            .populate('accessoryRules.accessoryId')
            .lean();
        if (!product) {
            throw new errors_1.AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
        }
        if (req.auth.user.role === 'CUSTOMER') {
            const access = (0, configEngineService_1.isProductAllowedForCustomer)(product, customer);
            if (!access.allowed) {
                throw new errors_1.AppError(access.reason || 'Product restricted', 403, 'PRODUCT_RESTRICTED');
            }
        }
        const customPricingMap = new Map();
        if (customer && pricingPolicy.mode === 'CUSTOMER_SPECIFIC') {
            const rows = await CustomerPricing_1.CustomerPricing.find({ customerId: customer._id, productId: product._id }).lean();
            rows.forEach((r) => customPricingMap.set(r.variantKey, r.pricePaise));
        }
        const allCapColours = product.compatibleCapColourIds && product.compatibleCapColourIds.length > 0
            ? product.compatibleCapColourIds
            : await CapColour_1.CapColour.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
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
    }
    catch (err) {
        next(err);
    }
});
const validateConfigSchema = zod_1.z.object({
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
    quantityValue: zod_1.z.number(),
    itemNotes: zod_1.z.string().max(400).optional(),
});
router.post('/validate-config', (0, errorAndValidation_1.validateBody)(validateConfigSchema), async (req, res, next) => {
    try {
        const customer = req.auth.customer;
        const pricingPolicy = await (0, configEngineService_1.resolveEffectivePricingPolicy)(customer);
        const line = await (0, configEngineService_1.validateAndBuildOrderLine)(req.body, customer);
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
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=catalogueRoutes.js.map