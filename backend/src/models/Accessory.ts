import mongoose, { Schema, Document } from 'mongoose';

export type AccessoryCode =
  | 'INNER_PLUG'
  | 'MEASUREMENT_CAP'
  | 'WAD'
  | 'FOIL'
  | 'INDUCTION_SEAL'
  | 'DOM'
  | 'SPOON'
  | 'OTHER';

export interface IAccessory extends Document {
  code: string;
  type: AccessoryCode;
  name: string;
  nameHi?: string;
  description?: string;
  defaultPricePaise: number;
  imageUrl?: string;
  cloudinaryPublicId?: string;
  isActive: boolean;
}

const accessorySchema = new Schema<IAccessory>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: {
      type: String,
      enum: ['INNER_PLUG', 'MEASUREMENT_CAP', 'WAD', 'FOIL', 'INDUCTION_SEAL', 'DOM', 'SPOON', 'OTHER'],
      required: true,
    },
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, trim: true, default: '' },
    description: { type: String, default: '' },
    defaultPricePaise: { type: Number, default: 0, min: 0 },
    imageUrl: { type: String, default: '' },
    cloudinaryPublicId: { type: String, default: '' },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Accessory = mongoose.model<IAccessory>('Accessory', accessorySchema);
