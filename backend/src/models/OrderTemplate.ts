import mongoose, { Schema, Document } from 'mongoose';
import { IOrderLineSnapshot, orderLineSnapshotSchema } from './DraftOrder';

export interface IOrderTemplate extends Document {
  customerId: mongoose.Types.ObjectId;
  name: string;
  kind: 'TEMPLATE' | 'FAVORITE_ITEM';
  items: IOrderLineSnapshot[];
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderTemplateSchema = new Schema<IOrderTemplate>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['TEMPLATE', 'FAVORITE_ITEM'], default: 'TEMPLATE' },
    items: { type: [orderLineSnapshotSchema], required: true },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

export const OrderTemplate = mongoose.model<IOrderTemplate>('OrderTemplate', orderTemplateSchema);
