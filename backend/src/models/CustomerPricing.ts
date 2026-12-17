import mongoose, { Schema, Document } from 'mongoose';

export interface ICustomerPricing extends Document {
  customerId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  variantKey: string;
  pricePaise: number;
  notes?: string;
  updatedBy?: mongoose.Types.ObjectId;
}

const customerPricingSchema = new Schema<ICustomerPricing>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantKey: { type: String, required: true },
    pricePaise: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

customerPricingSchema.index({ customerId: 1, productId: 1, variantKey: 1 }, { unique: true });

export const CustomerPricing = mongoose.model<ICustomerPricing>('CustomerPricing', customerPricingSchema);
