"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = errorHandler;
const logger_1 = require("../config/logger");
function errorHandler() {
    const handler = (err, _req, res, _next) => {
        logger_1.logger.error({ err }, 'Unhandled error');
        const status = typeof err?.status === 'number' ? err.status : 500;
        const message = status >= 500 ? 'Internal server error' : String(err?.message ?? 'Request failed');
        res.status(status).json({ error: message });
    };
    return handler;
}
