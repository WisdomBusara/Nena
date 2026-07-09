import { z } from 'zod';

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return defaultValue;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),

  MONGO_URI: z.string().min(1),

  CORS_ORIGIN: z.string().min(1),
  COOKIE_SECURE: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['LAX', 'STRICT', 'NONE']).default('LAX'),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().default('wraith-backend'),

  ENCRYPTION_KEY_BASE64: z.string().min(8),

  INITIAL_ADMIN_EMAIL: z.string().email(),
  INITIAL_ADMIN_PASSWORD: z.string().min(12),

  PAYSTACK_SECRET_KEY: z.string().min(1),
  PAYSTACK_CALLBACK_BASE_URL: z.string().url().optional(),

  TELEGRAM_MODE: z.enum(['polling', 'webhook']).default('polling'),
  TELEGRAM_WEBHOOK_BASE_URL: z.string().url().optional(),
  NGROK_API_URL: z.string().url().optional(),
  NGROK_TUNNEL_NAME: z.string().min(1).optional(),

  WAHA_DEFAULT_API_KEY: z.string().optional(),

  // Hugging Face — job categorization (premium). Unset = feature disabled.
  HF_TOKEN: z.string().optional(),
  HF_MODEL: z.string().optional(),
  // Preferred: your Space running the summarize+classify pipeline
  HF_SPACE_URL: z.string().url().optional(),

  // Daily job report — scheduler disabled if JOB_REPORT_GROUP_JID is unset
  JOB_REPORT_GROUP_JID:    z.string().optional(),
  JOB_REPORT_WAHA_URL:     z.string().url().optional(),
  JOB_REPORT_WAHA_SESSION: z.string().optional()
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  COOKIE_SECURE: parseBool(parsed.COOKIE_SECURE, parsed.NODE_ENV === 'production'),
  NGROK_API_URL: parsed.NGROK_API_URL ?? 'http://127.0.0.1:4040'
} as const;
