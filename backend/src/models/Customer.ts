import mongoose, { Schema, Document } from 'mongoose';

export type CustomerStatus = 'ACTIVE' | 'DISABLED';
export type PricingMode = 'INHERIT' | 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED';

export interface ICustomer extends Document {
  customerCode: string;
  contactName: string;
  companyName: string;
  mobile: string;
  billingAddress: string;
  deliveryAddress: string;
  city: string;
  state: string;
  gstNumber?: string;
  internalNotes?: string;
  status: CustomerStatus;
  allowedProductIds: mongoose.Types.ObjectId[];
  blockedProductIds: mongoose.Types.ObjectId[];
  pricingMode: PricingMode;
  preferredLanguage: 'en' | 'hi';
  userId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    customerCode: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    contactName: { type: String, required: true, trim: true },
    companyName: { type: String, required: true, trim: true, index: true },
    mobile: { type: String, required: true, unique: true, trim: true, index: true },
    billingAddress: { type: String, required: true, trim: true },
    deliveryAddress: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true, index: true },
    gstNumber: { type: String, trim: true, uppercase: true, default: '' },
    internalNotes: { type: String, default: '' },
    status: { type: String, enum: ['ACTIVE', 'DISABLED'], default: 'ACTIVE', index: true },
    allowedProductIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    blockedProductIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    pricingMode: {
      type: String,
      enum: ['INHERIT', 'HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED'],
      default: 'INHERIT',
    },
    preferredLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  },
  { timestamps: true }
);

customerSchema.index({ companyName: 'text', contactName: 'text', customerCode: 'text', mobile: 'text' });

export const Customer = mongoose.model<ICustomer>('Customer', customerSchema);
