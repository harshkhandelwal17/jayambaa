import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  targetRole: 'ADMIN' | 'PRODUCTION' | 'CUSTOMER';
  customerId?: mongoose.Types.ObjectId;
  type: 'ORDER_RECEIVED' | 'ORDER_CONFIRMED' | 'ORDER_REVISED' | 'RELEASED_TO_PRODUCTION' | 'PRODUCTION_COMPLETED';
  title: string;
  message: string;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  isRead: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    targetRole: { type: String, enum: ['ADMIN', 'PRODUCTION', 'CUSTOMER'], required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    type: {
      type: String,
      enum: ['ORDER_RECEIVED', 'ORDER_CONFIRMED', 'ORDER_REVISED', 'RELEASED_TO_PRODUCTION', 'PRODUCTION_COMPLETED'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    orderNumber: { type: String },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
