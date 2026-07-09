"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContentModel = void 0;
const mongoose_1 = require("mongoose");
const contentSchema = new mongoose_1.Schema({
    botId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Bot', required: true, index: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    isActive: { type: Boolean, required: true, default: true }
}, { timestamps: true });
contentSchema.index({ botId: 1, createdAt: -1 });
exports.ContentModel = (0, mongoose_1.model)('Content', contentSchema);
