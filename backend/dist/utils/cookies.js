"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CSRF_COOKIE = exports.REFRESH_COOKIE = exports.ACCESS_COOKIE = void 0;
exports.setAuthCookies = setAuthCookies;
exports.clearAuthCookies = clearAuthCookies;
const env_1 = require("../config/env");
exports.ACCESS_COOKIE = 'vee_access';
exports.REFRESH_COOKIE = 'vee_refresh';
exports.CSRF_COOKIE = 'vee_csrf';
function sameSite() {
    switch (env_1.env.COOKIE_SAMESITE) {
        case 'STRICT': return 'strict';
        case 'NONE': return 'none';
        default: return 'lax';
    }
}
function setAuthCookies(res, opts) {
    const common = { secure: env_1.env.COOKIE_SECURE, sameSite: sameSite(), path: '/', domain: undefined };
    res.cookie(exports.ACCESS_COOKIE, opts.accessToken, { ...common, httpOnly: true, maxAge: 15 * 60 * 1000 });
    res.cookie(exports.REFRESH_COOKIE, opts.refreshToken, { ...common, httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.cookie(exports.CSRF_COOKIE, opts.csrfToken, { ...common, httpOnly: false, maxAge: 7 * 24 * 60 * 60 * 1000 });
}
function clearAuthCookies(res) {
    const common = { secure: env_1.env.COOKIE_SECURE, sameSite: sameSite(), path: '/' };
    res.clearCookie(exports.ACCESS_COOKIE, { ...common, httpOnly: true });
    res.clearCookie(exports.REFRESH_COOKIE, { ...common, httpOnly: true });
    res.clearCookie(exports.CSRF_COOKIE, { ...common, httpOnly: false });
}
