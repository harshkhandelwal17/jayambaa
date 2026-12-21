import mongoose, { Schema, Document } from 'mongoose';

export type ProductionStatus = 'RELEASED' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'PARTIAL' | 'COMPLETED' | 'SUPERSEDED';

export interface IProductionJobItem {
  lineId: string;
  productId: mongoose.Types.ObjectId;
  productName: string;
  modelCode: string;
  sku: string;
  productImage?: string;
  capacityLabel: string;
  bodyColour: string;
  capRequired: boolean;
  capTypeName?: string;
  capColourName?: string;
  secondaryCapColourName?: string;
  capSplit?: Array<{ capColourName: string; capColourHex?: string; quantity: number }>;
  includedComponents: string[];
  accessories: Array<{ code: string; label: string; quantity: number }>;
  packingInfo: string;
  targetQuantity: number;
  completedQuantity: number;
}

export interface IProductionJob extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  revisionNumber: number;
  superseded: boolean;
  customerReference: string;
  customerCode: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  status: ProductionStatus;
  productionInstructions: string;
  items: IProductionJobItem[];
  approvedAt: Date;
  approvedByName: string;
  acknowledgedAt?: Date;
  acknowledgedBy?: mongoose.Types.ObjectId;
  acknowledgedByName?: string;
  startedAt?: Date;
  completedAt?: Date;
  staffNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const productionJobSchema = new Schema<IProductionJob>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    revisionNumber: { type: Number, required: true },
    superseded: { type: Boolean, default: false, index: true },
    customerReference: { type: String, required: true },
    customerCode: { type: String, required: true },
    priority: { type: String, enum: ['NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL', index: true },
    status: {
      type: String,
      enum: ['RELEASED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'PARTIAL', 'COMPLETED', 'SUPERSEDED'],
      default: 'RELEASED',
      index: true,
    },
    productionInstructions: { type: String, default: '' },
    items: [
      {
        lineId: { type: String, required: true },
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        productName: { type: String, required: true },
        modelCode: { type: String, required: true },
        sku: { type: String, required: true },
        productImage: { type: String, default: '' },
        capacityLabel: { type: String, required: true },
        bodyColour: { type: String, required: true },
        capRequired: { type: Boolean, default: true },
        capTypeName: { type: String, default: '' },
        capColourName: { type: String, default: '' },
        secondaryCapColourName: { type: String, default: '' },
        capSplit: [
          {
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
            quantity: { type: Number, required: true },
          },
        ],
        packingInfo: { type: String, default: '' },
        targetQuantity: { type: Number, required: true },
        completedQuantity: { type: Number, default: 0 },
      },
    ],
    approvedAt: { type: Date, required: true },
    approvedByName: { type: String, required: true },
    acknowledgedAt: { type: Date },
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    acknowledgedByName: { type: String, default: '' },
    startedAt: { type: Date },
    completedAt: { type: Date },
    staffNotes: { type: String, default: '' },
  },
  { timestamps: true }
);

productionJobSchema.index({ orderId: 1, revisionNumber: -1 });

export const ProductionJob = mongoose.model<IProductionJob>('ProductionJob', productionJobSchema);
