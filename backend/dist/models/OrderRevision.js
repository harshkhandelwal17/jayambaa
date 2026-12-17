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
exports.OrderRevision = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const DraftOrder_1 = require("./DraftOrder");
const orderRevisionSchema = new mongoose_1.Schema({
    orderId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    revisionNumber: { type: Number, required: true },
    superseded: { type: Boolean, default: false, index: true },
    statusAtRevision: { type: String, required: true },
    changedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true },
    changedByName: { type: String, required: true },
    changedByRole: { type: String, required: true },
    changeReason: { type: String, required: true },
    diffSummary: { type: [String], default: [] },
    snapshot: {
        items: { type: [DraftOrder_1.orderLineSnapshotSchema], required: true },
        totalLines: { type: Number, required: true },
        totalQuantityPieces: { type: Number, required: true },
        totalAmountPaise: { type: Number, default: 0 },
        customerNote: { type: String, default: '' },
        internalNotes: { type: String, default: '' },
        productionInstructions: { type: String, default: '' },
        priority: { type: String, default: 'NORMAL' },
    },
}, { timestamps: true });
orderRevisionSchema.index({ orderId: 1, revisionNumber: -1 }, { unique: true });
exports.OrderRevision = mongoose_1.default.model('OrderRevision', orderRevisionSchema);
//# sourceMappingURL=OrderRevision.js.map