"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Settings = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const settingsSchema = new mongoose_1.Schema({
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
    whatsappTemplates: { type: mongoose_1.Schema.Types.Mixed, default: {} },
    vapidPublicKey: { type: String, default: '' },
    vapidPrivateKey: { type: String, default: '' },
}, { timestamps: true });
exports.Settings = mongoose_1.default.model('Settings', settingsSchema);
//# sourceMappingURL=Settings.js.map