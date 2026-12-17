import mongoose, { Schema, Document } from 'mongoose';

export interface ICapColour extends Document {
  code: string;
  name: string;
  nameHi?: string;
  catalogueLabel: string;
  hex: string;
  imageUrl?: string;
  cloudinaryPublicId?: string;
  sortOrder: number;
  isActive: boolean;
}

const capColourSchema = new Schema<ICapColour>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, trim: true, default: '' },
    catalogueLabel: { type: String, required: true, trim: true },
    hex: { type: String, required: true, trim: true },
    imageUrl: { type: String, default: '' },
    cloudinaryPublicId: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const CapColour = mongoose.model<ICapColour>('CapColour', capColourSchema);
