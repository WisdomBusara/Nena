"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const zod_1 = require("zod");
function parseBool(value, defaultValue) {
    if (value === undefined)
        return defaultValue;
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes')
        return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no')
        return false;
    return defaultValue;
}
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'test', 'production']).default('development'),
    PORT: zod_1.z.coerce.number().int().positive().default(8080),
    MONGO_URI: zod_1.z.string().min(1),
    CORS_ORIGIN: zod_1.z.string().min(1),
    COOKIE_SECURE: zod_1.z.string().optional(),
    COOKIE_SAMESITE: zod_1.z.enum(['LAX', 'STRICT', 'NONE']).default('LAX'),
    JWT_ACCESS_SECRET: zod_1.z.string().min(32),
    JWT_REFRESH_SECRET: zod_1.z.string().min(32),
    JWT_ISSUER: zod_1.z.string().default('vee-backend'),
    ENCRYPTION_KEY_BASE64: zod_1.z.string().min(8),
    INITIAL_ADMIN_EMAIL: zod_1.z.string().email(),
    INITIAL_ADMIN_PASSWORD: zod_1.z.string().min(12),
    PAYSTACK_SECRET_KEY: zod_1.z.string().min(1),
    PAYSTACK_CALLBACK_BASE_URL: zod_1.z.string().url().optional(),
    TELEGRAM_MODE: zod_1.z.enum(['polling', 'webhook']).default('polling'),
    TELEGRAM_WEBHOOK_BASE_URL: zod_1.z.string().url().optional(),
    NGROK_API_URL: zod_1.z.string().url().optional(),
    NGROK_TUNNEL_NAME: zod_1.z.string().min(1).optional(),
    WAHA_DEFAULT_API_KEY: zod_1.z.string().optional()
});
const parsed = envSchema.parse(process.env);
exports.env = {
    ...parsed,
    COOKIE_SECURE: parseBool(parsed.COOKIE_SECURE, parsed.NODE_ENV === 'production'),
    NGROK_API_URL: parsed.NGROK_API_URL ?? 'http://127.0.0.1:4040'
};
