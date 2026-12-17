import mongoose, { Schema, Document } from 'mongoose';

export interface ICapType extends Document {
  code: string;
  name: string;
  nameHi?: string;
  description?: string;
  imageUrl?: string;
  compatibleColourIds: mongoose.Types.ObjectId[];
  isActive: boolean;
}

const capTypeSchema = new Schema<ICapType>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, trim: true, default: '' },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    compatibleColourIds: [{ type: Schema.Types.ObjectId, ref: 'CapColour' }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const CapType = mongoose.model<ICapType>('CapType', capTypeSchema);
