"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefreshSessionModel = void 0;
const mongoose_1 = require("mongoose");
const refreshSessionSchema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    sessionId: { type: String, required: true, unique: true, index: true },
    refreshTokenHash: { type: String, required: true },
    userAgent: { type: String, required: false },
    ip: { type: String, required: false },
    lastUsedAt: { type: Date, required: false },
    revokedAt: { type: Date, required: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });
exports.RefreshSessionModel = (0, mongoose_1.model)('RefreshSession', refreshSessionSchema);
