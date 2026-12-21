import mongoose, { Schema, Document } from 'mongoose';

export interface ISelectedAccessoryItem {
  code: string;
  label: string;
  state: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface ICapSplitItem {
  capColourId?: mongoose.Types.ObjectId;
  capColourName: string;
  capColourHex?: string;
  quantity: number;
}

export interface IOrderLineSnapshot {
  lineId: string;
  productId: mongoose.Types.ObjectId;
  productName: string;
  productSlug: string;
  modelCode: string;
  productImage?: string;
  variantKey: string;
  sku: string;
  capacity: number;
  unit: 'ml' | 'litre' | 'gm' | 'kg';
  capacityLabel: string;
  variation?: string;
  bodyColour: string;
  capRequired: boolean;
  capTypeId?: mongoose.Types.ObjectId;
  capTypeName?: string;
  capColourId?: mongoose.Types.ObjectId;
  capColourName?: string;
  capColourHex?: string;
  capColourImage?: string;
  secondaryCapColourId?: mongoose.Types.ObjectId;
  secondaryCapColourName?: string;
  secondaryCapColourHex?: string;
  capSplit?: ICapSplitItem[];
  includedComponents: string[];
  accessories: ISelectedAccessoryItem[];
  quantityMode: 'PIECES' | 'PACKS';
  packCount: number;
  piecesPerPack: number;
  quantityPieces: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  itemNotes?: string;
}

export const orderLineSnapshotSchema = new Schema<IOrderLineSnapshot>(
  {
    lineId: { type: String, required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    productSlug: { type: String, required: true },
    modelCode: { type: String, required: true },
    productImage: { type: String, default: '' },
    variantKey: { type: String, required: true },
    sku: { type: String, required: true },
    capacity: { type: Number, required: true },
    unit: { type: String, enum: ['ml', 'litre', 'gm', 'kg'], required: true },
    capacityLabel: { type: String, required: true },
    variation: { type: String, default: '' },
    bodyColour: { type: String, required: true },
    capRequired: { type: Boolean, default: true },
    capTypeId: { type: Schema.Types.ObjectId, ref: 'CapType' },
    capTypeName: { type: String, default: '' },
    capColourId: { type: Schema.Types.ObjectId, ref: 'CapColour' },
    capColourName: { type: String, default: '' },
    capColourHex: { type: String, default: '' },
    capColourImage: { type: String, default: '' },
    secondaryCapColourId: { type: Schema.Types.ObjectId, ref: 'CapColour' },
    secondaryCapColourName: { type: String, default: '' },
    secondaryCapColourHex: { type: String, default: '' },
    capSplit: [
      {
        capColourId: { type: Schema.Types.ObjectId, ref: 'CapColour' },
        capColourName: { type: String, required: true },
        capColourHex: { type: String, default: '' },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    includedComponents: { type: [String], default: [] },
    accessories: [
      {
        code: { type: String, required: true },
        label: { type: String, required: true },
        state: { type: String, required: true },
        quantity: { type: Number, required: true },
        unitPricePaise: { type: Number, default: 0 },
        lineTotalPaise: { type: Number, default: 0 },
      },
    ],
    quantityMode: { type: String, enum: ['PIECES', 'PACKS'], default: 'PIECES' },
    packCount: { type: Number, required: true, min: 1 },
    piecesPerPack: { type: Number, required: true, min: 1 },
    quantityPieces: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, default: 0 },
    itemNotes: { type: String, default: '' },
  },
  { _id: false }
);

export interface IDraftOrder extends Document {
  customerId: mongoose.Types.ObjectId;
  items: IOrderLineSnapshot[];
  orderNote: string;
  updatedAt: Date;
}

const draftOrderSchema = new Schema<IDraftOrder>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, unique: true, index: true },
    items: { type: [orderLineSnapshotSchema], default: [] },
    orderNote: { type: String, default: '' },
  },
  { timestamps: true }
);

export const DraftOrder = mongoose.model<IDraftOrder>('DraftOrder', draftOrderSchema);
