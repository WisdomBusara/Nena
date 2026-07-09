"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeTransaction = initializeTransaction;
exports.chargeMpesa = chargeMpesa;
exports.verifyTransaction = verifyTransaction;
const axios_1 = __importDefault(require("axios"));
const env_1 = require("../config/env");
const paystack = axios_1.default.create({
    baseURL: 'https://api.paystack.co',
    timeout: 15_000,
    headers: {
        Authorization: `Bearer ${env_1.env.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json'
    }
});
async function initializeTransaction(params) {
    const body = {
        amount: params.amountKobo,
        email: params.email,
        reference: params.reference
    };
    if (params.callbackUrl)
        body.callback_url = params.callbackUrl;
    if (params.currency)
        body.currency = params.currency;
    if (params.metadata)
        body.metadata = params.metadata;
    const resp = await paystack.post('/transaction/initialize', body);
    const data = resp.data;
    if (!data?.status || !data?.data?.authorization_url) {
        throw Object.assign(new Error('Paystack initialize failed'), { status: 502 });
    }
    return { authorizationUrl: String(data.data.authorization_url), reference: String(data.data.reference) };
}
async function chargeMpesa(params) {
    const body = {
        amount: params.amountKobo,
        email: params.email,
        currency: 'KES',
        reference: params.reference,
        mobile_money: {
            phone: params.phone,
            provider: 'mpesa'
        }
    };
    if (params.metadata)
        body.metadata = params.metadata;
    const resp = await paystack.post('/charge', body);
    const data = resp.data;
    if (!data?.status)
        throw Object.assign(new Error('Paystack M-Pesa charge failed'), { status: 502 });
    return {
        chargeStatus: String(data.data?.status ?? ''),
        reference: String(data.data?.reference ?? params.reference)
    };
}
async function verifyTransaction(reference) {
    const resp = await paystack.get(`/transaction/verify/${encodeURIComponent(reference)}`);
    const data = resp.data;
    if (!data?.status || !data?.data)
        throw Object.assign(new Error('Paystack verify failed'), { status: 502 });
    return {
        status: String(data.data.status),
        amountKobo: Number(data.data.amount ?? 0),
        currency: String(data.data.currency ?? 'NGN'),
        customerEmail: data.data.customer?.email ? String(data.data.customer.email) : undefined
    };
}
