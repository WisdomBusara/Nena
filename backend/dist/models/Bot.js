"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BotModel = void 0;
const mongoose_1 = require("mongoose");
const botSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true },
    tokenEnc: { type: String, required: true },
    tokenLast4: { type: String, required: true },
    protectedChatId: { type: String, required: true, trim: true },
    isActive: { type: Boolean, required: true, default: true },
    webhookSecret: { type: String, required: true, index: true }
}, { timestamps: true });
botSchema.index({ name: 1 });
exports.BotModel = (0, mongoose_1.model)('Bot', botSchema);
