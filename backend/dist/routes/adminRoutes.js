"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRouter = adminRouter;
const express_1 = require("express");
const nanoid_1 = require("nanoid");
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const requireAuth_1 = require("../middleware/requireAuth");
const requireCsrf_1 = require("../middleware/requireCsrf");
const AdminUser_1 = require("../models/AdminUser");
const Bot_1 = require("../models/Bot");
const Content_1 = require("../models/Content");
const Payment_1 = require("../models/Payment");
const Plan_1 = require("../models/Plan");
const Query_1 = require("../models/Query");
const Subscription_1 = require("../models/Subscription");
const TelegramUser_1 = require("../models/TelegramUser");
const encryption_1 = require("../utils/encryption");
const password_1 = require("../utils/password");
const telegramApi_1 = require("../services/telegramApi");
const logger_1 = require("../config/logger");
const env_1 = require("../config/env");
const WhatsAppBot_1 = require("../models/WhatsAppBot");
const waha_1 = require("../services/waha");
function adminRouter(deps) {
    const router = (0, express_1.Router)();
    router.use((0, requireAuth_1.requireAuth)());
    router.use((0, requireCsrf_1.requireCsrf)());
    const ensureOwner = async (req, res, next) => {
        const user = await AdminUser_1.AdminUserModel.findById(req.auth?.userId).lean();
        if (!user || user.role !== 'owner')
            return res.status(403).json({ error: 'Owner role required' });
        req.ownerUser = user;
        return next();
    };
    const csvEscape = (value) => {
        const text = String(value ?? '');
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const toCsv = (rows) => rows.map((row) => row.map(csvEscape).join(',')).join('\n');
    router.get('/ping', (_req, res) => res.json({ ok: true, scope: 'admin' }));
    // ── Admin users ──────────────────────────────────────────────────────────────
    const adminCreateSchema = zod_1.z.object({
        email: zod_1.z.string().email(),
        password: zod_1.z.string().min(12),
        role: zod_1.z.enum(['owner', 'admin']).optional().default('admin'),
        isActive: zod_1.z.boolean().optional().default(true)
    });
    router.get('/admins', ensureOwner, async (_req, res, next) => {
        try {
            const admins = await AdminUser_1.AdminUserModel.find({}).sort({ createdAt: -1 }).lean();
            return res.json(admins.map((a) => ({ id: String(a._id), email: a.email, role: a.role, isActive: a.isActive, lastLoginAt: a.lastLoginAt, createdAt: a.createdAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/admins', ensureOwner, async (req, res, next) => {
        try {
            const body = adminCreateSchema.parse(req.body);
            const passwordHash = await (0, password_1.hashPassword)(body.password);
            const admin = await AdminUser_1.AdminUserModel.create({ email: body.email.toLowerCase(), passwordHash, role: body.role, isActive: body.isActive });
            return res.status(201).json({ id: String(admin._id), email: admin.email, role: admin.role, isActive: admin.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/admins/:id', ensureOwner, async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const patch = zod_1.z.object({ password: zod_1.z.string().min(12).optional(), role: zod_1.z.enum(['owner', 'admin']).optional(), isActive: zod_1.z.boolean().optional() }).parse(req.body);
            const update = {};
            if (patch.password)
                update.passwordHash = await (0, password_1.hashPassword)(patch.password);
            if (patch.role)
                update.role = patch.role;
            if (patch.isActive !== undefined)
                update.isActive = patch.isActive;
            const currentUserId = String(req.auth?.userId ?? '');
            if (id === currentUserId && patch.isActive === false)
                return res.status(400).json({ error: 'Cannot deactivate own account' });
            if (patch.role === 'admin' || patch.isActive === false) {
                const ownerCount = await AdminUser_1.AdminUserModel.countDocuments({ role: 'owner', isActive: true });
                const target = await AdminUser_1.AdminUserModel.findById(id).lean();
                if (target && target.role === 'owner' && ownerCount <= 1)
                    return res.status(400).json({ error: 'At least one active owner required' });
            }
            const updated = await AdminUser_1.AdminUserModel.findByIdAndUpdate(id, update, { new: true }).lean();
            if (!updated)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ id: String(updated._id), email: updated.email, role: updated.role, isActive: updated.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Bots ──────────────────────────────────────────────────────────────────────
    const botCreateSchema = zod_1.z.object({
        name: zod_1.z.string().min(1).max(100),
        token: zod_1.z.string().min(30).regex(/^\d+:[A-Za-z0-9_-]{20,}$/i, 'Invalid bot token format'),
        protectedChatId: zod_1.z.string().min(1).max(64),
        isActive: zod_1.z.boolean().optional().default(true)
    });
    router.get('/bots', async (_req, res, next) => {
        try {
            const bots = await Bot_1.BotModel.find({}).sort({ createdAt: -1 }).lean();
            return res.json(bots.map((b) => ({ id: String(b._id), name: b.name, tokenLast4: b.tokenLast4, protectedChatId: b.protectedChatId, isActive: b.isActive, createdAt: b.createdAt, updatedAt: b.updatedAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/bots', async (req, res, next) => {
        try {
            const body = botCreateSchema.parse(req.body);
            const tokenEnc = (0, encryption_1.encryptString)(body.token);
            const tokenLast4 = body.token.slice(-4);
            const webhookSecret = (0, nanoid_1.nanoid)(32);
            const bot = await Bot_1.BotModel.create({ name: body.name, tokenEnc, tokenLast4, protectedChatId: body.protectedChatId, isActive: body.isActive, webhookSecret });
            if (deps?.botRunner)
                deps.botRunner.syncBots().catch(() => undefined);
            return res.status(201).json({ id: String(bot._id), name: bot.name, tokenLast4: bot.tokenLast4, protectedChatId: bot.protectedChatId, isActive: bot.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/bots/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const patch = botCreateSchema.partial().parse(req.body);
            const update = { ...patch };
            if (patch.token) {
                update.tokenEnc = (0, encryption_1.encryptString)(patch.token);
                update.tokenLast4 = patch.token.slice(-4);
                delete update.token;
            }
            const bot = await Bot_1.BotModel.findByIdAndUpdate(id, update, { new: true }).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            if (deps?.botRunner)
                deps.botRunner.syncBots().catch(() => undefined);
            return res.json({ id: String(bot._id), name: bot.name, tokenLast4: bot.tokenLast4, protectedChatId: bot.protectedChatId, isActive: bot.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/bots/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const deleted = await Bot_1.BotModel.findByIdAndDelete(id);
            if (!deleted)
                return res.status(404).json({ error: 'Not found' });
            if (deps?.botRunner)
                deps.botRunner.syncBots().catch(() => undefined);
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Plans ─────────────────────────────────────────────────────────────────────
    const planCreateSchema = zod_1.z.object({
        name: zod_1.z.string().min(1).max(100),
        durationMinutes: zod_1.z.number().int().positive(),
        amountKobo: zod_1.z.number().int().nonnegative(),
        currency: zod_1.z.string().min(3).max(3).optional().default('KES'),
        videoUrl: zod_1.z.string().url().optional().or(zod_1.z.literal('')).transform((v) => v === '' ? undefined : v),
        description: zod_1.z.string().max(200).optional(),
        isActive: zod_1.z.boolean().optional().default(true)
    });
    router.get('/plans', async (_req, res, next) => {
        try {
            const plans = await Plan_1.PlanModel.find({}).sort({ createdAt: -1 }).lean();
            return res.json(plans.map((p) => ({ id: String(p._id), name: p.name, durationMinutes: p.durationMinutes, amountKobo: p.amountKobo, currency: p.currency, videoUrl: p.videoUrl, description: p.description, isActive: p.isActive, createdAt: p.createdAt, updatedAt: p.updatedAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/plans', async (req, res, next) => {
        try {
            const body = planCreateSchema.parse(req.body);
            const plan = await Plan_1.PlanModel.create(body);
            return res.status(201).json({ id: String(plan._id), name: plan.name, durationMinutes: plan.durationMinutes, amountKobo: plan.amountKobo, currency: plan.currency, videoUrl: plan.videoUrl, description: plan.description, isActive: plan.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/plans/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const patch = planCreateSchema.partial().parse(req.body);
            const plan = await Plan_1.PlanModel.findByIdAndUpdate(id, patch, { new: true }).lean();
            if (!plan)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ id: String(plan._id), name: plan.name, durationMinutes: plan.durationMinutes, amountKobo: plan.amountKobo, currency: plan.currency, videoUrl: plan.videoUrl, description: plan.description, isActive: plan.isActive, createdAt: plan.createdAt, updatedAt: plan.updatedAt });
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/plans/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const deleted = await Plan_1.PlanModel.findByIdAndDelete(id);
            if (!deleted)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Subscriptions ─────────────────────────────────────────────────────────────
    router.get('/subscriptions', async (req, res, next) => {
        try {
            const botId = req.query.botId ? String(req.query.botId) : undefined;
            const status = req.query.status ? String(req.query.status) : undefined;
            const filter = {};
            if (botId) {
                if (!(0, mongoose_1.isValidObjectId)(botId))
                    return res.status(400).json({ error: 'Invalid botId' });
                filter.botId = botId;
            }
            if (status)
                filter.status = status;
            const subs = await Subscription_1.SubscriptionModel.find(filter).sort({ createdAt: -1 }).limit(500).lean();
            return res.json(subs.map((s) => ({ id: String(s._id), botId: String(s.botId), planId: String(s.planId), telegramUserId: s.telegramUserId, startsAt: s.startsAt, endsAt: s.endsAt, status: s.status, revokedAt: s.revokedAt, paystackReference: s.paystackReference, createdAt: s.createdAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    // Manual subscription grant
    const grantSchema = zod_1.z.object({
        botId: zod_1.z.string().min(1),
        planId: zod_1.z.string().min(1),
        telegramUserId: zod_1.z.number().int(),
        durationMinutes: zod_1.z.number().int().positive().optional()
    });
    router.post('/subscriptions/grant', async (req, res, next) => {
        try {
            const body = grantSchema.parse(req.body);
            if (!(0, mongoose_1.isValidObjectId)(body.botId))
                return res.status(400).json({ error: 'Invalid botId' });
            if (!(0, mongoose_1.isValidObjectId)(body.planId))
                return res.status(400).json({ error: 'Invalid planId' });
            const plan = await Plan_1.PlanModel.findById(body.planId).lean();
            if (!plan)
                return res.status(404).json({ error: 'Plan not found' });
            const bot = await Bot_1.BotModel.findById(body.botId).lean();
            if (!bot)
                return res.status(404).json({ error: 'Bot not found' });
            const durationMinutes = body.durationMinutes ?? plan.durationMinutes;
            const now = new Date();
            const durationMs = durationMinutes * 60_000;
            const existing = await Subscription_1.SubscriptionModel.findOne({ botId: body.botId, telegramUserId: body.telegramUserId, status: 'active', endsAt: { $gt: now } }).sort({ endsAt: -1 });
            let sub;
            if (existing) {
                existing.endsAt = new Date(existing.endsAt.getTime() + durationMs);
                await existing.save();
                sub = existing;
            }
            else {
                sub = await Subscription_1.SubscriptionModel.create({ botId: body.botId, planId: body.planId, telegramUserId: body.telegramUserId, startsAt: now, endsAt: new Date(now.getTime() + durationMs), status: 'active' });
            }
            // Notify user via bot
            try {
                const token = (0, encryption_1.decryptString)(bot.tokenEnc);
                let msg = `Access granted manually by admin!\n\nPlan: ${plan.name}\nExpires: ${new Date(sub.endsAt).toUTCString()}`;
                if (plan.videoUrl)
                    msg += `\n\nYour video link:\n${plan.videoUrl}`;
                await (0, telegramApi_1.sendMessage)(token, body.telegramUserId, msg);
            }
            catch (err) {
                logger_1.logger.warn({ err }, 'Could not notify user of manual grant');
            }
            return res.status(201).json({ id: String(sub._id), botId: String(sub.botId), telegramUserId: sub.telegramUserId, endsAt: sub.endsAt, status: sub.status });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Payments ──────────────────────────────────────────────────────────────────
    router.get('/payments', async (req, res, next) => {
        try {
            const status = req.query.status ? String(req.query.status) : undefined;
            const filter = {};
            if (status)
                filter.status = status;
            const payments = await Payment_1.PaymentModel.find(filter).sort({ createdAt: -1 }).limit(500).lean();
            return res.json(payments.map((p) => ({ id: String(p._id), reference: p.reference, botId: String(p.botId), planId: String(p.planId), telegramUserId: p.telegramUserId, email: p.email, amountKobo: p.amountKobo, currency: p.currency, status: p.status, createdAt: p.createdAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Content ───────────────────────────────────────────────────────────────────
    const contentCreateSchema = zod_1.z.object({
        botId: zod_1.z.string().min(1),
        title: zod_1.z.string().min(1).max(200),
        body: zod_1.z.string().min(1).max(10000),
        isActive: zod_1.z.boolean().optional().default(true)
    });
    const sendContentToChat = async (token, chatId, title, body) => {
        const text = `${title}\n\n${body}`.trim();
        const chunkSize = 3800;
        for (let i = 0; i < text.length; i += chunkSize) {
            await (0, telegramApi_1.sendMessage)(token, chatId, text.slice(i, i + chunkSize));
        }
    };
    router.get('/content', async (req, res, next) => {
        try {
            const botId = req.query.botId ? String(req.query.botId) : undefined;
            const filter = {};
            if (botId) {
                if (!(0, mongoose_1.isValidObjectId)(botId))
                    return res.status(400).json({ error: 'Invalid botId' });
                filter.botId = botId;
            }
            const items = await Content_1.ContentModel.find(filter).sort({ createdAt: -1 }).limit(500).lean();
            return res.json(items.map((c) => ({ id: String(c._id), botId: String(c.botId), title: c.title, body: c.body, isActive: c.isActive, createdAt: c.createdAt, updatedAt: c.updatedAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/content', async (req, res, next) => {
        try {
            const body = contentCreateSchema.parse(req.body);
            if (!(0, mongoose_1.isValidObjectId)(body.botId))
                return res.status(400).json({ error: 'Invalid botId' });
            const bot = await Bot_1.BotModel.findById(body.botId).lean();
            if (!bot)
                return res.status(404).json({ error: 'Bot not found' });
            const created = await Content_1.ContentModel.create({ botId: body.botId, title: body.title, body: body.body, isActive: body.isActive });
            if (body.isActive) {
                try {
                    const token = (0, encryption_1.decryptString)(bot.tokenEnc);
                    await sendContentToChat(token, bot.protectedChatId, body.title, body.body);
                    logger_1.logger.info({ botId: body.botId, contentId: String(created._id) }, 'Content broadcasted');
                }
                catch (err) {
                    logger_1.logger.error({ err, botId: body.botId }, 'Failed to broadcast');
                }
            }
            return res.status(201).json({ id: String(created._id), botId: String(created.botId), title: created.title, body: created.body, isActive: created.isActive });
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/content/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const patch = zod_1.z.object({ title: zod_1.z.string().min(1).max(200).optional(), body: zod_1.z.string().min(1).max(10000).optional(), isActive: zod_1.z.boolean().optional() }).parse(req.body);
            const updated = await Content_1.ContentModel.findByIdAndUpdate(id, patch, { new: true }).lean();
            if (!updated)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ id: String(updated._id), botId: String(updated.botId), title: updated.title, body: updated.body, isActive: updated.isActive, createdAt: updated.createdAt, updatedAt: updated.updatedAt });
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/content/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const deleted = await Content_1.ContentModel.findByIdAndDelete(id);
            if (!deleted)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Queries ───────────────────────────────────────────────────────────────────
    router.get('/queries', async (req, res, next) => {
        try {
            const filter = {};
            if (req.query.botId) {
                if (!(0, mongoose_1.isValidObjectId)(String(req.query.botId)))
                    return res.status(400).json({ error: 'Invalid botId' });
                filter.botId = String(req.query.botId);
            }
            if (req.query.status)
                filter.status = String(req.query.status);
            const items = await Query_1.QueryModel.find(filter).sort({ createdAt: -1 }).limit(500).lean();
            return res.json(items.map((q) => ({ id: String(q._id), botId: String(q.botId), telegramUserId: q.telegramUserId, text: q.text, status: q.status, createdAt: q.createdAt, updatedAt: q.updatedAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/queries/:id', async (req, res, next) => {
        try {
            const id = String(req.params.id);
            if (!(0, mongoose_1.isValidObjectId)(id))
                return res.status(400).json({ error: 'Invalid id' });
            const patch = zod_1.z.object({ status: zod_1.z.enum(['open', 'closed']).optional() }).parse(req.body);
            const updated = await Query_1.QueryModel.findByIdAndUpdate(id, patch, { new: true }).lean();
            if (!updated)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ id: String(updated._id), botId: String(updated.botId), telegramUserId: updated.telegramUserId, text: updated.text, status: updated.status, createdAt: updated.createdAt, updatedAt: updated.updatedAt });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Telegram Users ────────────────────────────────────────────────────────────
    router.get('/telegram-users', async (req, res, next) => {
        try {
            const q = req.query.q ? String(req.query.q).trim() : '';
            const filter = q ? { $or: [{ username: new RegExp(q, 'i') }, { email: new RegExp(q, 'i') }, { firstName: new RegExp(q, 'i') }, { lastName: new RegExp(q, 'i') }] } : {};
            const users = await TelegramUser_1.TelegramUserModel.find(filter).sort({ lastSeenAt: -1 }).limit(500).lean();
            return res.json(users.map((u) => ({ id: String(u._id), telegramUserId: u.telegramUserId, username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email, lastSeenAt: u.lastSeenAt, createdAt: u.createdAt })));
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Reports ───────────────────────────────────────────────────────────────────
    router.get('/reports/summary', async (_req, res, next) => {
        try {
            const [botCount, planCount, subCount, activeSubs, expiredSubs, openQueries, paidPayments, totalUsers] = await Promise.all([
                Bot_1.BotModel.countDocuments({}),
                Plan_1.PlanModel.countDocuments({}),
                Subscription_1.SubscriptionModel.countDocuments({}),
                Subscription_1.SubscriptionModel.countDocuments({ status: 'active' }),
                Subscription_1.SubscriptionModel.countDocuments({ status: 'expired' }),
                Query_1.QueryModel.countDocuments({ status: 'open' }),
                Payment_1.PaymentModel.find({ status: 'paid' }).lean(),
                TelegramUser_1.TelegramUserModel.countDocuments({})
            ]);
            const revenueKobo = paidPayments.reduce((sum, p) => sum + (p.amountKobo || 0), 0);
            // Use the most common currency from paid payments, default to KES
            const currencyCounts = {};
            for (const p of paidPayments) {
                const c = String(p.currency || 'KES');
                currencyCounts[c] = (currencyCounts[c] ?? 0) + 1;
            }
            const revenueCurrency = Object.entries(currencyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'KES';
            return res.json({ bots: botCount, plans: planCount, subscriptions: subCount, subscriptionsActive: activeSubs, subscriptionsExpired: expiredSubs, openQueries, revenueKobo, revenueCurrency, paidPayments: paidPayments.length, totalUsers });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── Exports ───────────────────────────────────────────────────────────────────
    router.get('/exports/:type', async (req, res, next) => {
        try {
            const type = String(req.params.type);
            if (type === 'subscriptions') {
                const subs = await Subscription_1.SubscriptionModel.find({}).sort({ createdAt: -1 }).limit(5000).lean();
                const rows = [['subscriptionId', 'botId', 'planId', 'telegramUserId', 'startsAt', 'endsAt', 'status', 'paystackReference']];
                subs.forEach((s) => rows.push([String(s._id), String(s.botId), String(s.planId), String(s.telegramUserId), String(s.startsAt), String(s.endsAt), String(s.status), String(s.paystackReference ?? '')]));
                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', 'attachment; filename="subscriptions.csv"');
                return res.status(200).send(toCsv(rows));
            }
            if (type === 'payments') {
                const payments = await Payment_1.PaymentModel.find({}).sort({ createdAt: -1 }).limit(5000).lean();
                const rows = [['reference', 'botId', 'planId', 'telegramUserId', 'email', 'amountKobo', 'currency', 'status', 'createdAt']];
                payments.forEach((p) => rows.push([String(p.reference), String(p.botId), String(p.planId), String(p.telegramUserId), String(p.email), String(p.amountKobo), String(p.currency), String(p.status), String(p.createdAt)]));
                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
                return res.status(200).send(toCsv(rows));
            }
            return res.status(400).json({ error: 'Unknown export type' });
        }
        catch (err) {
            return next(err);
        }
    });
    // ── WhatsApp Bots ──────────────────────────────────────────
    router.get('/wa-bots', async (_req, res, next) => {
        try {
            const bots = await WhatsAppBot_1.WhatsAppBotModel.find({}).sort({ createdAt: -1 }).lean();
            return res.json(bots.map((b) => ({ ...b, wahaApiKeyEnc: undefined })));
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/wa-bots', async (req, res, next) => {
        try {
            const { name, wahaUrl, wahaSessionName, wahaApiKey, groupId } = req.body;
            if (!name || !wahaUrl || !wahaSessionName || !groupId)
                return res.status(400).json({ error: 'name, wahaUrl, wahaSessionName, groupId are required' });
            const wahaApiKeyEnc = wahaApiKey ? (0, encryption_1.encryptString)(String(wahaApiKey)) : undefined;
            const bot = await WhatsAppBot_1.WhatsAppBotModel.create({ name, wahaUrl, wahaSessionName, wahaApiKeyEnc, groupId, isActive: true });
            return res.status(201).json({ ...bot.toObject(), wahaApiKeyEnc: undefined });
        }
        catch (err) {
            return next(err);
        }
    });
    router.patch('/wa-bots/:id', async (req, res, next) => {
        try {
            const { name, wahaUrl, wahaSessionName, wahaApiKey, groupId, isActive } = req.body;
            const update = {};
            if (name !== undefined)
                update.name = name;
            if (wahaUrl !== undefined)
                update.wahaUrl = wahaUrl;
            if (wahaSessionName !== undefined)
                update.wahaSessionName = wahaSessionName;
            if (wahaApiKey !== undefined)
                update.wahaApiKeyEnc = (0, encryption_1.encryptString)(String(wahaApiKey));
            if (groupId !== undefined)
                update.groupId = groupId;
            if (isActive !== undefined)
                update.isActive = Boolean(isActive);
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            return res.json({ ...bot, wahaApiKeyEnc: undefined });
        }
        catch (err) {
            return next(err);
        }
    });
    router.delete('/wa-bots/:id', async (req, res, next) => {
        try {
            await WhatsAppBot_1.WhatsAppBotModel.findByIdAndDelete(req.params.id);
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    /** GET /admin/wa-bots/:id/qr — return WAHA QR code as base64 PNG */
    router.get('/wa-bots/:id/qr', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
            const qr = await (0, waha_1.getQR)(bot.wahaUrl, bot.wahaSessionName, apiKey);
            return res.json({ qr });
        }
        catch (err) {
            return next(err);
        }
    });
    /** GET /admin/wa-bots/:id/status — check WAHA session status */
    router.get('/wa-bots/:id/status', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
            const { status } = await (0, waha_1.getSessionStatus)(bot.wahaUrl, bot.wahaSessionName, apiKey);
            return res.json({ status });
        }
        catch (err) {
            return next(err);
        }
    });
    /** POST /admin/wa-bots/:id/start — start WAHA session */
    router.post('/wa-bots/:id/start', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
            await (0, waha_1.startSession)(bot.wahaUrl, bot.wahaSessionName, apiKey);
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    /** POST /admin/wa-bots/:id/configure-webhook — tells WAHA to send webhooks to this backend */
    router.post('/wa-bots/:id/configure-webhook', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
            const base = String(env_1.env.TELEGRAM_WEBHOOK_BASE_URL ?? '').replace(/\/$/, '');
            const webhookUrl = `${base}/whatsapp/inbound/${String(bot._id)}/${bot.webhookSecret}`;
            await (0, waha_1.configureWebhook)(bot.wahaUrl, bot.wahaSessionName, webhookUrl, apiKey);
            return res.json({ ok: true, webhookUrl });
        }
        catch (err) {
            return next(err);
        }
    });
    /** GET /admin/wa-bots/:id/groups — list WhatsApp groups the session is a member of */
    router.get('/wa-bots/:id/groups', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
            const axios = (await Promise.resolve().then(() => __importStar(require('axios')))).default;
            const resp = await axios.get(`${bot.wahaUrl.replace(/\/$/, '')}/api/${encodeURIComponent(bot.wahaSessionName)}/groups`, { headers: apiKey ? { 'X-Api-Key': apiKey } : {}, timeout: 10_000 });
            const groups = (resp.data ?? []).map((g) => ({
                id: String(g.id ?? g._serialized ?? ''),
                name: String(g.subject ?? g.name ?? ''),
                size: Number(g.size ?? g.participantsCount ?? 0)
            }));
            return res.json(groups);
        }
        catch (err) {
            return res.status(502).json({ error: `Could not fetch groups from WAHA: ${err?.message ?? err}` });
        }
    });
    /** GET /admin/wa-bots/:id/webhook-url — returns the URL to paste into WAHA config */
    router.get('/wa-bots/:id/webhook-url', async (req, res, next) => {
        try {
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(req.params.id).lean();
            if (!bot)
                return res.status(404).json({ error: 'Not found' });
            const base = env_1.env.TELEGRAM_WEBHOOK_BASE_URL?.replace(/\/$/, '') ?? '';
            const url = `${base}/whatsapp/inbound/${String(bot._id)}/${bot.webhookSecret}`;
            return res.json({ webhookUrl: url });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
