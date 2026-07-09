"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.phoneToJid = phoneToJid;
exports.sendMessage = sendMessage;
exports.addToGroup = addToGroup;
exports.removeFromGroup = removeFromGroup;
exports.getSessionStatus = getSessionStatus;
exports.startSession = startSession;
exports.configureWebhook = configureWebhook;
exports.getQR = getQR;
const axios_1 = __importDefault(require("axios"));
const env_1 = require("../config/env");
function client(wahaUrl, apiKey) {
    const key = apiKey ?? env_1.env.WAHA_DEFAULT_API_KEY;
    return axios_1.default.create({
        baseURL: wahaUrl.replace(/\/$/, ''),
        timeout: 15_000,
        headers: key ? { 'X-Api-Key': key } : {}
    });
}
function phoneToJid(phone) {
    return `${phone.replace(/\D/g, '')}@c.us`;
}
async function sendMessage(wahaUrl, session, chatId, text, apiKey) {
    await client(wahaUrl, apiKey).post('/api/sendText', { session, chatId, text });
}
async function addToGroup(wahaUrl, session, groupId, phone, apiKey) {
    await client(wahaUrl, apiKey).put(`/api/${encodeURIComponent(session)}/groups/${encodeURIComponent(groupId)}/participants`, { action: 'add', participants: [phoneToJid(phone)] });
}
async function removeFromGroup(wahaUrl, session, groupId, phone, apiKey) {
    await client(wahaUrl, apiKey).put(`/api/${encodeURIComponent(session)}/groups/${encodeURIComponent(groupId)}/participants`, { action: 'remove', participants: [phoneToJid(phone)] });
}
async function getSessionStatus(wahaUrl, session, apiKey) {
    try {
        const resp = await client(wahaUrl, apiKey).get(`/api/sessions/${encodeURIComponent(session)}`);
        return { status: String(resp.data?.status ?? 'STOPPED') };
    }
    catch {
        return { status: 'STOPPED' };
    }
}
async function startSession(wahaUrl, session, apiKey) {
    const c = client(wahaUrl, apiKey);
    // Delete any existing session (handles FAILED/STOPPED state cleanly)
    try {
        await c.delete(`/api/sessions/${encodeURIComponent(session)}`);
    }
    catch { /* ok if not found */ }
    // Create fresh session with start:true — GOWS/WEBJS will generate a new QR
    await c.post('/api/sessions', { name: session, start: true });
}
async function configureWebhook(wahaUrl, session, webhookUrl, apiKey) {
    const c = client(wahaUrl, apiKey);
    // Try the sessions config endpoint (WAHA v2+)
    try {
        await c.put(`/api/sessions/${encodeURIComponent(session)}/config`, {
            webhooks: [{ url: webhookUrl, events: ['message', 'message.any'] }]
        });
        return;
    }
    catch { /* fall through to legacy endpoint */ }
    // Fallback for older WAHA builds
    await c.put(`/api/${encodeURIComponent(session)}/config/webhooks`, {
        url: webhookUrl,
        events: ['message', 'message.any']
    });
}
async function getQR(wahaUrl, session, apiKey) {
    // GOWS engine returns PNG directly; WEBJS accepts format=image. Try both.
    const resp = await client(wahaUrl, apiKey).get(`/api/${encodeURIComponent(session)}/auth/qr`, { responseType: 'arraybuffer' });
    return `data:image/png;base64,${Buffer.from(resp.data).toString('base64')}`;
}
