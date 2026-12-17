import mongoose, { Schema, Document } from 'mongoose';
import { IOrderLineSnapshot, orderLineSnapshotSchema } from './DraftOrder';
import { OrderStatus } from './Order';

export interface IOrderRevision extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  revisionNumber: number;
  superseded: boolean;
  statusAtRevision: OrderStatus;
  changedBy: mongoose.Types.ObjectId;
  changedByName: string;
  changedByRole: string;
  changeReason: string;
  diffSummary: string[];
  snapshot: {
    items: IOrderLineSnapshot[];
    totalLines: number;
    totalQuantityPieces: number;
    totalAmountPaise: number;
    customerNote: string;
    internalNotes: string;
    productionInstructions: string;
    priority: string;
  };
  createdAt: Date;
}

const orderRevisionSchema = new Schema<IOrderRevision>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    revisionNumber: { type: Number, required: true },
    superseded: { type: Boolean, default: false, index: true },
    statusAtRevision: { type: String, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByName: { type: String, required: true },
    changedByRole: { type: String, required: true },
    changeReason: { type: String, required: true },
    diffSummary: { type: [String], default: [] },
    snapshot: {
      items: { type: [orderLineSnapshotSchema], required: true },
      totalLines: { type: Number, required: true },
      totalQuantityPieces: { type: Number, required: true },
      totalAmountPaise: { type: Number, default: 0 },
      customerNote: { type: String, default: '' },
      internalNotes: { type: String, default: '' },
      productionInstructions: { type: String, default: '' },
      priority: { type: String, default: 'NORMAL' },
    },
  },
  { timestamps: true }
);

orderRevisionSchema.index({ orderId: 1, revisionNumber: -1 }, { unique: true });

export const OrderRevision = mongoose.model<IOrderRevision>('OrderRevision', orderRevisionSchema);
