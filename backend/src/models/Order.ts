import mongoose, { Schema, Document } from 'mongoose';
import { IOrderLineSnapshot, orderLineSnapshotSchema } from './DraftOrder';

export type OrderStatus =
  | 'RECEIVED'
  | 'UNDER_REVIEW'
  | 'CONFIRMED'
  | 'RELEASED_TO_PRODUCTION'
  | 'IN_PRODUCTION'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';

export interface ICustomerSnapshot {
  customerCode: string;
  contactName: string;
  companyName: string;
  mobile: string;
  billingAddress: string;
  deliveryAddress: string;
  city: string;
  state: string;
  gstNumber?: string;
}

export interface IOrder extends Document {
  orderNumber: string;
  customerId: mongoose.Types.ObjectId;
  customerSnapshot: ICustomerSnapshot;
  status: OrderStatus;
  items: IOrderLineSnapshot[];
  totalLines: number;
  totalQuantityPieces: number;
  pricingModeSnapshot: 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED';
  totalAmountPaise: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paidAmountPaise: number;
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT';
  paymentNote: string;
  paymentUpdatedAt?: Date;
  customerNote: string;
  internalNotes: string;
  productionInstructions: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  source: 'CUSTOMER_WEB' | 'ADMIN_PHONE' | 'REPEAT_ORDER';
  idempotencyKey?: string;
  currentRevision: number;
  version: number;
  confirmedAt?: Date;
  confirmedBy?: mongoose.Types.ObjectId;
  releasedAt?: Date;
  releasedBy?: mongoose.Types.ObjectId;
  completedAt?: Date;
  cancelledAt?: Date;
  cancellationReason?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    customerSnapshot: {
      customerCode: { type: String, required: true },
      contactName: { type: String, required: true },
      companyName: { type: String, required: true },
      mobile: { type: String, required: true },
      billingAddress: { type: String, required: true },
      deliveryAddress: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      gstNumber: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: [
        'RECEIVED',
        'UNDER_REVIEW',
        'CONFIRMED',
        'RELEASED_TO_PRODUCTION',
        'IN_PRODUCTION',
        'READY',
        'COMPLETED',
        'CANCELLED',
      ],
      default: 'RECEIVED',
      index: true,
    },
    items: { type: [orderLineSnapshotSchema], required: true },
    totalLines: { type: Number, required: true },
    totalQuantityPieces: { type: Number, required: true },
    pricingModeSnapshot: {
      type: String,
      enum: ['HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED'],
      default: 'HIDDEN',
    },
    totalAmountPaise: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['UNPAID', 'PARTIAL', 'PAID'], default: 'UNPAID', index: true },
    paidAmountPaise: { type: Number, default: 0 },
    paymentMode: { type: String, enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT'], default: 'CREDIT' },
    paymentNote: { type: String, default: '' },
    paymentUpdatedAt: { type: Date },
    customerNote: { type: String, default: '' },
    internalNotes: { type: String, default: '' },
    productionInstructions: { type: String, default: '' },
    priority: { type: String, enum: ['NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL' },
    source: { type: String, enum: ['CUSTOMER_WEB', 'ADMIN_PHONE', 'REPEAT_ORDER'], default: 'CUSTOMER_WEB' },
    idempotencyKey: { type: String },
    currentRevision: { type: Number, default: 1 },
    version: { type: Number, default: 1 },
    confirmedAt: { type: Date },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    releasedAt: { type: Date },
    releasedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
