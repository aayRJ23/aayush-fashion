// Security headers, sliding-window rate limiting, sanitization, and runtime validation

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

function stripDangerousKeys(value, depth = 0) {
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => stripDangerousKeys(v, depth + 1));
  const clean = {};
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith("$")) continue;
    clean[key] = stripDangerousKeys(value[key], depth + 1);
  }
  return clean;
}

function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = stripDangerousKeys(req.body);
  }
  next();
}

function createRateLimiter({ windowMs = 60_000, max = 60, message = "Too many requests. Please slow down." } = {}) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of buckets.entries()) {
      const alive = timestamps.filter((ts) => now - ts < windowMs);
      if (alive.length === 0) buckets.delete(key);
      else buckets.set(key, alive);
    }
  }, Math.max(windowMs, 30_000));
  if (typeof cleanup.unref === "function") cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const ip =
      String(req.headers?.["x-forwarded-for"] || "")
        .split(",")[0]
        .trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      "local";
    const key = `${ip}:${req.baseUrl || ""}${req.path || ""}`;
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);

    const remaining = Math.max(0, max - recent.length);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, remaining - 1)));

    if (recent.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ error: message, retryAfterSeconds: retryAfter });
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(val) {
  const clean = String(val || "").trim().toLowerCase();
  return EMAIL_RE.test(clean) && clean.length <= 160 ? clean : null;
}

function validateAlertInput(body = {}) {
  const email = validateEmail(body.email);
  const productCode = String(body.productCode || "").trim();
  const alertType = body.alertType === "price_drop" ? "price_drop" : body.alertType === "back_in_stock" ? "back_in_stock" : null;
  if (!email) return { error: "Please enter a valid email address." };
  if (!productCode || productCode.length > 40) return { error: "Valid product code is required." };
  if (!alertType) return { error: "Alert type must be back_in_stock or price_drop." };
  let targetPrice = null;
  if (alertType === "price_drop" && body.targetPrice !== undefined && body.targetPrice !== null && body.targetPrice !== "") {
    const parsed = Math.floor(Number(body.targetPrice));
    if (!Number.isFinite(parsed) || parsed < 1) return { error: "Target price must be a positive number." };
    targetPrice = parsed;
  }
  return { data: { email, productCode, alertType, targetPrice } };
}

function validateSizeRecommendInput(body = {}) {
  const heightCm = Number(body.heightCm);
  const weightKg = Number(body.weightKg);
  const fit = ["slim", "regular", "relaxed", "oversized"].includes(String(body.fit || "").toLowerCase())
    ? String(body.fit).toLowerCase()
    : "regular";
  const category = String(body.category || "Men").trim();
  if (!Number.isFinite(heightCm) || heightCm < 110 || heightCm > 230) {
    return { error: "Height must be between 110 cm and 230 cm." };
  }
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 180) {
    return { error: "Weight must be between 25 kg and 180 kg." };
  }
  return { data: { heightCm, weightKg, fit, category } };
}

module.exports = {
  securityHeaders,
  sanitizeBody,
  stripDangerousKeys,
  createRateLimiter,
  validateEmail,
  validateAlertInput,
  validateSizeRecommendInput
};
