"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRouter = authRouter;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const express_1 = require("express");
const nanoid_1 = require("nanoid");
const zod_1 = require("zod");
const AdminUser_1 = require("../models/AdminUser");
const RefreshSession_1 = require("../models/RefreshSession");
const requireAuth_1 = require("../middleware/requireAuth");
const cookies_1 = require("../utils/cookies");
const csrf_1 = require("../utils/csrf");
const hash_1 = require("../utils/hash");
const jwt_1 = require("../utils/jwt");
const password_1 = require("../utils/password");
const loginBodySchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1)
});
const loginLimiter = (0, express_rate_limit_1.default)({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
function authRouter() {
    const router = (0, express_1.Router)();
    router.post('/login', loginLimiter, async (req, res, next) => {
        try {
            const body = loginBodySchema.parse(req.body);
            const email = body.email.toLowerCase();
            const user = await AdminUser_1.AdminUserModel.findOne({ email });
            if (!user)
                return res.status(401).json({ error: 'Invalid credentials' });
            if (!user.isActive)
                return res.status(403).json({ error: 'Account is disabled' });
            const now = new Date();
            if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime())
                return res.status(423).json({ error: 'Account temporarily locked' });
            const ok = await (0, password_1.verifyPassword)(user.passwordHash, body.password);
            if (!ok) {
                user.loginFailures += 1;
                if (user.loginFailures >= 5)
                    user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
                await user.save();
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            user.loginFailures = 0;
            user.lockedUntil = undefined;
            user.lastLoginAt = now;
            await user.save();
            const sessionId = (0, nanoid_1.nanoid)(24);
            const refreshJti = (0, nanoid_1.nanoid)(24);
            const accessToken = await (0, jwt_1.signAccessToken)({ sub: String(user._id), sid: sessionId, typ: 'access' });
            const refreshToken = await (0, jwt_1.signRefreshToken)({ sub: String(user._id), sid: sessionId, typ: 'refresh', jti: refreshJti });
            const csrfToken = (0, csrf_1.createCsrfToken)();
            await RefreshSession_1.RefreshSessionModel.create({ userId: user._id, sessionId, refreshTokenHash: (0, hash_1.sha256Base64)(refreshToken), userAgent: String(req.get('user-agent') ?? ''), ip: String(req.ip ?? ''), lastUsedAt: now, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
            (0, cookies_1.setAuthCookies)(res, { accessToken, refreshToken, csrfToken });
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/logout', async (req, res, next) => {
        try {
            const refreshToken = String(req.cookies?.[cookies_1.REFRESH_COOKIE] ?? '');
            if (refreshToken) {
                try {
                    const payload = await (0, jwt_1.verifyRefreshToken)(refreshToken);
                    await RefreshSession_1.RefreshSessionModel.updateOne({ sessionId: payload.sid, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
                }
                catch { }
            }
            (0, cookies_1.clearAuthCookies)(res);
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    router.get('/me', (0, requireAuth_1.requireAuth)(), async (req, res, next) => {
        try {
            const user = await AdminUser_1.AdminUserModel.findById(req.auth.userId).lean();
            if (!user)
                return res.status(401).json({ error: 'Unauthorized' });
            return res.json({ id: String(user._id), email: user.email });
        }
        catch (err) {
            return next(err);
        }
    });
    router.post('/refresh', async (req, res, next) => {
        try {
            const refreshToken = String(req.cookies?.[cookies_1.REFRESH_COOKIE] ?? '');
            if (!refreshToken)
                return res.status(401).json({ error: 'Unauthorized' });
            const payload = await (0, jwt_1.verifyRefreshToken)(refreshToken);
            const session = await RefreshSession_1.RefreshSessionModel.findOne({ sessionId: payload.sid });
            if (!session || session.revokedAt)
                return res.status(401).json({ error: 'Unauthorized' });
            const tokenHash = (0, hash_1.sha256Base64)(refreshToken);
            if (session.refreshTokenHash !== tokenHash) {
                session.revokedAt = new Date();
                await session.save();
                return res.status(401).json({ error: 'Unauthorized' });
            }
            const newJti = (0, nanoid_1.nanoid)(24);
            const newRefreshToken = await (0, jwt_1.signRefreshToken)({ sub: payload.sub, sid: payload.sid, typ: 'refresh', jti: newJti });
            const newAccessToken = await (0, jwt_1.signAccessToken)({ sub: payload.sub, sid: payload.sid, typ: 'access' });
            const newCsrf = (0, csrf_1.createCsrfToken)();
            session.refreshTokenHash = (0, hash_1.sha256Base64)(newRefreshToken);
            session.lastUsedAt = new Date();
            session.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            await session.save();
            (0, cookies_1.setAuthCookies)(res, { accessToken: newAccessToken, refreshToken: newRefreshToken, csrfToken: newCsrf });
            return res.json({ ok: true });
        }
        catch (err) {
            return next(err);
        }
    });
    return router;
}
