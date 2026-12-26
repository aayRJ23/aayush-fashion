// Pure OTP hashing & verification helpers (shared by server routes & unit tests)
const crypto = require("crypto");

const OTP_LENGTH = 6;
const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
const OTP_COOLDOWN_SECONDS = 60; // 60s resend cooldown
const OTP_MAX_ATTEMPTS = 5;

function getOtpSecret() {
  return process.env.JWT_SECRET || "aayush-fashion-otp-hmac-secret";
}

function generateOtpCode() {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH);
  return String(crypto.randomInt(min, max));
}

function hashOtpCode(email, code, secret = getOtpSecret()) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedCode = String(code || "").trim();
  return crypto
    .createHmac("sha256", secret)
    .update(`${normalizedEmail}:${normalizedCode}`)
    .digest("hex");
}

function verifyOtpHash(email, code, storedHash, secret = getOtpSecret()) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const candidate = hashOtpCode(email, code, secret);
  const bufA = Buffer.from(candidate, "hex");
  const bufB = Buffer.from(storedHash, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  OTP_LENGTH,
  OTP_TTL_SECONDS,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  hashOtpCode,
  verifyOtpHash
};
