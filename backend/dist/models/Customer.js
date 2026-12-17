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
exports.Customer = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const customerSchema = new mongoose_1.Schema({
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
    allowedProductIds: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'Product' }],
    blockedProductIds: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'Product' }],
    pricingMode: {
        type: String,
        enum: ['INHERIT', 'HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED'],
        default: 'INHERIT',
    },
    preferredLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', index: true },
}, { timestamps: true });
customerSchema.index({ companyName: 'text', contactName: 'text', customerCode: 'text', mobile: 'text' });
exports.Customer = mongoose_1.default.model('Customer', customerSchema);
//# sourceMappingURL=Customer.js.map