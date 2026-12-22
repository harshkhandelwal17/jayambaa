import mongoose, { Schema, Document } from 'mongoose';

export interface ISettings extends Document {
  key: string;
  companyName: string;
  tagline: string;
  admOffice: string;
  worksAddress: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  logoUrl: string;
  branding: {
    primary: string;
    primaryDark: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    border: string;
  };
  pricingVisibility: 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED';
  showPricingOnProductionPdf: boolean;
  sessionLifetimeDays: number;
  whatsappNotificationsEnabled: boolean;
  whatsappTemplates: Record<string, string>;
  vapidPublicKey?: string;
  vapidPrivateKey?: string;
}

const settingsSchema = new Schema<ISettings>(
  {
    key: { type: String, default: 'GLOBAL', unique: true },
    companyName: { type: String, default: 'Amba Plastolite' },
    tagline: { type: String, default: 'Wide Array of High Quality HDPE Bottles' },
    admOffice: { type: String, default: '71 Anand Nagar, Behind Sapna Sangeeta, Indore, 452001, M.P. - India' },
    worksAddress: { type: String, default: '128 Bardana Mandi, Patthar Mudla Road, Palda, Indore, 452001, M.P. - India' },
    phone: { type: String, default: '+91 98260 68066' },
    whatsapp: { type: String, default: '+91 98260 68066' },
    email: { type: String, default: 'ambaplasto@gmail.com' },
    website: { type: String, default: 'www.ambaplastolite.com' },
    logoUrl: { type: String, default: '' },
    branding: {
      primary: { type: String, default: '#287A38' },
      primaryDark: { type: String, default: '#185A2A' },
      accent: { type: String, default: '#F58220' },
      background: { type: String, default: '#F7F8FA' },
      surface: { type: String, default: '#FFFFFF' },
      text: { type: String, default: '#17212B' },
      border: { type: String, default: '#E4E7EC' },
    },
    pricingVisibility: {
      type: String,
      enum: ['HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED'],
      default: 'HIDDEN',
    },
    showPricingOnProductionPdf: { type: Boolean, default: false },
    sessionLifetimeDays: { type: Number, default: 90 },
    whatsappNotificationsEnabled: { type: Boolean, default: false },
    whatsappTemplates: { type: Schema.Types.Mixed, default: {} },
    vapidPublicKey: { type: String, default: '' },
    vapidPrivateKey: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Settings = mongoose.model<ISettings>('Settings', settingsSchema);
