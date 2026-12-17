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
Object.defineProperty(exports, "__esModule", { value: true });
exports.Product = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const variantSchema = new mongoose_1.Schema({
    variantKey: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: ['ml', 'litre', 'gm', 'kg'], required: true },
    label: { type: String, required: true },
    variation: { type: String, default: '' },
    bodyColour: { type: String, required: true, default: 'White' },
    weightGm: { type: String, default: '' },
    pricePaise: { type: Number, required: true, min: 0 },
    minOrderQty: { type: Number, required: true, min: 1 },
    piecesPerPack: { type: Number, required: true, min: 1 },
    packMultiples: { type: Number, required: true, min: 1 },
    altPackSizes: { type: [Number], default: [] },
    allowCustomQty: { type: Boolean, default: false },
    packingAmbiguous: { type: Boolean, default: false },
    imageUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
}, { _id: false });
const accessoryRuleSchema = new mongoose_1.Schema({
    accessoryId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Accessory' },
    code: { type: String, required: true, uppercase: true },
    label: { type: String, required: true },
    state: {
        type: String,
        enum: [
            'MANDATORY',
            'INCLUDED_BY_DEFAULT',
            'OPTIONAL',
            'OPTIONAL_EXTRA',
            'NOT_COMPATIBLE',
            'REQUIRES_ADMIN_CONFIRMATION',
        ],
        required: true,
    },
    pricePaise: { type: Number, default: 0, min: 0 },
    priceByCapacityPaise: { type: mongoose_1.Schema.Types.Mixed, default: {} },
    allowIndependentQty: { type: Boolean, default: false },
    requiresCap: { type: Boolean, default: false },
}, { _id: false });
const productSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    modelCode: { type: String, required: true, trim: true, uppercase: true, index: true },
    familyGroup: { type: String, trim: true, default: '', index: true },
    categoryId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategory: { type: String, trim: true, default: '' },
    description: { type: String, default: '' },
    images: {
        main: { type: String, default: '' },
        mainPublicId: { type: String, default: '' },
        byBodyColour: { type: mongoose_1.Schema.Types.Mixed, default: {} },
        byCapacity: { type: mongoose_1.Schema.Types.Mixed, default: {} },
        angles: { type: [String], default: [] },
        render3dUrl: { type: String, default: '' },
    },
    bodyColours: { type: [String], default: ['White'] },
    variants: { type: [variantSchema], default: [] },
    compatibleCapTypeIds: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'CapType' }],
    compatibleCapColourIds: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'CapColour' }],
    includedComponents: { type: [String], default: [] },
    excludedComponents: { type: [String], default: [] },
    accessoryRules: { type: [accessoryRuleSchema], default: [] },
    allowWithoutCap: { type: Boolean, default: false },
    capMandatory: { type: Boolean, default: true },
    restrictions: {
        madeToOrder: { type: Boolean, default: false },
        madeToOrderNote: { type: String, default: '' },
        outOfMpOnly: { type: Boolean, default: false },
        restrictedStates: { type: [String], default: [] },
        restrictedNote: { type: String, default: '' },
        dualNeck: { type: Boolean, default: false },
    },
    sourcePage: { type: Number },
    verificationStatus: { type: String, enum: ['verified', 'needs_review'], default: 'verified', index: true },
    reviewNotes: { type: [String], default: [] },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
    isArchived: { type: Boolean, default: false, index: true },
}, { timestamps: true });
productSchema.index({ name: 'text', modelCode: 'text', subcategory: 'text' });
productSchema.index({ 'variants.sku': 1 });
exports.Product = mongoose_1.default.model('Product', productSchema);
//# sourceMappingURL=Product.js.map