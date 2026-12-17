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
exports.Accessory = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const accessorySchema = new mongoose_1.Schema({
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
}, { timestamps: true });
exports.Accessory = mongoose_1.default.model('Accessory', accessorySchema);
//# sourceMappingURL=Accessory.js.map