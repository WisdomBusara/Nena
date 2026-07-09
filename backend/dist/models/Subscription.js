"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionModel = void 0;
const mongoose_1 = require("mongoose");
const subscriptionSchema = new mongoose_1.Schema({
    botId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Bot', required: true, index: true },
    planId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    telegramUserId: { type: Number, required: true, index: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true, index: true },
    status: { type: String, required: true, enum: ['active', 'expired', 'canceled'], default: 'active', index: true },
    paystackReference: { type: String, required: false, index: true },
    revokedAt: { type: Date, required: false },
    revokeAttempts: { type: Number, required: true, default: 0 },
    lastRevokeError: { type: String, required: false },
    platform: { type: String, required: true, enum: ['telegram', 'whatsapp'], default: 'telegram' },
    waBotId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'WhatsAppBot', required: false },
    whatsappPhone: { type: String, required: false }
}, { timestamps: true });
subscriptionSchema.index({ botId: 1, telegramUserId: 1, status: 1, endsAt: 1 });
exports.SubscriptionModel = (0, mongoose_1.model)('Subscription', subscriptionSchema);
