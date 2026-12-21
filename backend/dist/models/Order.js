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
exports.Order = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const DraftOrder_1 = require("./DraftOrder");
const orderSchema = new mongoose_1.Schema({
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    customerSnapshot: {
        customerCode: { type: String, required: true },
        contactName: { type: String, required: true },
        companyName: { type: String, required: true },
        mobile: { type: String, required: true },
        billingAddress: { type: String, required: true },
        deliveryAddress: { type: String, required: true },
        city: { type: String, required: true },
        state: { type: String, required: true },
        gstNumber: { type: String, default: '' },
    },
    status: {
        type: String,
        enum: [
            'RECEIVED',
            'UNDER_REVIEW',
            'CONFIRMED',
            'RELEASED_TO_PRODUCTION',
            'IN_PRODUCTION',
            'READY',
            'COMPLETED',
            'CANCELLED',
        ],
        default: 'RECEIVED',
        index: true,
    },
    items: { type: [DraftOrder_1.orderLineSnapshotSchema], required: true },
    totalLines: { type: Number, required: true },
    totalQuantityPieces: { type: Number, required: true },
    pricingModeSnapshot: {
        type: String,
        enum: ['HIDDEN', 'CATALOGUE', 'CUSTOMER_SPECIFIC', 'ESTIMATED'],
        default: 'HIDDEN',
    },
    totalAmountPaise: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['UNPAID', 'PARTIAL', 'PAID'], default: 'UNPAID', index: true },
    paidAmountPaise: { type: Number, default: 0 },
    paymentMode: { type: String, enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT'], default: 'CREDIT' },
    paymentNote: { type: String, default: '' },
    paymentUpdatedAt: { type: Date },
    customerNote: { type: String, default: '' },
    internalNotes: { type: String, default: '' },
    productionInstructions: { type: String, default: '' },
    priority: { type: String, enum: ['NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL' },
    source: { type: String, enum: ['CUSTOMER_WEB', 'ADMIN_PHONE', 'REPEAT_ORDER'], default: 'CUSTOMER_WEB' },
    idempotencyKey: { type: String },
    currentRevision: { type: Number, default: 1 },
    version: { type: Number, default: 1 },
    confirmedAt: { type: Date },
    confirmedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
    releasedAt: { type: Date },
    releasedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, default: '' },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
exports.Order = mongoose_1.default.model('Order', orderSchema);
//# sourceMappingURL=Order.js.map