"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Category_1 = require("../../models/Category");
const CapColour_1 = require("../../models/CapColour");
const CapType_1 = require("../../models/CapType");
const Accessory_1 = require("../../models/Accessory");
const Product_1 = require("../../models/Product");
const errorAndValidation_1 = require("../../middleware/errorAndValidation");
const auth_1 = require("../../middleware/auth");
const auditService_1 = require("../../services/auditService");
const errors_1 = require("../../utils/errors");
const router = (0, express_1.Router)();
// Categories
router.get('/categories', async (_req, res, next) => {
    try {
        const categories = await Category_1.Category.find().sort({ sortOrder: 1, name: 1 }).lean();
        res.json({ success: true, categories });
    }
    catch (err) {
        next(err);
    }
});
router.post('/categories', (0, auth_1.requirePermission)('catalogue:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({
    name: zod_1.z.string().trim().min(2),
    nameHi: zod_1.z.string().trim().optional().default(''),
    slug: zod_1.z.string().trim().min(2),
    description: zod_1.z.string().optional().default(''),
    sortOrder: zod_1.z.number().int().optional().default(0),
    isActive: zod_1.z.boolean().optional().default(true),
})), async (req, res, next) => {
    try {
        const category = await Category_1.Category.create(req.body);
        res.status(201).json({ success: true, category });
    }
    catch (err) {
        next(err);
    }
});
router.put('/categories/:id', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const category = await Category_1.Category.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!category)
            throw new errors_1.AppError('Category not found', 404, 'NOT_FOUND');
        res.json({ success: true, category });
    }
    catch (err) {
        next(err);
    }
});
// Cap Colours & Cap Types
router.get('/cap-colours', async (_req, res, next) => {
    try {
        const capColours = await CapColour_1.CapColour.find().sort({ sortOrder: 1 }).lean();
        res.json({ success: true, capColours });
    }
    catch (err) {
        next(err);
    }
});
router.post('/cap-colours', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const capColour = await CapColour_1.CapColour.create(req.body);
        res.status(201).json({ success: true, capColour });
    }
    catch (err) {
        next(err);
    }
});
router.put('/cap-colours/:id', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const capColour = await CapColour_1.CapColour.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!capColour)
            throw new errors_1.AppError('Cap colour not found', 404, 'NOT_FOUND');
        res.json({ success: true, capColour });
    }
    catch (err) {
        next(err);
    }
});
router.get('/cap-types', async (_req, res, next) => {
    try {
        const capTypes = await CapType_1.CapType.find().populate('compatibleColourIds').lean();
        res.json({ success: true, capTypes });
    }
    catch (err) {
        next(err);
    }
});
router.post('/cap-types', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const capType = await CapType_1.CapType.create(req.body);
        res.status(201).json({ success: true, capType });
    }
    catch (err) {
        next(err);
    }
});
router.put('/cap-types/:id', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const capType = await CapType_1.CapType.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!capType)
            throw new errors_1.AppError('Cap type not found', 404, 'NOT_FOUND');
        res.json({ success: true, capType });
    }
    catch (err) {
        next(err);
    }
});
// Accessories
router.get('/accessories', async (_req, res, next) => {
    try {
        const accessories = await Accessory_1.Accessory.find().sort({ name: 1 }).lean();
        res.json({ success: true, accessories });
    }
    catch (err) {
        next(err);
    }
});
router.post('/accessories', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const accessory = await Accessory_1.Accessory.create(req.body);
        res.status(201).json({ success: true, accessory });
    }
    catch (err) {
        next(err);
    }
});
router.put('/accessories/:id', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const accessory = await Accessory_1.Accessory.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!accessory)
            throw new errors_1.AppError('Accessory not found', 404, 'NOT_FOUND');
        res.json({ success: true, accessory });
    }
    catch (err) {
        next(err);
    }
});
// Products
router.get('/products', async (req, res, next) => {
    try {
        const { includeArchived, verificationStatus, search } = req.query;
        const filter = {};
        if (includeArchived !== 'true')
            filter.isArchived = false;
        if (verificationStatus && verificationStatus !== 'ALL')
            filter.verificationStatus = verificationStatus;
        if (search && search.trim()) {
            const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const rx = new RegExp(q, 'i');
            filter.$or = [{ name: rx }, { modelCode: rx }, { subcategory: rx }];
        }
        const products = await Product_1.Product.find(filter)
            .populate('categoryId', 'name slug')
            .sort({ sortOrder: 1, name: 1 })
            .lean();
        res.json({ success: true, products });
    }
    catch (err) {
        next(err);
    }
});
router.post('/products', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const product = await Product_1.Product.create(req.body);
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'PRODUCT_CREATED',
            entityType: 'Product',
            entityId: product._id.toString(),
            metadata: { name: product.name, modelCode: product.modelCode },
            ipAddress: req.ip,
        });
        res.status(201).json({ success: true, product });
    }
    catch (err) {
        next(err);
    }
});
router.put('/products/:id', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const product = await Product_1.Product.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
        if (!product)
            throw new errors_1.AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
        await (0, auditService_1.recordAuditLog)({
            actor: req.auth.user,
            action: 'PRODUCT_UPDATED',
            entityType: 'Product',
            entityId: product._id.toString(),
            metadata: { name: product.name },
            ipAddress: req.ip,
        });
        res.json({ success: true, product });
    }
    catch (err) {
        next(err);
    }
});
router.post('/products/:id/duplicate', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const source = await Product_1.Product.findById(req.params.id).lean();
        if (!source)
            throw new errors_1.AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
        const suffix = Date.now().toString().slice(-4);
        const { _id: _unusedId, createdAt: _c, updatedAt: _u, ...rest } = source;
        const copy = await Product_1.Product.create({
            ...rest,
            name: `${source.name} Copy`,
            slug: `${source.slug}-copy-${suffix}`,
            modelCode: `${source.modelCode}-${suffix}`,
            variants: source.variants.map((v) => ({ ...v, sku: `${v.sku}-${suffix}` })),
            isActive: false,
        });
        res.status(201).json({ success: true, product: copy });
    }
    catch (err) {
        next(err);
    }
});
router.post('/products/:id/archive', (0, auth_1.requirePermission)('catalogue:write'), async (req, res, next) => {
    try {
        const archived = req.body?.isArchived !== false;
        const product = await Product_1.Product.findByIdAndUpdate(req.params.id, { $set: { isArchived: archived, isActive: !archived } }, { new: true });
        if (!product)
            throw new errors_1.AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
        res.json({ success: true, product });
    }
    catch (err) {
        next(err);
    }
});
router.post('/products/reorder', (0, auth_1.requirePermission)('catalogue:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({ items: zod_1.z.array(zod_1.z.object({ id: zod_1.z.string(), sortOrder: zod_1.z.number().int() })) })), async (req, res, next) => {
    try {
        await Promise.all(req.body.items.map((item) => Product_1.Product.updateOne({ _id: item.id }, { $set: { sortOrder: item.sortOrder } })));
        res.json({ success: true });
    }
    catch (err) {
        next(err);
    }
});
router.get('/products/export/csv', async (_req, res, next) => {
    try {
        const products = await Product_1.Product.find({ isArchived: false }).populate('categoryId', 'slug').sort({ sortOrder: 1 }).lean();
        const rows = ['modelCode,name,slug,categorySlug,variantKey,sku,capacity,unit,bodyColour,pricePaise,minOrderQty,piecesPerPack,verificationStatus'];
        for (const p of products) {
            const catSlug = p.categoryId?.slug || '';
            for (const v of p.variants) {
                rows.push([
                    p.modelCode,
                    `"${p.name.replace(/"/g, '""')}"`,
                    p.slug,
                    catSlug,
                    v.variantKey,
                    v.sku,
                    v.capacity,
                    v.unit,
                    v.bodyColour,
                    v.pricePaise,
                    v.minOrderQty,
                    v.piecesPerPack,
                    p.verificationStatus,
                ].join(','));
            }
        }
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="amba-plastolite-catalogue.csv"');
        res.send(rows.join('\n'));
    }
    catch (err) {
        next(err);
    }
});
router.post('/products/import/csv', (0, auth_1.requirePermission)('catalogue:write'), (0, errorAndValidation_1.validateBody)(zod_1.z.object({
    csvText: zod_1.z.string().min(10),
    dryRun: zod_1.z.boolean().default(true),
})), async (req, res, next) => {
    try {
        const lines = req.body.csvText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
        if (lines.length < 2)
            throw new errors_1.AppError('CSV must include header and at least one data row', 400, 'EMPTY_CSV');
        const header = lines[0].split(',').map((h) => h.trim());
        const requiredCols = ['slug', 'variantKey', 'pricePaise', 'minOrderQty'];
        for (const col of requiredCols) {
            if (!header.includes(col)) {
                throw new errors_1.AppError(`Missing required CSV column: ${col}`, 400, 'INVALID_CSV_HEADER');
            }
        }
        const preview = [];
        for (let idx = 1; idx < lines.length; idx++) {
            const cols = lines[idx].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
            const record = {};
            header.forEach((h, i) => {
                record[h] = cols[i] || '';
            });
            const product = await Product_1.Product.findOne({ slug: record.slug });
            if (!product) {
                preview.push({ row: idx + 1, slug: record.slug, variantKey: record.variantKey, status: 'SKIPPED', message: 'Product slug not found' });
                continue;
            }
            const variant = product.variants.find((v) => v.variantKey === record.variantKey);
            if (!variant) {
                preview.push({ row: idx + 1, slug: record.slug, variantKey: record.variantKey, status: 'SKIPPED', message: 'Variant not found' });
                continue;
            }
            const nextPrice = Number(record.pricePaise);
            const nextMin = Number(record.minOrderQty);
            if (Number.isNaN(nextPrice) || Number.isNaN(nextMin) || nextPrice < 0 || nextMin < 1) {
                preview.push({ row: idx + 1, slug: record.slug, variantKey: record.variantKey, status: 'ERROR', message: 'Invalid numeric pricePaise/minOrderQty' });
                continue;
            }
            if (!req.body.dryRun) {
                variant.pricePaise = nextPrice;
                variant.minOrderQty = nextMin;
                if (record.piecesPerPack && Number(record.piecesPerPack) > 0) {
                    variant.piecesPerPack = Number(record.piecesPerPack);
                    variant.packMultiples = Number(record.piecesPerPack);
                }
                await product.save();
            }
            preview.push({ row: idx + 1, slug: record.slug, variantKey: record.variantKey, status: req.body.dryRun ? 'VALID' : 'UPDATED', message: `Rate: ${nextPrice} paise, Min: ${nextMin}` });
        }
        res.json({ success: true, dryRun: req.body.dryRun, preview });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
//# sourceMappingURL=catalogueAdmin.js.map