"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireCsrf = requireCsrf;
const cookies_1 = require("../utils/cookies");
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
function requireCsrf() {
    return (req, res, next) => {
        if (SAFE_METHODS.has(req.method))
            return next();
        const csrfCookie = String(req.cookies?.[cookies_1.CSRF_COOKIE] ?? '');
        const csrfHeader = String(req.header('x-csrf-token') ?? '');
        if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
            return res.status(403).json({ error: 'CSRF validation failed' });
        }
        return next();
    };
}
