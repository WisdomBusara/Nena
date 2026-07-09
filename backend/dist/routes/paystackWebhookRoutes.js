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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.paystackWebhookRouter = paystackWebhookRouter;
const crypto_1 = __importDefault(require("crypto"));
const express_1 = __importStar(require("express"));
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
const Bot_1 = require("../models/Bot");
const WhatsAppBot_1 = require("../models/WhatsAppBot");
const Payment_1 = require("../models/Payment");
const Plan_1 = require("../models/Plan");
const Subscription_1 = require("../models/Subscription");
const encryption_1 = require("../utils/encryption");
const paystack_1 = require("../services/paystack");
const telegramApi_1 = require("../services/telegramApi");
const waha_1 = require("../services/waha");
function paystackWebhookRouter() {
    const router = (0, express_1.Router)();
    router.post('/', express_1.default.raw({ type: 'application/json' }), async (req, res, next) => {
        try {
            const signature = String(req.header('x-paystack-signature') ?? '').toLowerCase();
            const computed = crypto_1.default.createHmac('sha512', env_1.env.PAYSTACK_SECRET_KEY).update(req.body).digest('hex');
            const sigBuf = Buffer.from(signature);
            const cmpBuf = Buffer.from(computed);
            if (sigBuf.length !== cmpBuf.length || !crypto_1.default.timingSafeEqual(sigBuf, cmpBuf)) {
                return res.status(401).send('invalid signature');
            }
            let event;
            try {
                event = JSON.parse(Buffer.from(req.body).toString('utf8'));
            }
            catch {
                return res.status(400).send('invalid json');
            }
            if (event?.event !== 'charge.success')
                return res.status(200).json({ ok: true });
            const reference = String(event?.data?.reference ?? '');
            if (!reference)
                return res.status(200).json({ ok: true });
            const payment = await Payment_1.PaymentModel.findOne({ reference });
            if (!payment) {
                logger_1.logger.warn({ reference }, 'Paystack webhook for unknown reference');
                return res.status(200).json({ ok: true });
            }
            if (payment.status === 'paid')
                return res.status(200).json({ ok: true });
            const verified = await (0, paystack_1.verifyTransaction)(reference);
            if (verified.status !== 'success') {
                payment.status = 'failed';
                await payment.save();
                return res.status(200).json({ ok: true });
            }
            if (verified.amountKobo !== payment.amountKobo) {
                logger_1.logger.warn({ reference, expected: payment.amountKobo, got: verified.amountKobo }, 'Amount mismatch');
                return res.status(200).json({ ok: true });
            }
            payment.status = 'paid';
            await payment.save();
            const plan = await Plan_1.PlanModel.findById(payment.planId).lean();
            if (!plan) {
                logger_1.logger.error({ reference }, 'Missing plan for paid payment');
                return res.status(200).json({ ok: true });
            }
            const now = new Date();
            const durationMs = plan.durationMinutes * 60_000;
            // ── WhatsApp payment delivery ──
            if (payment.platform === 'whatsapp') {
                const waBot = await WhatsAppBot_1.WhatsAppBotModel.findById(payment.waBotId).lean();
                if (!waBot) {
                    logger_1.logger.error({ reference }, 'Missing WA bot for paid payment');
                    return res.status(200).json({ ok: true });
                }
                const phone = String(payment.whatsappPhone ?? '');
                const chatId = `${phone}@c.us`;
                const apiKey = waBot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(waBot.wahaApiKeyEnc) : undefined;
                // Upsert subscription
                const existingWa = await Subscription_1.SubscriptionModel.findOne({
                    platform: 'whatsapp', waBotId: waBot._id, whatsappPhone: phone, status: 'active', endsAt: { $gt: now }
                }).sort({ endsAt: -1 });
                if (existingWa) {
                    existingWa.endsAt = new Date(existingWa.endsAt.getTime() + durationMs);
                    existingWa.paystackReference = reference;
                    await existingWa.save();
                }
                else {
                    await Subscription_1.SubscriptionModel.create({
                        botId: payment.botId, planId: payment.planId, telegramUserId: 0,
                        startsAt: now, endsAt: new Date(now.getTime() + durationMs),
                        status: 'active', paystackReference: reference,
                        platform: 'whatsapp', waBotId: waBot._id, whatsappPhone: phone
                    });
                }
                // Add to group + notify
                try {
                    await (0, waha_1.addToGroup)(waBot.wahaUrl, waBot.wahaSessionName, waBot.groupId, phone, apiKey);
                }
                catch (err) {
                    logger_1.logger.error({ err, phone }, 'Failed to add WA user to group');
                }
                try {
                    let msg = `✅ *Payment confirmed!* Your *${plan.name}* access is now active.\n\n`;
                    if (plan.videoUrl)
                        msg += `🎬 Video link:\n${plan.videoUrl}\n\n`;
                    msg += `You've been added to the group! 🎉`;
                    await (0, waha_1.sendMessage)(waBot.wahaUrl, waBot.wahaSessionName, chatId, msg, apiKey);
                }
                catch (err) {
                    logger_1.logger.error({ err, reference }, 'Failed to send WA confirmation message');
                }
                return res.status(200).json({ ok: true });
            }
            // ── Telegram payment delivery ──
            const bot = await Bot_1.BotModel.findById(payment.botId).lean();
            if (!bot) {
                logger_1.logger.error({ reference }, 'Missing Telegram bot for paid payment');
                return res.status(200).json({ ok: true });
            }
            const existing = await Subscription_1.SubscriptionModel.findOne({
                botId: payment.botId, telegramUserId: payment.telegramUserId, status: 'active', endsAt: { $gt: now }
            }).sort({ endsAt: -1 });
            if (existing) {
                existing.endsAt = new Date(existing.endsAt.getTime() + durationMs);
                existing.paystackReference = reference;
                await existing.save();
            }
            else {
                await Subscription_1.SubscriptionModel.create({
                    botId: payment.botId, planId: payment.planId, telegramUserId: payment.telegramUserId,
                    startsAt: now, endsAt: new Date(now.getTime() + durationMs),
                    status: 'active', paystackReference: reference, platform: 'telegram'
                });
            }
            try {
                const token = (0, encryption_1.decryptString)(bot.tokenEnc);
                await (0, telegramApi_1.unbanIfBanned)(token, bot.protectedChatId, payment.telegramUserId);
                let msg = `Payment confirmed! Your *${plan.name}* access is now active.\n\n`;
                if (plan.videoUrl)
                    msg += `Here is your video link:\n${plan.videoUrl}\n\n`;
                const invite = await (0, telegramApi_1.createSingleUseInviteLink)(token, bot.protectedChatId, 30 * 60);
                msg += `Join the channel (one-time link, valid 30 min):\n${invite}\n\n⚠️ This link works for you only — it cannot be shared.`;
                await (0, telegramApi_1.sendMessage)(token, payment.telegramUserId, msg);
            }
            catch (err) {
                logger_1.logger.error({ err, reference }, 'Failed to deliver Telegram invite');
            }
            return res.status(200).json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
