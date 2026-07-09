"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const helmet_1 = __importDefault(require("helmet"));
const pino_http_1 = __importDefault(require("pino-http"));
const env_1 = require("./config/env");
const logger_1 = require("./config/logger");
const errorHandler_1 = require("./middleware/errorHandler");
const authRoutes_1 = require("./routes/authRoutes");
const adminRoutes_1 = require("./routes/adminRoutes");
const paystackWebhookRoutes_1 = require("./routes/paystackWebhookRoutes");
const telegramWebhookRoutes_1 = require("./routes/telegramWebhookRoutes");
const whatsappInboundRoutes_1 = require("./routes/whatsappInboundRoutes");
function createApp(deps) {
    const app = (0, express_1.default)();
    app.set('trust proxy', 1);
    app.use((0, pino_http_1.default)({ logger: logger_1.logger, customLogLevel: (req, res, err) => { if (res.statusCode >= 500 || err)
            return 'error'; if (res.statusCode >= 400)
            return 'warn'; return 'info'; } }));
    app.use((0, helmet_1.default)({ crossOriginResourcePolicy: { policy: 'same-site' } }));
    app.use((0, cors_1.default)({ origin: env_1.env.CORS_ORIGIN, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'] }));
    app.use((0, express_rate_limit_1.default)({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }));
    app.get('/health', (_req, res) => res.status(200).json({ ok: true }));
    // Paystack payment callback page
    app.get('/paystack/callback', (_req, res) => {
        res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Payment Complete</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0d0d0d; color: #fff; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
.card { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 16px; padding: 40px 32px; max-width: 400px; width: 100%; text-align: center; }
.icon { font-size: 48px; margin-bottom: 16px; }
h1 { font-size: 24px; font-weight: 700; margin-bottom: 8px; }
p { color: #888; line-height: 1.6; }
.accent { color: #22c55e; }
</style>
</head>
<body>
<div class="card">
<div class="icon">&#x2705;</div>
<h1>Payment <span class="accent">Received!</span></h1>
<p>Go back to your chat &mdash; your access will be confirmed in a few seconds.</p>
</div>
</body>
</html>`);
    });
    app.use((0, cookie_parser_1.default)());
    app.use('/webhooks/paystack', (0, paystackWebhookRoutes_1.paystackWebhookRouter)());
    app.use(express_1.default.json({ limit: '200kb' }));
    app.use('/auth', (0, authRoutes_1.authRouter)());
    app.use('/admin', (0, adminRoutes_1.adminRouter)({ botRunner: deps.botRunner }));
    app.use('/telegram', (0, telegramWebhookRoutes_1.telegramWebhookRouter)(deps.botRunner));
    app.use('/whatsapp/hub', (0, whatsappInboundRoutes_1.whatsappHubRouter)(deps.waBotRunner));
    app.use('/whatsapp/inbound', (0, whatsappInboundRoutes_1.whatsappInboundRouter)(deps.waBotRunner));
    app.use((0, errorHandler_1.errorHandler)());
    return app;
}
