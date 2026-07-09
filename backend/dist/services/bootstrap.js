"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bootstrap = bootstrap;
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
const AdminUser_1 = require("../models/AdminUser");
const Plan_1 = require("../models/Plan");
const password_1 = require("../utils/password");
async function bootstrap() {
    const existing = await AdminUser_1.AdminUserModel.findOne({ email: env_1.env.INITIAL_ADMIN_EMAIL.toLowerCase() }).lean();
    if (!existing) {
        const count = await AdminUser_1.AdminUserModel.estimatedDocumentCount();
        if (count === 0) {
            const passwordHash = await (0, password_1.hashPassword)(env_1.env.INITIAL_ADMIN_PASSWORD);
            await AdminUser_1.AdminUserModel.create({ email: env_1.env.INITIAL_ADMIN_EMAIL.toLowerCase(), passwordHash, role: 'owner', isActive: true });
            logger_1.logger.warn({ email: env_1.env.INITIAL_ADMIN_EMAIL }, 'Initial admin created — change password immediately');
        }
    }
    const planCount = await Plan_1.PlanModel.estimatedDocumentCount();
    if (planCount === 0) {
        await Plan_1.PlanModel.create([
            { name: 'Trial', durationMinutes: 5, amountKobo: 200, currency: 'KES', description: '5 min test', isActive: true },
            { name: 'Starter', durationMinutes: 15, amountKobo: 1000, currency: 'KES', description: '15 min test', isActive: true },
            { name: 'Basic', durationMinutes: 60, amountKobo: 5000, currency: 'KES', description: '1 hour', isActive: true },
            { name: 'Day Pass', durationMinutes: 24 * 60, amountKobo: 20000, currency: 'KES', description: '24 hour access', isActive: true },
            { name: 'Week Pass', durationMinutes: 7 * 24 * 60, amountKobo: 100000, currency: 'KES', description: '7 day access', isActive: true }
        ]);
        logger_1.logger.warn('Default plans seeded — update videoUrl and prices in dashboard');
    }
}
