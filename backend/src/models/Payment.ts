import { Schema, model, type InferSchemaType } from 'mongoose';

const paymentSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    telegramUserId: { type: Number, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    amountKobo: { type: Number, required: true },
    currency: { type: String, required: true, default: 'NGN' },
    authorizationUrl: { type: String, required: false },
    status: { type: String, required: true, enum: ['initialized', 'paid', 'failed'], default: 'initialized' },
    platform: { type: String, required: true, enum: ['telegram', 'whatsapp'], default: 'telegram' },
    vertical: { type: String, required: false, enum: ['jobs', 'tenders'], default: 'jobs' },
    waBotId: { type: Schema.Types.ObjectId, ref: 'WhatsAppBot', required: false },
    whatsappPhone: { type: String, required: false },
    whatsappChatId: { type: String, required: false } // full JID e.g. 254712345678@c.us or LID@lid
  },
  { timestamps: true }
);

export type Payment = InferSchemaType<typeof paymentSchema>;
export const PaymentModel = model('Payment', paymentSchema);
