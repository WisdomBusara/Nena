"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAccessToken = signAccessToken;
exports.signRefreshToken = signRefreshToken;
exports.verifyAccessToken = verifyAccessToken;
exports.verifyRefreshToken = verifyRefreshToken;
const jose_1 = require("jose");
const env_1 = require("../config/env");
const encoder = new TextEncoder();
const accessSecret = encoder.encode(env_1.env.JWT_ACCESS_SECRET);
const refreshSecret = encoder.encode(env_1.env.JWT_REFRESH_SECRET);
const AUDIENCE = 'admin';
async function signAccessToken(payload) {
    return new jose_1.SignJWT({ sid: payload.sid, typ: payload.typ })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(payload.sub)
        .setIssuer(env_1.env.JWT_ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(accessSecret);
}
async function signRefreshToken(payload) {
    return new jose_1.SignJWT({ sid: payload.sid, typ: payload.typ, jti: payload.jti })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(payload.sub)
        .setIssuer(env_1.env.JWT_ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(refreshSecret);
}
async function verifyAccessToken(token) {
    const { payload } = await (0, jose_1.jwtVerify)(token, accessSecret, { issuer: env_1.env.JWT_ISSUER, audience: AUDIENCE });
    return coerceAccessPayload(payload);
}
async function verifyRefreshToken(token) {
    const { payload } = await (0, jose_1.jwtVerify)(token, refreshSecret, { issuer: env_1.env.JWT_ISSUER, audience: AUDIENCE });
    return coerceRefreshPayload(payload);
}
function coerceAccessPayload(payload) {
    const sub = String(payload.sub ?? '');
    const sid = String(payload.sid ?? '');
    const typ = String(payload.typ ?? '');
    if (!sub || !sid || typ !== 'access')
        throw Object.assign(new Error('Invalid access token'), { status: 401 });
    return { sub, sid, typ: 'access' };
}
function coerceRefreshPayload(payload) {
    const sub = String(payload.sub ?? '');
    const sid = String(payload.sid ?? '');
    const typ = String(payload.typ ?? '');
    const jti = String(payload.jti ?? '');
    if (!sub || !sid || !jti || typ !== 'refresh')
        throw Object.assign(new Error('Invalid refresh token'), { status: 401 });
    return { sub, sid, jti, typ: 'refresh' };
}
