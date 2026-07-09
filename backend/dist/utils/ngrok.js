"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNgrokPublicBaseUrl = getNgrokPublicBaseUrl;
const axios_1 = __importDefault(require("axios"));
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
async function getNgrokPublicBaseUrl() {
    const apiBase = String(env_1.env.NGROK_API_URL ?? '').trim();
    if (!apiBase)
        return undefined;
    try {
        const url = `${apiBase.replace(/\/$/, '')}/api/tunnels`;
        const resp = await axios_1.default.get(url, { timeout: 4_000 });
        const tunnels = Array.isArray(resp.data?.tunnels) ? resp.data.tunnels : [];
        if (tunnels.length === 0)
            return undefined;
        let tunnel = env_1.env.NGROK_TUNNEL_NAME ? tunnels.find((t) => t.name === env_1.env.NGROK_TUNNEL_NAME) : undefined;
        if (!tunnel)
            tunnel = tunnels.find((t) => String(t.public_url ?? '').startsWith('https://'));
        if (!tunnel)
            tunnel = tunnels[0];
        const publicUrl = String(tunnel?.public_url ?? '').trim();
        return publicUrl ? publicUrl.replace(/\/$/, '') : undefined;
    }
    catch (err) {
        logger_1.logger.warn({ err }, 'Ngrok API not reachable');
        return undefined;
    }
}
