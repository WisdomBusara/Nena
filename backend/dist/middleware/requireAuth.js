"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
const cookies_1 = require("../utils/cookies");
const jwt_1 = require("../utils/jwt");
function requireAuth() {
    return async (req, res, next) => {
        try {
            const token = String(req.cookies?.[cookies_1.ACCESS_COOKIE] ?? '');
            if (!token)
                return res.status(401).json({ error: 'Unauthorized' });
            const payload = await (0, jwt_1.verifyAccessToken)(token);
            req.auth = { userId: payload.sub, sessionId: payload.sid };
            return next();
        }
        catch {
            return next(Object.assign(new Error('Unauthorized'), { status: 401 }));
        }
    };
}
