import mongoose, { Schema, Document } from 'mongoose';

export type CapacityUnit = 'ml' | 'litre' | 'gm' | 'kg';
export type AccessoryRuleState =
  | 'MANDATORY'
  | 'INCLUDED_BY_DEFAULT'
  | 'OPTIONAL'
  | 'OPTIONAL_EXTRA'
  | 'NOT_COMPATIBLE'
  | 'REQUIRES_ADMIN_CONFIRMATION';

export interface IProductVariant {
  variantKey: string; // e.g., "1000-ml-White" or "1000-gm-White-WithDom"
  sku: string;
  capacity: number;
  unit: CapacityUnit;
  label: string;
  variation?: string;
  bodyColour: string;
  weightGm?: string;
  pricePaise: number;
  minOrderQty: number;
  piecesPerPack: number;
  packMultiples: number;
  altPackSizes: number[];
  allowCustomQty: boolean;
  packingAmbiguous: boolean;
  imageUrl?: string;
  isActive: boolean;
}

export interface IProductAccessoryRule {
  accessoryId?: mongoose.Types.ObjectId;
  code: string;
  label: string;
  state: AccessoryRuleState;
  pricePaise: number;
  priceByCapacityPaise?: Record<string, number>;
  allowIndependentQty: boolean;
  requiresCap: boolean;
}

export interface IProductImageSet {
  main?: string;
  mainPublicId?: string;
  byBodyColour?: Record<string, string>;
  byCapacity?: Record<string, string>;
  angles?: string[];
  render3dUrl?: string;
}

export interface IProduct extends Document {
  name: string;
  nameHi?: string;
  slug: string;
  modelCode: string;
  familyGroup: string;
  categoryId: mongoose.Types.ObjectId;
  subcategory: string;
  description?: string;
  images: IProductImageSet;
  bodyColours: string[];
  variants: IProductVariant[];
  compatibleCapTypeIds: mongoose.Types.ObjectId[];
  compatibleCapColourIds: mongoose.Types.ObjectId[];
  includedComponents: string[];
  excludedComponents: string[];
  accessoryRules: IProductAccessoryRule[];
  allowWithoutCap: boolean;
  capMandatory: boolean;
  restrictions: {
    madeToOrder: boolean;
    madeToOrderNote?: string;
    outOfMpOnly: boolean;
    restrictedStates: string[];
    restrictedNote?: string;
    dualNeck: boolean;
  };
  sourcePage?: number;
  verificationStatus: 'verified' | 'needs_review';
  reviewNotes: string[];
  sortOrder: number;
  isActive: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<IProductVariant>(
  {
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
  },
  { _id: false }
);

const accessoryRuleSchema = new Schema<IProductAccessoryRule>(
  {
    accessoryId: { type: Schema.Types.ObjectId, ref: 'Accessory' },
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
    priceByCapacityPaise: { type: Schema.Types.Mixed, default: {} },
    allowIndependentQty: { type: Boolean, default: false },
    requiresCap: { type: Boolean, default: false },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    modelCode: { type: String, required: true, trim: true, uppercase: true, index: true },
    familyGroup: { type: String, trim: true, default: '', index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategory: { type: String, trim: true, default: '' },
    description: { type: String, default: '' },
    images: {
      main: { type: String, default: '' },
      mainPublicId: { type: String, default: '' },
      byBodyColour: { type: Schema.Types.Mixed, default: {} },
      byCapacity: { type: Schema.Types.Mixed, default: {} },
      angles: { type: [String], default: [] },
      render3dUrl: { type: String, default: '' },
    },
    bodyColours: { type: [String], default: ['White'] },
    variants: { type: [variantSchema], default: [] },
    compatibleCapTypeIds: [{ type: Schema.Types.ObjectId, ref: 'CapType' }],
    compatibleCapColourIds: [{ type: Schema.Types.ObjectId, ref: 'CapColour' }],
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
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', modelCode: 'text', subcategory: 'text' });
productSchema.index({ 'variants.sku': 1 });

export const Product = mongoose.model<IProduct>('Product', productSchema);
