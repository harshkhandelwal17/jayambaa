import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'ADMIN' | 'CUSTOMER' | 'PRODUCTION';

export interface IUser extends Document {
  identifier: string; // mobile, email, or customerId
  name: string;
  email?: string;
  mobile?: string;
  passwordHash: string;
  role: UserRole;
  permissions: string[];
  customerId?: mongoose.Types.ObjectId;
  isActive: boolean;
  lastLoginAt?: Date;
  passwordChangedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    identifier: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, sparse: true },
    mobile: { type: String, trim: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['ADMIN', 'CUSTOMER', 'PRODUCTION'], required: true, index: true },
    permissions: { type: [String], default: [] },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
