import mongoose, { Schema, Document } from 'mongoose';

export interface IMediaAsset extends Document {
  url: string;
  publicId: string;
  provider: 'cloudinary' | 's3' | 'local' | 'mongodb';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  data?: Buffer;
  entityType?: string;
  entityId?: string;
  uploadedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const mediaAssetSchema = new Schema<IMediaAsset>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    provider: { type: String, enum: ['cloudinary', 's3', 'local', 'mongodb'], required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    data: { type: Buffer, select: false },
    entityType: { type: String },
    entityId: { type: String },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const MediaAsset = mongoose.model<IMediaAsset>('MediaAsset', mediaAssetSchema);
