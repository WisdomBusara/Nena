"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppBotModel = void 0;
const mongoose_1 = require("mongoose");
const nanoid_1 = require("nanoid");
const whatsAppBotSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true },
    wahaUrl: { type: String, required: true, trim: true },
    wahaSessionName: { type: String, required: true, trim: true },
    wahaApiKeyEnc: { type: String, required: false }, // AES-256-GCM encrypted
    groupId: { type: String, required: true, trim: true }, // e.g. 120363000000000001@g.us
    webhookSecret: { type: String, required: true, default: () => (0, nanoid_1.nanoid)(32) },
    isActive: { type: Boolean, required: true, default: true }
}, { timestamps: true });
exports.WhatsAppBotModel = (0, mongoose_1.model)('WhatsAppBot', whatsAppBotSchema);
