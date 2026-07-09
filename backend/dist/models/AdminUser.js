"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminUserModel = void 0;
const mongoose_1 = require("mongoose");
const adminUserSchema = new mongoose_1.Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true, enum: ['owner', 'admin'], default: 'admin' },
    isActive: { type: Boolean, required: true, default: true },
    loginFailures: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date, required: false },
    lastLoginAt: { type: Date, required: false }
}, { timestamps: true });
exports.AdminUserModel = (0, mongoose_1.model)('AdminUser', adminUserSchema);
