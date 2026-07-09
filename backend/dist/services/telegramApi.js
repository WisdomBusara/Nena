"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMessage = sendMessage;
exports.createSingleUseInviteLink = createSingleUseInviteLink;
exports.unbanIfBanned = unbanIfBanned;
exports.kickChatMember = kickChatMember;
const axios_1 = __importDefault(require("axios"));
const TELEGRAM_API_BASE = 'https://api.telegram.org';
function botUrl(token, method) {
    return `${TELEGRAM_API_BASE}/bot${token}/${method}`;
}
async function sendMessage(token, chatId, text, extra) {
    await axios_1.default.post(botUrl(token, 'sendMessage'), { chat_id: chatId, text, ...extra }, { timeout: 10_000 });
}
/**
 * Creates a single-use invite link (member_limit: 1).
 * Once one person uses it, the link is consumed and cannot be reused.
 */
async function createSingleUseInviteLink(token, chatId, expireSeconds) {
    const expireDate = Math.floor(Date.now() / 1000) + expireSeconds;
    const resp = await axios_1.default.post(botUrl(token, 'createChatInviteLink'), {
        chat_id: chatId,
        member_limit: 1,
        expire_date: expireDate
    }, { timeout: 10_000 });
    const link = resp.data?.result?.invite_link;
    if (!link)
        throw Object.assign(new Error('Failed to create invite link'), { status: 502 });
    return String(link);
}
async function unbanIfBanned(token, chatId, userId) {
    try {
        await axios_1.default.post(botUrl(token, 'unbanChatMember'), { chat_id: chatId, user_id: userId, only_if_banned: true }, { timeout: 10_000 });
    }
    catch {
        // Ignore — user may not have been banned
    }
}
async function kickChatMember(token, chatId, userId) {
    await axios_1.default.post(botUrl(token, 'banChatMember'), { chat_id: chatId, user_id: userId, revoke_messages: false }, { timeout: 10_000 });
}
