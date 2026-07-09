"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentModel = void 0;
const mongoose_1 = require("mongoose");
const paymentSchema = new mongoose_1.Schema({
    reference: { type: String, required: true, unique: true, index: true },
    botId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Bot', required: true, index: true },
    planId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    telegramUserId: { type: Number, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    amountKobo: { type: Number, required: true },
    currency: { type: String, required: true, default: 'NGN' },
    authorizationUrl: { type: String, required: false },
    status: { type: String, required: true, enum: ['initialized', 'paid', 'failed'], default: 'initialized' },
    platform: { type: String, required: true, enum: ['telegram', 'whatsapp'], default: 'telegram' },
    waBotId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'WhatsAppBot', required: false },
    whatsappPhone: { type: String, required: false }
}, { timestamps: true });
exports.PaymentModel = (0, mongoose_1.model)('Payment', paymentSchema);
