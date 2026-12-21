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
exports.ProductionJob = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const productionJobSchema = new mongoose_1.Schema({
    orderId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    revisionNumber: { type: Number, required: true },
    superseded: { type: Boolean, default: false, index: true },
    customerReference: { type: String, required: true },
    customerCode: { type: String, required: true },
    priority: { type: String, enum: ['NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL', index: true },
    status: {
        type: String,
        enum: ['RELEASED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'PARTIAL', 'COMPLETED', 'SUPERSEDED'],
        default: 'RELEASED',
        index: true,
    },
    productionInstructions: { type: String, default: '' },
    items: [
        {
            lineId: { type: String, required: true },
            productId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Product', required: true },
            productName: { type: String, required: true },
            modelCode: { type: String, required: true },
            sku: { type: String, required: true },
            productImage: { type: String, default: '' },
            capacityLabel: { type: String, required: true },
            bodyColour: { type: String, required: true },
            capRequired: { type: Boolean, default: true },
            capTypeName: { type: String, default: '' },
            capColourName: { type: String, default: '' },
            secondaryCapColourName: { type: String, default: '' },
            capSplit: [
                {
                    capColourName: { type: String, required: true },
                    capColourHex: { type: String, default: '' },
                    quantity: { type: Number, required: true, min: 1 },
                },
            ],
            includedComponents: { type: [String], default: [] },
            accessories: [
                {
                    code: { type: String, required: true },
                    label: { type: String, required: true },
                    quantity: { type: Number, required: true },
                },
            ],
            packingInfo: { type: String, default: '' },
            targetQuantity: { type: Number, required: true },
            completedQuantity: { type: Number, default: 0 },
        },
    ],
    approvedAt: { type: Date, required: true },
    approvedByName: { type: String, required: true },
    acknowledgedAt: { type: Date },
    acknowledgedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
    acknowledgedByName: { type: String, default: '' },
    startedAt: { type: Date },
    completedAt: { type: Date },
    staffNotes: { type: String, default: '' },
}, { timestamps: true });
productionJobSchema.index({ orderId: 1, revisionNumber: -1 });
exports.ProductionJob = mongoose_1.default.model('ProductionJob', productionJobSchema);
//# sourceMappingURL=ProductionJob.js.map