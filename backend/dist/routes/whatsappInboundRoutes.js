"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappHubRouter = whatsappHubRouter;
exports.whatsappInboundRouter = whatsappInboundRouter;
const express_1 = require("express");
const logger_1 = require("../config/logger");
const WhatsAppBot_1 = require("../models/WhatsAppBot");
function extractMessage(body) {
    const event = body?.event;
    if (event !== 'message' && event !== 'message.any')
        return null;
    const payload = body?.payload;
    if (!payload || payload.fromMe === true)
        return null;
    const from = String(payload.from ?? '');
    const text = String(payload.body ?? '');
    if (!from || !text)
        return null;
    return { session: String(body?.session ?? ''), from, text };
}
/** Global WAHA webhook receiver — set WHATSAPP_HOOK_URL to https://vee-backend.fly.dev/whatsapp/hub */
function whatsappHubRouter(runner) {
    const router = (0, express_1.Router)();
    router.post('/', async (req, res) => {
        logger_1.logger.debug({ event: req.body?.event, session: req.body?.session }, 'WA hub webhook');
        const msg = extractMessage(req.body);
        if (!msg)
            return res.status(200).json({ ok: true });
        runner.handleMessageBySession(msg.session, msg.from, msg.text).catch((err) => logger_1.logger.error({ err, session: msg.session, from: msg.from }, 'WA hub handler failed'));
        return res.status(200).json({ ok: true });
    });
    return router;
}
/** Per-bot webhook (legacy / manual config) */
function whatsappInboundRouter(runner) {
    const router = (0, express_1.Router)();
    router.post('/:botId/:secret', async (req, res, next) => {
        try {
            const { botId, secret } = req.params;
            const bot = await WhatsAppBot_1.WhatsAppBotModel.findById(botId).lean();
            if (!bot || bot.webhookSecret !== secret)
                return res.status(401).end();
            const msg = extractMessage(req.body);
            if (!msg)
                return res.status(200).json({ ok: true });
            runner.handleMessage(botId, msg.from, msg.text).catch((err) => logger_1.logger.error({ err, botId, from: msg.from }, 'WA inbound handler failed'));
            return res.status(200).json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
