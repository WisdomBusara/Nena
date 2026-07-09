"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelegramUserModel = void 0;
const mongoose_1 = require("mongoose");
const telegramUserSchema = new mongoose_1.Schema({
    telegramUserId: { type: Number, required: true, unique: true, index: true },
    username: { type: String, required: false },
    firstName: { type: String, required: false },
    lastName: { type: String, required: false },
    email: { type: String, required: false, lowercase: true, trim: true },
    lastSeenAt: { type: Date, required: false }
}, { timestamps: true });
exports.TelegramUserModel = (0, mongoose_1.model)('TelegramUser', telegramUserSchema);
