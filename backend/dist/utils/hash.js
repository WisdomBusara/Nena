"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sha256Base64 = sha256Base64;
const crypto_1 = __importDefault(require("crypto"));
function sha256Base64(input) {
    return crypto_1.default.createHash('sha256').update(input).digest('base64');
}
