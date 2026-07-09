"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueryModel = void 0;
const mongoose_1 = require("mongoose");
const querySchema = new mongoose_1.Schema({
    botId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Bot', required: true, index: true },
    telegramUserId: { type: Number, required: true, index: true },
    text: { type: String, required: true },
    status: { type: String, required: true, enum: ['open', 'closed'], default: 'open', index: true }
}, { timestamps: true });
querySchema.index({ botId: 1, status: 1, createdAt: -1 });
exports.QueryModel = (0, mongoose_1.model)('Query', querySchema);
