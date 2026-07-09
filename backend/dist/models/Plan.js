"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlanModel = void 0;
const mongoose_1 = require("mongoose");
const planSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    amountKobo: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'NGN' },
    videoUrl: { type: String, required: false, trim: true },
    description: { type: String, required: false, trim: true },
    isActive: { type: Boolean, required: true, default: true }
}, { timestamps: true });
planSchema.index({ name: 1 }, { unique: true });
exports.PlanModel = (0, mongoose_1.model)('Plan', planSchema);
