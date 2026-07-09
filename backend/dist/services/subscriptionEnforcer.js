"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionEnforcer = void 0;
const logger_1 = require("../config/logger");
const Bot_1 = require("../models/Bot");
const WhatsAppBot_1 = require("../models/WhatsAppBot");
const Subscription_1 = require("../models/Subscription");
const encryption_1 = require("../utils/encryption");
const telegramApi_1 = require("./telegramApi");
const waha_1 = require("./waha");
class SubscriptionEnforcer {
    timer = null;
    running = false;
    start(intervalMs = 60_000) {
        if (this.timer)
            return;
        this.timer = setInterval(() => {
            this.enforceAll().catch((err) => logger_1.logger.error({ err }, 'SubscriptionEnforcer failed'));
        }, intervalMs);
        this.enforceAll().catch((err) => logger_1.logger.error({ err }, 'SubscriptionEnforcer initial run failed'));
        logger_1.logger.info({ intervalMs }, 'SubscriptionEnforcer started');
    }
    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        logger_1.logger.info('SubscriptionEnforcer stopped');
    }
    async enforceAll() {
        if (this.running)
            return;
        this.running = true;
        try {
            const now = new Date();
            const expired = await Subscription_1.SubscriptionModel.find({ status: 'active', endsAt: { $lte: now } }).limit(200).lean();
            if (expired.length === 0)
                return;
            logger_1.logger.info({ count: expired.length }, 'Processing expired subscriptions');
            const expiredIds = expired.map((s) => s._id);
            await Subscription_1.SubscriptionModel.updateMany({ _id: { $in: expiredIds } }, { $set: { status: 'expired' } });
            for (const sub of expired) {
                try {
                    const platform = sub.platform ?? 'telegram';
                    if (platform === 'whatsapp') {
                        await this.revokeWhatsApp(sub, now);
                    }
                    else {
                        await this.revokeTelegram(sub, now);
                    }
                }
                catch (err) {
                    const errMsg = String(err?.message ?? err);
                    await Subscription_1.SubscriptionModel.updateOne({ _id: sub._id }, { $inc: { revokeAttempts: 1 }, $set: { lastRevokeError: errMsg } });
                    logger_1.logger.warn({ err, sub: sub._id }, 'Failed to revoke expired subscription');
                }
            }
        }
        finally {
            this.running = false;
        }
    }
    async revokeTelegram(sub, now) {
        const bot = await Bot_1.BotModel.findById(sub.botId).lean();
        if (!bot || !bot.isActive)
            return;
        const stillActive = await Subscription_1.SubscriptionModel.exists({
            platform: { $ne: 'whatsapp' }, botId: sub.botId,
            telegramUserId: sub.telegramUserId, status: 'active', endsAt: { $gt: now }
        });
        if (stillActive)
            return;
        const token = (0, encryption_1.decryptString)(bot.tokenEnc);
        await (0, telegramApi_1.kickChatMember)(token, bot.protectedChatId, sub.telegramUserId);
        logger_1.logger.info({ botId: String(sub.botId), telegramUserId: sub.telegramUserId }, 'Kicked expired Telegram subscriber');
    }
    async revokeWhatsApp(sub, now) {
        const waBot = await WhatsAppBot_1.WhatsAppBotModel.findById(sub.waBotId).lean();
        if (!waBot || !waBot.isActive)
            return;
        const phone = String(sub.whatsappPhone ?? '');
        if (!phone)
            return;
        const stillActive = await Subscription_1.SubscriptionModel.exists({
            platform: 'whatsapp', waBotId: sub.waBotId,
            whatsappPhone: phone, status: 'active', endsAt: { $gt: now }
        });
        if (stillActive)
            return;
        const apiKey = waBot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(waBot.wahaApiKeyEnc) : undefined;
        await (0, waha_1.removeFromGroup)(waBot.wahaUrl, waBot.wahaSessionName, waBot.groupId, phone, apiKey);
        logger_1.logger.info({ waBotId: String(sub.waBotId), phone }, 'Removed expired WhatsApp subscriber from group');
    }
}
exports.SubscriptionEnforcer = SubscriptionEnforcer;
