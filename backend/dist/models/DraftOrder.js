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
exports.DraftOrder = exports.orderLineSnapshotSchema = void 0;
const mongoose_1 = __importStar(require("mongoose"));
exports.orderLineSnapshotSchema = new mongoose_1.Schema({
    lineId: { type: String, required: true },
    productId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    productSlug: { type: String, required: true },
    modelCode: { type: String, required: true },
    productImage: { type: String, default: '' },
    variantKey: { type: String, required: true },
    sku: { type: String, required: true },
    capacity: { type: Number, required: true },
    unit: { type: String, enum: ['ml', 'litre', 'gm', 'kg'], required: true },
    capacityLabel: { type: String, required: true },
    variation: { type: String, default: '' },
    bodyColour: { type: String, required: true },
    capRequired: { type: Boolean, default: true },
    capTypeId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'CapType' },
    capTypeName: { type: String, default: '' },
    capColourId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'CapColour' },
    capColourName: { type: String, default: '' },
    capColourHex: { type: String, default: '' },
    capColourImage: { type: String, default: '' },
    secondaryCapColourId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'CapColour' },
    secondaryCapColourName: { type: String, default: '' },
    secondaryCapColourHex: { type: String, default: '' },
    capSplit: [
        {
            capColourId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'CapColour' },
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
            state: { type: String, required: true },
            quantity: { type: Number, required: true },
            unitPricePaise: { type: Number, default: 0 },
            lineTotalPaise: { type: Number, default: 0 },
        },
    ],
    quantityMode: { type: String, enum: ['PIECES', 'PACKS'], default: 'PIECES' },
    packCount: { type: Number, required: true, min: 1 },
    piecesPerPack: { type: Number, required: true, min: 1 },
    quantityPieces: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, default: 0 },
    itemNotes: { type: String, default: '' },
}, { _id: false });
const draftOrderSchema = new mongoose_1.Schema({
    customerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Customer', required: true, unique: true, index: true },
    items: { type: [exports.orderLineSnapshotSchema], default: [] },
    orderNote: { type: String, default: '' },
}, { timestamps: true });
exports.DraftOrder = mongoose_1.default.model('DraftOrder', draftOrderSchema);
//# sourceMappingURL=DraftOrder.js.map