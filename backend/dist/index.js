"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const env_1 = require("./config/env");
const logger_1 = require("./config/logger");
const mongo_1 = require("./db/mongo");
const app_1 = require("./app");
const bootstrap_1 = require("./services/bootstrap");
const botRunner_1 = require("./services/botRunner");
const whatsappBotRunner_1 = require("./services/whatsappBotRunner");
const subscriptionEnforcer_1 = require("./services/subscriptionEnforcer");
async function main() {
    await (0, mongo_1.connectMongo)();
    await (0, bootstrap_1.bootstrap)();
    const botRunner = new botRunner_1.BotRunner();
    await botRunner.start();
    const waBotRunner = new whatsappBotRunner_1.WhatsAppBotRunner();
    await waBotRunner.start();
    const enforcer = new subscriptionEnforcer_1.SubscriptionEnforcer();
    enforcer.start(60_000); // check every 60 seconds
    const app = (0, app_1.createApp)({ botRunner, waBotRunner });
    const server = app.listen(env_1.env.PORT, '0.0.0.0', () => {
        logger_1.logger.info({ port: env_1.env.PORT, env: env_1.env.NODE_ENV }, 'Server listening');
    });
    const shutdown = async (signal) => {
        logger_1.logger.info({ signal }, 'Shutting down...');
        botRunner.stop();
        waBotRunner.stop();
        enforcer.stop();
        server.close(() => {
            logger_1.logger.info('HTTP server closed');
            process.exit(0);
        });
        setTimeout(() => {
            logger_1.logger.warn('Forced exit after timeout');
            process.exit(1);
        }, 10_000);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}
main().catch((err) => {
    console.error('Fatal startup error', err);
    process.exit(1);
});
