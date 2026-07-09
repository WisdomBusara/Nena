"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppBotRunner = void 0;
const nanoid_1 = require("nanoid");
const mongoose_1 = require("mongoose");
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
const WhatsAppBot_1 = require("../models/WhatsAppBot");
const Payment_1 = require("../models/Payment");
const Plan_1 = require("../models/Plan");
const Query_1 = require("../models/Query");
const encryption_1 = require("../utils/encryption");
const paystack_1 = require("./paystack");
const waha_1 = require("./waha");
function fmt(amountMinor, currency) {
    const code = (currency || '').toUpperCase();
    const sym = code === 'KES' ? 'KSh ' : code === 'NGN' ? '₦' : code === 'USD' ? '$' : `${code} `;
    return `${sym}${(amountMinor / 100).toFixed(2)}`;
}
function normaliseKenyanPhone(raw) {
    const d = raw.replace(/\D/g, '');
    if (d.startsWith('254') && d.length === 12)
        return d;
    if (d.startsWith('0') && d.length === 10)
        return `254${d.slice(1)}`;
    if (d.length === 9)
        return `254${d}`;
    return null;
}
function placeholderEmail(phone) {
    return `wa${phone.replace(/\D/g, '')}@vee.pay`;
}
class WhatsAppBotRunner {
    bots = new Map();
    pending = new Map();
    syncTimer = null;
    async start() {
        await this.syncBots();
        this.syncTimer = setInterval(() => {
            this.syncBots().catch((err) => logger_1.logger.error({ err }, 'WA bot sync failed'));
        }, 60_000);
    }
    stop() {
        if (this.syncTimer)
            clearInterval(this.syncTimer);
        this.syncTimer = null;
        this.bots.clear();
    }
    async syncBots() {
        const active = await WhatsAppBot_1.WhatsAppBotModel.find({ isActive: true }).lean();
        this.bots.clear();
        for (const b of active)
            this.bots.set(String(b._id), b);
        logger_1.logger.info({ count: this.bots.size }, 'WhatsApp bots synced');
    }
    getBot(waBotId) {
        return this.bots.get(waBotId) ?? null;
    }
    async handleMessageBySession(sessionName, from, text) {
        const entry = [...this.bots.entries()].find(([, b]) => b.wahaSessionName === sessionName);
        if (!entry) {
            logger_1.logger.warn({ sessionName }, 'No WA bot found for session name');
            return;
        }
        return this.handleMessage(entry[0], from, text);
    }
    async handleMessage(waBotId, from, text) {
        // Only handle DMs — group messages end in @g.us
        if (!from.endsWith('@c.us'))
            return;
        const bot = this.bots.get(waBotId);
        if (!bot)
            return;
        // Strip @c.us to get raw phone number
        const phone = from.replace('@c.us', '');
        const key = `${waBotId}:${phone}`;
        const pending = this.pending.get(key);
        const body = text.trim();
        const apiKey = bot.wahaApiKeyEnc ? (0, encryption_1.decryptString)(bot.wahaApiKeyEnc) : undefined;
        const send = (msg) => (0, waha_1.sendMessage)(bot.wahaUrl, bot.wahaSessionName, from, msg, apiKey);
        if (!pending) {
            const lc = body.toLowerCase();
            if (['hi', 'hello', 'hey', 'start', 'plans', 'subscribe'].some((w) => lc.startsWith(w))) {
                await this.showPlans(bot, waBotId, phone, from, send);
            }
            else {
                await send('👋 Send *hi* to see our video subscription plans!');
            }
            return;
        }
        if (pending.kind === 'awaitPlanSelection') {
            const num = parseInt(body, 10);
            if (isNaN(num) || num < 1 || num > pending.planIds.length) {
                await send(`Please reply with a number between 1 and ${pending.planIds.length}.`);
                return;
            }
            const planId = pending.planIds[num - 1];
            const plan = await Plan_1.PlanModel.findById(planId).lean();
            if (!plan || !plan.isActive) {
                await send('That plan is no longer available. Send *hi* to see current plans.');
                return;
            }
            this.pending.set(key, { kind: 'awaitPaymentMethod', waBotId, planId });
            await send(`You selected *${plan.name}* — ${fmt(plan.amountKobo, plan.currency)}.\n\nHow would you like to pay?\n\n*1.* 📱 M-Pesa\n*2.* 💳 Card / Bank\n\nReply *1* or *2*:`);
            return;
        }
        if (pending.kind === 'awaitPaymentMethod') {
            const choice = body;
            if (choice === '1' || /mpesa/i.test(choice)) {
                this.pending.set(key, { kind: 'awaitPhone', waBotId, planId: pending.planId });
                await send('Enter your Kenyan mobile number (e.g. 0712345678 or +254712345678):');
            }
            else if (choice === '2' || /card|bank/i.test(choice)) {
                this.pending.delete(key);
                await this.startCardFlow(bot, waBotId, pending.planId, phone, from, send);
            }
            else {
                await send('Please reply *1* for M-Pesa or *2* for Card/Bank.');
            }
            return;
        }
        if (pending.kind === 'awaitPhone') {
            const normalized = normaliseKenyanPhone(body);
            if (!normalized) {
                await send('That doesn\'t look like a valid Kenyan number. Try again (e.g. 0712345678):');
                return;
            }
            this.pending.delete(key);
            await this.startMpesaFlow(bot, waBotId, pending.planId, phone, from, normalized, send);
            return;
        }
        if (pending.kind === 'awaitSupport') {
            if (body.length < 5) {
                await send('Please add more detail to your message.');
                return;
            }
            await Query_1.QueryModel.create({ botId: null, telegramUserId: null, text: `[WhatsApp:${phone}] ${body}`, status: 'open' });
            this.pending.delete(key);
            await send('✅ Got it! Support will reach out soon.');
            return;
        }
    }
    async showPlans(bot, waBotId, phone, from, send) {
        const plans = await Plan_1.PlanModel.find({ isActive: true }).sort({ amountKobo: 1 }).lean();
        if (plans.length === 0) {
            await send('No plans available right now. Check back soon!');
            return;
        }
        let msg = '🎬 *Choose a subscription plan:*\n\n';
        plans.forEach((p, i) => {
            const desc = p.description ? ` — ${p.description}` : '';
            msg += `*${i + 1}.* ${p.name} (${fmt(p.amountKobo, p.currency)})${desc}\n`;
        });
        msg += '\nReply with the plan number to subscribe.';
        this.pending.set(`${waBotId}:${phone}`, {
            kind: 'awaitPlanSelection',
            waBotId,
            planIds: plans.map((p) => String(p._id))
        });
        await send(msg);
    }
    async startCardFlow(bot, waBotId, planId, phone, from, send) {
        const plan = await Plan_1.PlanModel.findById(planId).lean();
        if (!plan || !plan.isActive) {
            await send('That plan is no longer available. Send *hi* to see current plans.');
            return;
        }
        const email = placeholderEmail(phone);
        const reference = `vee_wa_${waBotId}_${phone}_${(0, nanoid_1.nanoid)(8)}`;
        const callbackUrl = env_1.env.PAYSTACK_CALLBACK_BASE_URL
            ? `${env_1.env.PAYSTACK_CALLBACK_BASE_URL.replace(/\/$/, '')}/paystack/callback`
            : undefined;
        const { authorizationUrl } = await (0, paystack_1.initializeTransaction)({
            amountKobo: plan.amountKobo,
            email,
            reference,
            currency: plan.currency,
            callbackUrl,
            metadata: { platform: 'whatsapp', waBotId, planId, whatsappPhone: phone }
        });
        await Payment_1.PaymentModel.create({
            reference,
            botId: new mongoose_1.Types.ObjectId('000000000000000000000000'), // placeholder
            planId: plan._id,
            telegramUserId: 0,
            email,
            amountKobo: plan.amountKobo,
            currency: plan.currency,
            authorizationUrl,
            status: 'initialized',
            platform: 'whatsapp',
            waBotId: bot._id,
            whatsappPhone: phone
        });
        await send(`💳 Click the link below to pay *${fmt(plan.amountKobo, plan.currency)}* for *${plan.name}*:\n\n${authorizationUrl}\n\nYou'll be added to the group automatically after payment! ✅`);
    }
    async startMpesaFlow(bot, waBotId, planId, phone, from, mpesaPhone, send) {
        const plan = await Plan_1.PlanModel.findById(planId).lean();
        if (!plan || !plan.isActive) {
            await send('That plan is no longer available. Send *hi* to see current plans.');
            return;
        }
        const email = placeholderEmail(phone);
        const reference = `vee_wa_${waBotId}_${phone}_${(0, nanoid_1.nanoid)(8)}`;
        await send(`📲 Sending M-Pesa prompt to +${mpesaPhone}…`);
        try {
            await (0, paystack_1.chargeMpesa)({
                amountKobo: plan.amountKobo,
                email,
                phone: `+${mpesaPhone}`,
                reference,
                metadata: { platform: 'whatsapp', waBotId, planId, whatsappPhone: phone }
            });
        }
        catch (err) {
            logger_1.logger.error({ err, phone: mpesaPhone }, 'WA M-Pesa charge failed');
            await send('❌ Could not send M-Pesa prompt. Please check your number and try again. Send *hi* to restart.');
            return;
        }
        await Payment_1.PaymentModel.create({
            reference,
            botId: new mongoose_1.Types.ObjectId('000000000000000000000000'),
            planId: plan._id,
            telegramUserId: 0,
            email,
            amountKobo: plan.amountKobo,
            currency: 'KES',
            status: 'initialized',
            platform: 'whatsapp',
            waBotId: bot._id,
            whatsappPhone: phone
        });
        await send(`📱 Check your phone! Enter your M-Pesa PIN to pay *${fmt(plan.amountKobo, 'KES')}* for *${plan.name}*.\n\nYou'll be added to the group automatically once payment is confirmed! ✅`);
    }
}
exports.WhatsAppBotRunner = WhatsAppBotRunner;
