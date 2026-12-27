const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const http = require("http");
const cors = require("cors");
const fs = require("fs");
const crypto = require("crypto");
const mongoose = require("mongoose");
const {
  User,
  Product,
  Order,
  Review,
  Newsletter,
  PromoCode,
  PriceStockAlert,
  IdempotencyKey,
  OtpCode,
  AdminAuditLog,
  Notification
} = require("./models");
const {
  connectDB,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  serializeProduct,
  serializeOrder,
  serializeReview
} = require("./config/db");
const { STORE_HERO_SLIDES, STORE_CATEGORIES } = require("./seed/catalog");
const { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, computeOrderTotals } = require("./services/pricing");
const {
  isEmailConfigured,
  getEmailProvider,
  sendOtpEmail,
  sendOrderConfirmationEmail,
  sendProductAlertEmail,
  sendAbandonedCartEmail
} = require("./services/email");
const {
  OTP_TTL_SECONDS,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  hashOtpCode,
  verifyOtpHash
} = require("./services/otp");
const {
  securityHeaders,
  sanitizeBody,
  createRateLimiter,
  validateEmail,
  validateAlertInput,
  validateSizeRecommendInput
} = require("./middleware/security");
const {
  initSocketIO,
  registerSSE,
  broadcastOrderEvent,
  broadcastAdminAlert,
  broadcastCatalogChanged,
  broadcastStockUpdate,
  broadcastReviewCreated,
  broadcastPromosChanged,
  broadcastToUser,
  broadcastNotification,
  broadcastNotificationSync,
  getSSEClientCount
} = require("./services/realtime");
const {
  semanticSearchProducts,
  buildOutfitFromCatalog,
  recommendSize,
  analyzeReviewSentiment,
  runStylistChat,
  analyzeVisualSearch,
  generateAdminCopilot
} = require("./services/ai");

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const PROMO_CODES = {
  AAYUSH20: 0.2,
  WELCOME10: 0.1
};
const ORDER_STATUSES = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];
const SANDBOX_SECRET = crypto
  .createHash("sha256")
  .update(process.env.JWT_SECRET || "aayush-fashion-sandbox-test-key")
  .digest("hex");

function getRazorpayConfig() {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
  const configured = Boolean(keyId && keySecret && keyId.startsWith("rzp_"));
  return {
    configured,
    keyId: configured ? keyId : "rzp_test_sandbox",
    keySecret: configured ? keySecret : SANDBOX_SECRET,
    mode: configured ? (keyId.startsWith("rzp_test_") ? "razorpay-test" : "razorpay-live") : "sandbox-test",
    isTestMode: !configured || keyId.startsWith("rzp_test_")
  };
}

function computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
}

function safeEqualHex(a, b) {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function prepareOrderInput(body, authUser = null, forcedMethod = null) {
  const { items, customer, promoCode } = body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Your bag is empty.", status: 400 };
  }
  const name = String(customer?.name || "").trim();
  const email = String(customer?.email || "").trim().toLowerCase();
  const phone = String(customer?.phone || "").trim();
  const city = String(customer?.city || "").trim();
  const address = String(customer?.address || "").trim();

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !phone || !city || !address) {
    return { error: "Please complete all shipping fields validly.", status: 400 };
  }

  let subtotal = 0;
  const resolvedItems = [];
  for (const raw of items) {
    const prod = await Product.findOne({ code: String(raw.id || "") });
    if (!prod) return { error: "One of the items is no longer available.", status: 400 };
    const qty = Math.min(20, Math.max(1, Math.floor(Number(raw.qty) || 1)));
    if ((prod.stock ?? 0) < qty) {
      return {
        error: `Sorry, only ${prod.stock ?? 0} left in stock for "${prod.name}".`,
        status: 409
      };
    }
    subtotal += prod.price * qty;
    resolvedItems.push({
      prod,
      size: String(raw.size || "One Size").slice(0, 24),
      qty
    });
  }

  const normalizedPromo = String(promoCode || "").trim().toUpperCase();
  let promoRate = PROMO_CODES[normalizedPromo] || 0;
  if (normalizedPromo) {
    const dbPromo = await PromoCode.findOne({ code: normalizedPromo, active: true }).lean();
    if (dbPromo) promoRate = dbPromo.discountPercent / 100;
  }

  // Strictly clamp redeemed reward points to user's actual MongoDB balance (prevents spoofing!)
  let allowedPoints = 0;
  const requestedPoints = Math.max(0, Math.floor(Number(body?.redeemPoints) || 0));
  if (requestedPoints > 0 && authUser?.id && mongoose.Types.ObjectId.isValid(authUser.id)) {
    const userDoc = await User.findById(authUser.id).select("rewardsPoints").lean();
    allowedPoints = Math.min(userDoc?.rewardsPoints || 0, requestedPoints);
  }

  const effectiveMethod = forcedMethod || (body?.paymentMethod === "cod" ? "cod" : "razorpay");
  const totals = computeOrderTotals(
    resolvedItems.map((r) => ({ unitPrice: r.prod.price, qty: r.qty, category: r.prod.category })),
    promoRate,
    allowedPoints,
    effectiveMethod
  );

  return {
    name,
    email,
    phone,
    city,
    address,
    resolvedItems,
    promoCode:
      totals.discountType === "bundle"
        ? "LOOK10"
        : totals.discountType === "promo"
        ? normalizedPromo
        : null,
    discountType: totals.discountType,
    subtotal: totals.subtotal,
    discount: totals.discount,
    pointsRedeemed: totals.pointsRedeemed,
    pointsEarned: totals.pointsEarned,
    shippingFee: totals.shippingFee,
    codFee: totals.codFee,
    total: totals.total,
    orderCode: "AF-" + crypto.randomInt(100000, 999999)
  };
}

async function restoreOrderStock(orderItems) {
  const changes = [];
  for (const item of orderItems || []) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const updated = await Product.findOneAndUpdate(
      { code: item.productId },
      { $inc: { stock: qty } },
      { new: true }
    );
    if (updated) changes.push({ id: updated.code, stock: updated.stock });
  }
  broadcastStockUpdate(changes);
}

async function logAdminAction(req, action, target = "", details = "") {
  try {
    if (!req?.user) return;
    const entry = await AdminAuditLog.create({
      adminId: req.user.id,
      adminEmail: req.user.email,
      adminName: req.user.name,
      action,
      target: String(target || "").slice(0, 120),
      details: String(details || "").slice(0, 260)
    });
    broadcastAdminAlert("audit_logged", {
      log: {
        id: String(entry._id),
        adminEmail: entry.adminEmail,
        adminName: entry.adminName,
        action: entry.action,
        target: entry.target,
        details: entry.details,
        createdAt: entry.createdAt ? new Date(entry.createdAt).toLocaleString("en-IN") : ""
      }
    });
  } catch {
    // never fail primary action due to audit write
  }
}

function serializeNotification(doc, userId = null) {
  if (!doc) return null;
  const uid = userId ? String(userId) : null;
  return {
    id: String(doc._id || doc.id),
    recipientId: doc.recipientId ? String(doc.recipientId) : null,
    recipientRole: doc.recipientRole || "customer",
    type: doc.type || "system",
    title: doc.title,
    message: doc.message,
    linkView: doc.linkView || "home",
    meta: doc.meta || {},
    read: uid ? (doc.readBy || []).includes(uid) : false,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString()
  };
}

async function createNotification({
  recipientId = null,
  recipientRole = "customer",
  type = "system",
  title,
  message,
  linkView = "home",
  meta = {}
}) {
  try {
    if (!title || !message) return null;
    const validRecipient =
      recipientRole === "customer" && recipientId && mongoose.Types.ObjectId.isValid(recipientId)
        ? recipientId
        : null;
    if (recipientRole === "customer" && !validRecipient) return null;

    const doc = await Notification.create({
      recipientId: validRecipient,
      recipientRole,
      type,
      title: String(title).slice(0, 120),
      message: String(message).slice(0, 300),
      linkView,
      meta: meta || {}
    });
    const serialized = serializeNotification(doc);
    broadcastNotification(serialized);
    return serialized;
  } catch {
    // never fail primary business action due to notification write
    return null;
  }
}

async function applyOrderRewards(userId, order) {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return;
  const user = await User.findById(userId);
  if (!user) return;
  if (order.pointsRedeemed > 0) {
    const deduct = Math.min(user.rewardsPoints || 0, order.pointsRedeemed);
    user.rewardsPoints = Math.max(0, (user.rewardsPoints || 0) - deduct);
    user.rewardsHistory.unshift({
      type: "redeem",
      points: deduct,
      orderCode: order.orderCode,
      note: `Redeemed on #${order.orderCode}`
    });
    createNotification({
      recipientId: userId,
      type: "rewards",
      title: "Reward Points Redeemed",
      message: `You saved ₹${deduct.toLocaleString("en-IN")} using ${deduct} reward points on #${order.orderCode}.`,
      linkView: "profile",
      meta: { orderCode: order.orderCode }
    });
  }
  if (order.pointsEarned > 0) {
    user.rewardsPoints = (user.rewardsPoints || 0) + order.pointsEarned;
    user.rewardsHistory.unshift({
      type: "earn",
      points: order.pointsEarned,
      orderCode: order.orderCode,
      note: `5% earned on #${order.orderCode}`
    });
    createNotification({
      recipientId: userId,
      type: "rewards",
      title: `+${order.pointsEarned} Reward Points Earned`,
      message: `You earned ${order.pointsEarned} points from order #${order.orderCode}. Balance: ${user.rewardsPoints} pts.`,
      linkView: "profile",
      meta: { orderCode: order.orderCode }
    });
  }
  user.savedCart = [];
  user.cartUpdatedAt = null;
  if (user.rewardsHistory.length > 30) user.rewardsHistory = user.rewardsHistory.slice(0, 30);
  await user.save();
  broadcastToUser(userId, "rewards:updated", {
    rewardsPoints: user.rewardsPoints,
    rewardsHistory: user.rewardsHistory.slice(0, 12)
  });
}

// Atomic conditional stock decrement with rollback on partial failure
async function decrementOrderStock(orderItems) {
  const decremented = [];
  const changes = [];
  for (const item of orderItems || []) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const updated = await Product.findOneAndUpdate(
      { code: item.productId, stock: { $gte: qty } },
      { $inc: { stock: -qty } },
      { new: true }
    );
    if (!updated) {
      // Roll back previously decremented items so inventory stays consistent
      for (const prev of decremented) {
        await Product.updateOne({ code: prev.code }, { $inc: { stock: prev.qty } });
      }
      return { ok: false, failedProductId: item.productId, failedName: item.name };
    }
    decremented.push({ code: item.productId, qty });
    changes.push({ id: updated.code, stock: updated.stock });
    if (updated.stock === 0) {
      createNotification({
        recipientRole: "admin",
        type: "alert",
        title: "Out of Stock",
        message: `${updated.name} just sold out! Restock soon to avoid missed orders.`,
        linkView: "admin",
        meta: { productId: updated.code, tab: "products" }
      });
    } else if (updated.stock <= 5) {
      createNotification({
        recipientRole: "admin",
        type: "alert",
        title: "Low Stock Warning",
        message: `${updated.name} has only ${updated.stock} unit(s) remaining.`,
        linkView: "admin",
        meta: { productId: updated.code, tab: "products" }
      });
    }
  }
  broadcastStockUpdate(changes);
  return { ok: true };
}

async function checkAndTriggerAlerts(productDoc, oldPrice, oldStock) {
  const triggered = [];
  if (oldStock <= 0 && productDoc.stock > 0) {
    const stockAlerts = await PriceStockAlert.find({
      productCode: productDoc.code,
      alertType: "back_in_stock",
      notified: false
    });
    for (const al of stockAlerts) {
      const emailRes = await sendProductAlertEmail(al, productDoc, oldPrice);
      al.notified = true;
      al.notifiedAt = new Date();
      al.deliveryLog = emailRes.status;
      await al.save();
      triggered.push(al);
      const targetUserId = al.userId || (await User.findOne({ email: al.email }).select("_id").lean())?._id;
      if (targetUserId) {
        createNotification({
          recipientId: targetUserId,
          type: "alert",
          title: "Back in Stock!",
          message: `${productDoc.name} is now available again (${productDoc.stock} in stock).`,
          linkView: "catalog",
          meta: { productId: productDoc.code }
        });
      }
    }
  }
  if (productDoc.price < oldPrice) {
    const priceAlerts = await PriceStockAlert.find({
      productCode: productDoc.code,
      alertType: "price_drop",
      notified: false
    });
    for (const al of priceAlerts) {
      if (!al.targetPrice || productDoc.price <= al.targetPrice) {
        const emailRes = await sendProductAlertEmail(al, productDoc, oldPrice);
        al.notified = true;
        al.notifiedAt = new Date();
        al.deliveryLog = emailRes.status;
        await al.save();
        triggered.push(al);
        const targetUserId = al.userId || (await User.findOne({ email: al.email }).select("_id").lean())?._id;
        if (targetUserId) {
          createNotification({
            recipientId: targetUserId,
            type: "alert",
            title: "Price Drop Alert!",
            message: `${productDoc.name} dropped from ₹${oldPrice.toLocaleString("en-IN")} to ₹${productDoc.price.toLocaleString("en-IN")}.`,
            linkView: "offers",
            meta: { productId: productDoc.code }
          });
        }
      }
    }
  }
  if (triggered.length) {
    broadcastAdminAlert("alerts_triggered", {
      count: triggered.length,
      productName: productDoc.name,
      message: `${triggered.length} customer alert(s) triggered for ${productDoc.name}.`
    });
    createNotification({
      recipientRole: "admin",
      type: "alert",
      title: "Customer Alerts Triggered",
      message: `${triggered.length} alert(s) sent for ${productDoc.name}.`,
      linkView: "admin",
      meta: { productId: productDoc.code, tab: "alerts" }
    });
  }
  return triggered.length;
}

const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 180, message: "Rate limit exceeded. Try again shortly." });
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20, message: "Too many auth attempts. Please wait a minute." });
const otpLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 10, message: "Too many OTP requests. Please wait a few minutes." });
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 35, message: "AI request limit reached. Please pause for a moment." });

app.use(securityHeaders);
app.use(cors());
app.use("/api/ai/visual-search", express.json({ limit: "6mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(sanitizeBody);
app.use("/api/", apiLimiter);

function serializeUser(u) {
  if (!u) return null;
  const doc = u.toObject ? u.toObject() : u;
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    authProvider: doc.authProvider || "email",
    phone: doc.phone || "",
    address: {
      street: doc.address?.street || "",
      city: doc.address?.city || "",
      state: doc.address?.state || "",
      pincode: doc.address?.pincode || ""
    },
    styleProfile: {
      fit: doc.styleProfile?.fit || "regular",
      heightCm: doc.styleProfile?.heightCm ?? null,
      weightKg: doc.styleProfile?.weightKg ?? null,
      favoriteCategory: doc.styleProfile?.favoriteCategory || ""
    },
    addresses: (doc.addresses || []).map((a) => ({
      id: String(a._id),
      label: a.label || "Home",
      street: a.street || "",
      city: a.city || "",
      state: a.state || "",
      pincode: a.pincode || "",
      isDefault: Boolean(a.isDefault)
    })),
    wishlist: doc.wishlist || [],
    rewardsPoints: doc.rewardsPoints || 0,
    rewardsHistory: (doc.rewardsHistory || []).slice(0, 12),
    createdAt: doc.createdAt || null
  };
}

// Attach authenticated user if Bearer token is valid
async function authOptional(req, _res, next) {
  try {
    const header = req.headers.authorization || "";
    if (header.startsWith("Bearer ")) {
      const payload = verifyToken(header.slice(7));
      if (payload?.sub && mongoose.Types.ObjectId.isValid(payload.sub)) {
        const user = await User.findById(payload.sub)
          .select("name email role authProvider phone address styleProfile addresses wishlist rewardsPoints rewardsHistory createdAt")
          .lean();
        if (user) {
          req.user = serializeUser(user);
        }
      }
    }
  } catch {
    // ignore invalid token
  }
  next();
}

const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Please sign in to continue." });

const requireAdmin = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: "Authentication required." });
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin privileges required." });
  next();
};

app.use(authOptional);

// Static verified photography
app.use("/images", express.static(path.join(__dirname, "..", "assets", "images"), { maxAge: "7d" }));

// Health & storefront meta
app.get("/api/health", async (_req, res) => {
  const products = await Product.countDocuments();
  res.json({
    ok: true,
    service: "aayush-fashion-api",
    database: "mongodb-atlas",
    dbName: mongoose.connection.name,
    products
  });
});

app.get("/api/storefront", async (_req, res) => {
  const agg = await Product.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]);
  const map = Object.fromEntries(agg.map((a) => [a._id, a.count]));
  res.json({
    heroSlides: STORE_HERO_SLIDES.map((s) => ({
      ...s,
      image: s.image.startsWith("/") ? s.image : `/${s.image}`
    })),
    categories: STORE_CATEGORIES.map((c) => ({
      ...c,
      image: c.image.startsWith("/") ? c.image : `/${c.image}`,
      count: map[c.name] || 0
    }))
  });
});

// =============================================================
// PRODUCTS
// =============================================================
app.get("/api/products", async (req, res) => {
  const { category, search, sort, offer, isNew } = req.query;
  const filter = {};
  if (category && category !== "All") filter.category = String(category);
  if (offer === "true" || offer === "1") filter.isOffer = true;
  if (isNew === "true" || isNew === "1") filter.isNewArrival = true;
  if (search && String(search).trim()) {
    const safe = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(safe, "i");
    filter.$or = [{ name: re }, { category: re }, { color: re }, { description: re }];
  }

  let sortObj = { createdAt: 1, _id: 1 };
  if (sort === "price-asc") sortObj = { price: 1 };
  else if (sort === "price-desc") sortObj = { price: -1 };
  else if (sort === "rating-desc") sortObj = { rating: -1, reviews: -1 };

  const docs = await Product.find(filter).sort(sortObj).lean();
  res.json({ products: docs.map(serializeProduct), total: docs.length });
});

app.get("/api/products/recommendations", async (req, res) => {
  const recentIds = String(req.query.recent || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
  const favCats = String(req.query.categories || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const allDocs = await Product.find({}).sort({ rating: -1, reviews: -1 }).lean();
  const all = allDocs.map(serializeProduct);
  const byId = new Map(all.map((p) => [p.id, p]));
  const recentlyViewed = recentIds.map((id) => byId.get(id)).filter(Boolean);

  const recentSet = new Set(recentIds);
  const inferredCats = favCats.length
    ? favCats
    : [...new Set(recentlyViewed.map((p) => p.category))];

  const forYou = all
    .filter((p) => !recentSet.has(p.id))
    .map((p) => {
      let score = Number(p.rating || 4.5);
      if (inferredCats.includes(p.category)) score += 3;
      if (p.isNew) score += 0.8;
      if (p.isOffer) score += 0.5;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.p);

  res.json({ recentlyViewed, forYou });
});

app.get("/api/products/:id", async (req, res) => {
  const doc = await Product.findOne({ code: req.params.id }).lean();
  if (!doc) return res.status(404).json({ error: "Product not found." });
  res.json({ product: serializeProduct(doc) });
});

// =============================================================
// AUTH
// =============================================================
app.post("/api/auth/register", authLimiter, async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (name.length < 2) return res.status(400).json({ error: "Please enter your full name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  const existing = await User.findOne({ email });
  if (existing) return res.status(409).json({ error: "An account with this email already exists." });

  const created = await User.create({
    name,
    email,
    passwordHash: hashPassword(password),
    role: "customer"
  });
  const user = { id: String(created._id), name: created.name, email: created.email, role: created.role };
  const token = signToken({ sub: user.id, role: user.role });
  createNotification({
    recipientId: user.id,
    type: "system",
    title: "Welcome to Aayush Fashion",
    message: "Your private account is ready. Use code WELCOME10 for 10% off your first order.",
    linkView: "offers",
    meta: { promoCode: "WELCOME10" }
  });
  createNotification({
    recipientRole: "admin",
    type: "system",
    title: "New Client Joined",
    message: `${created.name} (${created.email}) created an account.`,
    linkView: "admin",
    meta: { tab: "users" }
  });
  res.status(201).json({ token, user });
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  const row = await User.findOne({ email });
  if (!row || !verifyPassword(password, row.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  const user = { id: String(row._id), name: row.name, email: row.email, role: row.role };
  const token = signToken({ sub: user.id, role: user.role });
  res.json({ token, user });
});

app.get("/api/auth/config", (_req, res) => {
  const googleClientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  res.json({
    googleConfigured: Boolean(googleClientId),
    googleClientId: googleClientId || null,
    otpEmailConfigured: isEmailConfigured(),
    emailProvider: getEmailProvider()
  });
});

app.post("/api/auth/otp/send", otpLimiter, async (req, res) => {
  const email = validateEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: "Please enter a valid email address." });

  if (!isEmailConfigured()) {
    return res.status(503).json({
      error: "Email OTP is almost ready — add Gmail SMTP_USER & SMTP_PASS (free App Password) or RESEND_API_KEY in server/.env."
    });
  }

  const existing = await OtpCode.findOne({ email }).sort({ createdAt: -1 }).lean();
  if (existing?.lastSentAt) {
    const elapsedSec = Math.floor((Date.now() - new Date(existing.lastSentAt).getTime()) / 1000);
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      const wait = OTP_COOLDOWN_SECONDS - elapsedSec;
      return res.status(429).json({
        error: `Please wait ${wait}s before requesting another OTP.`,
        retryAfterSeconds: wait
      });
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

  await OtpCode.deleteMany({ email });
  await OtpCode.create({
    email,
    codeHash,
    attempts: 0,
    lastSentAt: new Date(),
    expiresAt
  });

  const emailRes = await sendOtpEmail(email, code, Math.round(OTP_TTL_SECONDS / 60));
  if (!emailRes.sent) {
    await OtpCode.deleteMany({ email });
    return res.status(502).json({ error: `Could not send OTP email: ${emailRes.status}` });
  }

  res.json({
    ok: true,
    provider: emailRes.provider,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
    expiresInSeconds: OTP_TTL_SECONDS,
    message: `A 6-digit verification code has been sent to ${email}.`
  });
});

app.post("/api/auth/otp/verify", authLimiter, async (req, res) => {
  const email = validateEmail(req.body?.email);
  const code = String(req.body?.code || "").trim();
  if (!email) return res.status(400).json({ error: "Please enter a valid email address." });
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Please enter the 6-digit OTP code." });

  const record = await OtpCode.findOne({ email }).sort({ createdAt: -1 });
  if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
    return res.status(400).json({ error: "OTP expired or not found. Please request a new code." });
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await OtpCode.deleteMany({ email });
    return res.status(429).json({ error: "Too many incorrect attempts. Please request a new OTP." });
  }

  const match = verifyOtpHash(email, code, record.codeHash);
  if (!match) {
    record.attempts += 1;
    await record.save();
    const left = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
    if (left === 0) {
      await OtpCode.deleteMany({ email });
      return res.status(429).json({ error: "Maximum attempts reached. Please request a new OTP." });
    }
    return res.status(400).json({ error: `Incorrect OTP code. ${left} attempt(s) remaining.` });
  }

  // Consume OTP immediately so it cannot be replayed
  await OtpCode.deleteMany({ email });

  let user = await User.findOne({ email });
  if (!user) {
    const defaultName = email.split("@")[0].replace(/[._-]+/g, " ");
    user = await User.create({
      name: defaultName.charAt(0).toUpperCase() + defaultName.slice(1).slice(0, 60),
      email,
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "customer",
      authProvider: "otp"
    });
  }

  const token = signToken({ sub: String(user._id), role: user.role });
  res.json({
    token,
    user: serializeUser(user)
  });
});

app.post("/api/auth/google", authLimiter, async (req, res) => {
  const googleClientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  if (!googleClientId) {
    return res.status(503).json({
      error: "Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID in server/.env to enable live Google Sign-In."
    });
  }
  const idToken = String(req.body?.idToken || "").trim();
  if (!idToken) return res.status(400).json({ error: "Google ID token is required." });
  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!verifyRes.ok) return res.status(401).json({ error: "Invalid Google token." });
    const info = await verifyRes.json();
    if (info.aud !== googleClientId) {
      return res.status(401).json({ error: "Token audience mismatch." });
    }
    const email = validateEmail(info.email);
    if (!email || String(info.email_verified) !== "true") {
      return res.status(401).json({ error: "Verified Google email required." });
    }
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name: String(info.name || email.split("@")[0]).slice(0, 80),
        email,
        passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
        role: "customer",
        authProvider: "google"
      });
    }
    const token = signToken({ sub: String(user._id), role: user.role });
    res.json({
      token,
      user: serializeUser(user)
    });
  } catch {
    res.status(502).json({ error: "Failed to verify Google Sign-In." });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// =============================================================
// USER PROFILE & ACCOUNT PREFERENCES (NO PICTURE REQUIRED)
// =============================================================
app.get("/api/profile", requireAuth, async (req, res) => {
  const [userDoc, orders, alerts, reviewsCount] = await Promise.all([
    User.findById(req.user.id)
      .select("name email role authProvider phone address styleProfile createdAt")
      .lean(),
    Order.find({
      $or: [{ userId: req.user.id }, { customerEmail: req.user.email.toLowerCase() }]
    })
      .select("total status orderCode createdAt")
      .lean(),
    PriceStockAlert.find({
      $or: [{ userId: req.user.id }, { email: req.user.email.toLowerCase() }]
    })
      .sort({ createdAt: -1 })
      .lean(),
    Review.countDocuments({
      $or: [{ userId: req.user.id }, { name: req.user.name }]
    })
  ]);

  if (!userDoc) return res.status(404).json({ error: "Account not found." });

  const activeOrders = orders.filter((o) => o.status !== "Cancelled");
  const totalSpend = activeOrders.reduce((s, o) => s + (o.total || 0), 0);

  res.json({
    user: serializeUser(userDoc),
    stats: {
      ordersCount: orders.length,
      deliveredCount: orders.filter((o) => o.status === "Delivered").length,
      totalSpend,
      activeAlertsCount: alerts.filter((a) => !a.notified).length,
      reviewsCount
    },
    alerts: alerts.map((a) => ({
      id: String(a._id),
      productCode: a.productCode,
      productName: a.productName,
      alertType: a.alertType,
      targetPrice: a.targetPrice,
      notified: Boolean(a.notified),
      createdAt: a.createdAt
    }))
  });
});

app.put("/api/profile", requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  const b = req.body || {};
  if (b.name !== undefined) {
    const cleanName = String(b.name || "").trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: "Name must be between 2 and 80 characters." });
    }
    user.name = cleanName;
  }
  if (b.phone !== undefined) {
    const cleanPhone = String(b.phone || "").trim().slice(0, 20);
    user.phone = cleanPhone;
  }
  if (b.address && typeof b.address === "object") {
    user.address = {
      street: String(b.address.street || "").trim().slice(0, 180),
      city: String(b.address.city || "").trim().slice(0, 80),
      state: String(b.address.state || "").trim().slice(0, 60),
      pincode: String(b.address.pincode || "").trim().slice(0, 12)
    };
  }
  if (b.styleProfile && typeof b.styleProfile === "object") {
    const sp = b.styleProfile;
    const validFit = ["slim", "regular", "relaxed", "oversized"].includes(sp.fit)
      ? sp.fit
      : user.styleProfile?.fit || "regular";
    const validCat = ["Men", "Women", "Kids", "Footwear", "Accessories", ""].includes(sp.favoriteCategory)
      ? sp.favoriteCategory
      : user.styleProfile?.favoriteCategory || "";
    const h = sp.heightCm === "" || sp.heightCm === null || sp.heightCm === undefined ? null : Number(sp.heightCm);
    const w = sp.weightKg === "" || sp.weightKg === null || sp.weightKg === undefined ? null : Number(sp.weightKg);
    if (h !== null && (!Number.isFinite(h) || h < 110 || h > 230)) {
      return res.status(400).json({ error: "Height must be between 110 cm and 230 cm." });
    }
    if (w !== null && (!Number.isFinite(w) || w < 25 || w > 180)) {
      return res.status(400).json({ error: "Weight must be between 25 kg and 180 kg." });
    }
    user.styleProfile = {
      fit: validFit,
      heightCm: h,
      weightKg: w,
      favoriteCategory: validCat
    };
  }

  await user.save();
  res.json({ ok: true, user: serializeUser(user), message: "Profile updated successfully." });
});

app.post("/api/profile/password", requireAuth, authLimiter, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");
  if (newPassword.length < 8) {
    return res.status(400).json({ error: "New password must be at least 8 characters." });
  }
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  // Email/password accounts must verify current password first
  if (user.authProvider === "email" && !verifyPassword(currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: "Current password is incorrect." });
  }
  user.passwordHash = hashPassword(newPassword);
  await user.save();
  createNotification({
    recipientId: user._id,
    type: "security",
    title: "Password Updated",
    message: "Your account password was changed successfully. Contact support if this wasn't you.",
    linkView: "profile"
  });
  res.json({ ok: true, message: "Password updated securely." });
});

app.delete("/api/alerts/:id", requireAuth, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid alert ID." });
  }
  await PriceStockAlert.deleteOne({
    _id: req.params.id,
    $or: [{ userId: req.user.id }, { email: req.user.email.toLowerCase() }]
  });
  res.json({ ok: true });
});

// =============================================================
// REVIEWS & NEWSLETTER
// =============================================================
app.get("/api/reviews", async (req, res) => {
  const filter = {};
  const ratingParam = Number(req.query.rating);
  if (Number.isInteger(ratingParam) && ratingParam >= 1 && ratingParam <= 5) {
    filter.rating = ratingParam;
  }
  const prodName = String(req.query.productName || "").trim();
  if (prodName) {
    filter.productName = new RegExp(prodName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  const rows = await Review.find(filter).sort({ createdAt: -1 }).limit(24).lean();
  res.json({ reviews: rows.map(serializeReview) });
});

app.post("/api/reviews", requireAuth, async (req, res) => {
  const city = String(req.body?.city || "").trim() || "India";
  const productName = String(req.body?.productName || "").trim() || "Aayush Collection";
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating) || 5));
  const quote = String(req.body?.quote || "").trim();

  if (quote.length < 10) {
    return res.status(400).json({ error: "Please write at least 10 characters for your review." });
  }

  // Server-side Verified Buyer check against real Order history
  const hasOrder = await Order.exists({
    $or: [{ userId: req.user.id }, { customerEmail: req.user.email.toLowerCase() }],
    status: { $ne: "Cancelled" }
  });

  const created = await Review.create({
    userId: req.user.id,
    name: req.user.name,
    city,
    productName,
    rating,
    quote,
    verifiedPurchase: Boolean(hasOrder)
  });
  const serialized = serializeReview(created);
  broadcastReviewCreated(serialized);
  createNotification({
    recipientId: req.user.id,
    type: "review",
    title: created.verifiedPurchase ? "Verified Review Published" : "Review Published",
    message: `Thank you for sharing your ${rating}★ review for ${productName}.`,
    linkView: "reviews"
  });
  createNotification({
    recipientRole: "admin",
    type: "review",
    title: `New ${rating}★ Client Review`,
    message: `${req.user.name} (${city}): "${quote.slice(0, 90)}${quote.length > 90 ? "…" : ""}"`,
    linkView: "admin",
    meta: { tab: "reviews" }
  });
  res.status(201).json({ review: serialized });
});

// =============================================================
// CLOUD WISHLIST, MULTI-ADDRESS BOOK, & CART SYNC
// =============================================================
app.get("/api/wishlist", requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id).select("wishlist").lean();
  const codes = user?.wishlist || [];
  if (!codes.length) return res.json({ items: [], codes: [] });
  const docs = await Product.find({ code: { $in: codes } }).lean();
  res.json({ items: docs.map(serializeProduct), codes });
});

app.post("/api/wishlist/toggle", requireAuth, async (req, res) => {
  const productCode = String(req.body?.productId || req.body?.code || "").trim();
  if (!productCode) return res.status(400).json({ error: "Product ID is required." });
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  const exists = (user.wishlist || []).includes(productCode);
  if (exists) user.wishlist = user.wishlist.filter((id) => id !== productCode);
  else user.wishlist = [...(user.wishlist || []), productCode].slice(0, 60);
  await user.save();

  const docs = await Product.find({ code: { $in: user.wishlist } }).lean();
  const items = docs.map(serializeProduct);
  broadcastToUser(req.user.id, "wishlist:updated", { codes: user.wishlist, items });
  res.json({ saved: !exists, codes: user.wishlist, items });
});

app.get("/api/profile/addresses", requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id).select("addresses").lean();
  res.json({
    addresses: (user?.addresses || []).map((a) => ({
      id: String(a._id),
      label: a.label,
      street: a.street,
      city: a.city,
      state: a.state,
      pincode: a.pincode,
      isDefault: Boolean(a.isDefault)
    }))
  });
});

app.post("/api/profile/addresses", requireAuth, async (req, res) => {
  const b = req.body || {};
  const street = String(b.street || "").trim().slice(0, 180);
  const city = String(b.city || "").trim().slice(0, 80);
  const state = String(b.state || "").trim().slice(0, 60);
  const pincode = String(b.pincode || "").trim().slice(0, 12);
  const label = String(b.label || "Home").trim().slice(0, 24);
  if (!street || !city) {
    return res.status(400).json({ error: "Street address and city are required." });
  }
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  const makeDefault = Boolean(b.isDefault) || (user.addresses || []).length === 0;
  if (makeDefault) {
    (user.addresses || []).forEach((a) => { a.isDefault = false; });
  }
  user.addresses.push({ label, street, city, state, pincode, isDefault: makeDefault });
  if (makeDefault) {
    user.address = { street, city, state, pincode };
  }
  await user.save();
  res.status(201).json({ user: serializeUser(user) });
});

app.delete("/api/profile/addresses/:addrId", requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });
  user.addresses = (user.addresses || []).filter((a) => String(a._id) !== req.params.addrId);
  if (user.addresses.length && !user.addresses.some((a) => a.isDefault)) {
    user.addresses[0].isDefault = true;
  }
  await user.save();
  res.json({ user: serializeUser(user) });
});

app.post("/api/cart/sync", requireAuth, async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 20) : [];
  await User.updateOne(
    { _id: req.user.id },
    {
      $set: {
        savedCart: items.map((i) => ({
          productId: String(i.product?.id || i.productId || ""),
          name: String(i.product?.name || i.name || "").slice(0, 100),
          price: Number(i.product?.price || i.price || 0),
          image: String(i.product?.image || i.image || ""),
          size: String(i.size || "One Size"),
          qty: Math.max(1, Math.min(20, Math.floor(Number(i.qty) || 1)))
        })),
        cartUpdatedAt: items.length ? new Date() : null
      }
    }
  );
  res.json({ ok: true });
});

// Customer order cancel (atomic stock restock) & return/exchange requests
app.post("/api/orders/:id/cancel", requireAuth, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid order ID." });
  }
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ error: "Order not found." });
  const owns =
    String(order.userId || "") === req.user.id ||
    order.customerEmail.toLowerCase() === req.user.email.toLowerCase() ||
    req.user.role === "admin";
  if (!owns) return res.status(403).json({ error: "Not authorized to cancel this order." });
  if (!["Placed", "Packed"].includes(order.status)) {
    return res.status(400).json({ error: "Only Placed or Packed orders can be cancelled." });
  }
  order.status = "Cancelled";
  order.cancelledAt = new Date();
  order.cancelReason = String(req.body?.reason || "Cancelled by customer").slice(0, 160);
  await order.save();
  await restoreOrderStock(order.items);
  const serialized = serializeOrder(order);
  broadcastOrderEvent("order_updated", { ...serialized, userId: order.userId });
  createNotification({
    recipientId: order.userId,
    type: "status",
    title: `Order #${order.orderCode} Cancelled`,
    message: "Your order has been cancelled and items have been returned to stock.",
    linkView: "orders",
    meta: { orderCode: order.orderCode }
  });
  createNotification({
    recipientRole: "admin",
    type: "order",
    title: `Order #${order.orderCode} Cancelled`,
    message: `${order.customerName} cancelled their order (₹${order.total.toLocaleString("en-IN")}).`,
    linkView: "admin",
    meta: { orderCode: order.orderCode, tab: "orders" }
  });
  res.json({ ok: true, order: serialized, message: "Order cancelled and stock restored." });
});

app.post("/api/orders/:id/return", requireAuth, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid order ID." });
  }
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ error: "Order not found." });
  const owns =
    String(order.userId || "") === req.user.id ||
    order.customerEmail.toLowerCase() === req.user.email.toLowerCase();
  if (!owns) return res.status(403).json({ error: "Not authorized for this order." });
  if (order.status !== "Delivered") {
    return res.status(400).json({ error: "Returns/exchanges are available after delivery." });
  }
  const type = req.body?.type === "exchange" ? "exchange" : "return";
  const reason = String(req.body?.reason || "").trim().slice(0, 200);
  if (reason.length < 5) {
    return res.status(400).json({ error: "Please share a short reason for your request." });
  }
  order.returnRequest = {
    type,
    reason,
    status: "Pending",
    requestedAt: new Date(),
    resolvedAt: null,
    adminNote: ""
  };
  await order.save();
  const serialized = serializeOrder(order);
  broadcastAdminAlert("return_requested", {
    orderCode: order.orderCode,
    message: `${type.toUpperCase()} requested for #${order.orderCode}`
  });
  createNotification({
    recipientId: order.userId,
    type: "return",
    title: `${type === "exchange" ? "Exchange" : "Return"} Request Received`,
    message: `We received your ${type} request for #${order.orderCode}. Our concierge will review shortly.`,
    linkView: "orders",
    meta: { orderCode: order.orderCode }
  });
  createNotification({
    recipientRole: "admin",
    type: "return",
    title: `New ${type === "exchange" ? "Exchange" : "Return"} Request`,
    message: `#${order.orderCode} (${order.customerName}): ${reason.slice(0, 80)}`,
    linkView: "admin",
    meta: { orderCode: order.orderCode, tab: "orders" }
  });
  res.json({ ok: true, order: serialized, message: `${type.toUpperCase()} request submitted.` });
});

app.post("/api/newsletter", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  const existing = await Newsletter.findOne({ email });
  if (existing) {
    return res.json({
      alreadySubscribed: true,
      message: "You're already on the Private List! Use demo code WELCOME10."
    });
  }
  await Newsletter.create({ email });
  createNotification({
    recipientRole: "admin",
    type: "system",
    title: "New Journal Subscriber",
    message: `${email} subscribed to The Aayush Journal.`,
    linkView: "admin",
    meta: { tab: "newsletter" }
  });
  res.status(201).json({
    alreadySubscribed: false,
    message: "Welcome to Aayush Fashion! Saved to MongoDB Atlas — code WELCOME10 unlocked."
  });
});

// =============================================================
// PAYMENTS — RAZORPAY TEST MODE + ZERO-KYC SANDBOX FALLBACK
// =============================================================
app.get("/api/payments/config", (_req, res) => {
  const cfg = getRazorpayConfig();
  res.json({
    provider: "razorpay",
    configured: cfg.configured,
    mode: cfg.mode,
    isTestMode: cfg.isTestMode,
    keyId: cfg.configured ? cfg.keyId : null,
    currency: "INR"
  });
});

app.post("/api/payments/razorpay/create-order", requireAuth, async (req, res) => {
  const idemKey = String(req.headers["x-idempotency-key"] || "").trim().slice(0, 120);
  if (idemKey) {
    const cached = await IdempotencyKey.findOne({
      key: idemKey,
      endpoint: "/api/payments/razorpay/create-order"
    }).lean();
    if (cached) {
      res.setHeader("X-Idempotent-Replay", "true");
      return res.status(cached.statusCode).json(cached.responseBody);
    }
  }

  const prep = await prepareOrderInput(req.body, req.user, "razorpay");
  if (prep.error) return res.status(prep.status).json({ error: prep.error });

  const cfg = getRazorpayConfig();
  const amountPaise = Math.round(prep.total * 100);
  let razorpayOrderId = "";
  let gateway = "sandbox-test";

  if (cfg.configured) {
    try {
      const authHeader = "Basic " + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt: prep.orderCode,
          notes: {
            orderCode: prep.orderCode,
            customerEmail: prep.email,
            store: "Aayush Fashion"
          }
        })
      });
      const rzpData = await rzpRes.json();
      if (!rzpRes.ok || !rzpData?.id) {
        return res.status(502).json({
          error: rzpData?.error?.description || "Could not create Razorpay order. Check your Test Mode API keys."
        });
      }
      razorpayOrderId = rzpData.id;
      gateway = "razorpay-test";
    } catch (err) {
      return res.status(502).json({ error: `Razorpay API error: ${err.message}` });
    }
  } else {
    razorpayOrderId = "order_test_" + crypto.randomBytes(8).toString("hex");
    gateway = "sandbox-test";
  }

  const order = await Order.create({
    orderCode: prep.orderCode,
    userId: req.user ? req.user.id : null,
    customerName: prep.name,
    customerEmail: prep.email,
    customerPhone: prep.phone,
    shippingCity: prep.city,
    shippingAddress: prep.address,
    paymentMethod: "razorpay",
    paymentStatus: "Pending",
    paymentGateway: gateway,
    razorpayOrderId,
    promoCode: prep.promoCode,
    subtotal: prep.subtotal,
    discount: prep.discount,
    pointsRedeemed: prep.pointsRedeemed || 0,
    pointsEarned: prep.pointsEarned || 0,
    shippingFee: prep.shippingFee,
    codFee: 0,
    total: prep.total,
    status: "Placed",
    items: prep.resolvedItems.map((r) => ({
      productId: r.prod.code,
      name: r.prod.name,
      image: r.prod.image,
      size: r.size,
      quantity: r.qty,
      unitPrice: r.prod.price
    }))
  });

  // Safe non-payable payload so scanning the test QR never triggers a real UPI debit
  const qrPayload = `AAYUSH-FASHION-TEST-RECEIPT|ORDER:${order.orderCode}|RZP:${razorpayOrderId}|AMT:INR ${order.total}|MODE:TEST-NO-REAL-PAYMENT`;

  const responseBody = {
    mode: gateway,
    isTestMode: cfg.isTestMode,
    keyId: cfg.keyId,
    razorpayOrderId,
    amount: amountPaise,
    currency: "INR",
    qrPayload,
    order: serializeOrder(order)
  };
  if (idemKey) {
    await IdempotencyKey.findOneAndUpdate(
      { key: idemKey },
      { key: idemKey, endpoint: "/api/payments/razorpay/create-order", statusCode: 201, responseBody },
      { upsert: true }
    );
  }
  res.status(201).json(responseBody);
});

app.post("/api/payments/razorpay/verify", async (req, res) => {
  const {
    orderCode,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    paymentChannel,
    simulateStatus
  } = req.body || {};

  if (!orderCode || !razorpayOrderId) {
    return res.status(400).json({ error: "Missing order verification details." });
  }

  const order = await Order.findOne({ orderCode: String(orderCode).trim().toUpperCase() });
  if (!order) return res.status(404).json({ error: "Order not found." });
  if (order.razorpayOrderId !== razorpayOrderId) {
    return res.status(400).json({ error: "Payment order ID mismatch." });
  }

  // Idempotent return if already verified
  if (order.paymentStatus === "Paid") {
    return res.json({ ok: true, alreadyVerified: true, order: serializeOrder(order) });
  }

  const cfg = getRazorpayConfig();
  const safeChannel = ["qr", "upi", "card", "netbanking", "wallet"].includes(paymentChannel)
    ? paymentChannel
    : "upi";

  let finalPaymentId = String(razorpayPaymentId || "").trim();
  let finalSignature = String(razorpaySignature || "").trim();

  if (order.paymentGateway === "sandbox-test") {
    if (simulateStatus === "failed") {
      const failedOrder = await Order.findByIdAndUpdate(
        order._id,
        {
          $set: {
            paymentStatus: "Failed",
            paymentChannel: safeChannel,
            status: "Cancelled"
          }
        },
        { new: true }
      );
      return res.status(400).json({
        error: "Test payment failed (simulated). No money was charged.",
        order: serializeOrder(failedOrder)
      });
    }
    finalPaymentId = finalPaymentId || "pay_test_" + crypto.randomBytes(8).toString("hex");
    finalSignature = computeRazorpaySignature(razorpayOrderId, finalPaymentId, SANDBOX_SECRET);
  } else {
    if (!finalPaymentId || !finalSignature) {
      return res.status(400).json({ error: "Incomplete Razorpay signature payload." });
    }
    const expected = computeRazorpaySignature(razorpayOrderId, finalPaymentId, cfg.keySecret);
    if (!safeEqualHex(expected, finalSignature)) {
      await Order.updateOne(
        { _id: order._id, paymentStatus: { $ne: "Paid" } },
        { $set: { paymentStatus: "Failed", status: "Cancelled" } }
      );
      return res.status(400).json({ error: "Razorpay signature verification failed." });
    }
  }

  // Atomic transition prevents double stock decrement on duplicate callbacks
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: "Paid" } },
    {
      $set: {
        paymentStatus: "Paid",
        paymentChannel: safeChannel,
        razorpayPaymentId: finalPaymentId,
        razorpaySignature: finalSignature,
        paidAt: new Date(),
        status: "Placed"
      }
    },
    { new: true }
  );

  if (updated) {
    const stockRes = await decrementOrderStock(updated.items);
    if (updated.userId) applyOrderRewards(updated.userId, updated).catch(() => {});
    const serialized = serializeOrder(updated);
    sendOrderConfirmationEmail(serialized).catch(() => {});
    broadcastOrderEvent("order_updated", { ...serialized, userId: updated.userId });
    createNotification({
      recipientId: updated.userId,
      type: "order",
      title: `Payment Confirmed · #${updated.orderCode}`,
      message: `₹${updated.total.toLocaleString("en-IN")} received via ${String(safeChannel || "Razorpay").toUpperCase()}. We're preparing your atelier parcel.`,
      linkView: "orders",
      meta: { orderCode: updated.orderCode }
    });
    createNotification({
      recipientRole: "admin",
      type: "order",
      title: `New Paid Order · #${updated.orderCode}`,
      message: `${updated.customerName} (${updated.shippingCity}) · ₹${updated.total.toLocaleString("en-IN")}`,
      linkView: "admin",
      meta: { orderCode: updated.orderCode, tab: "orders" }
    });
    return res.json({
      ok: true,
      stockWarning: stockRes.ok ? null : `Low stock on ${stockRes.failedName}`,
      order: serialized
    });
  }

  const latest = await Order.findById(order._id);
  return res.json({ ok: true, alreadyVerified: true, order: serializeOrder(latest) });
});

app.post("/api/payments/razorpay/failed", async (req, res) => {
  const { orderCode, razorpayOrderId, reason } = req.body || {};
  if (!orderCode || !razorpayOrderId) {
    return res.status(400).json({ error: "Missing order details." });
  }
  const updated = await Order.findOneAndUpdate(
    {
      orderCode: String(orderCode).trim().toUpperCase(),
      razorpayOrderId: String(razorpayOrderId),
      paymentStatus: { $ne: "Paid" }
    },
    { $set: { paymentStatus: "Failed", status: "Cancelled" } },
    { new: true }
  );
  if (!updated) return res.status(404).json({ error: "Pending order not found." });
  res.json({
    ok: true,
    reason: reason || "Payment cancelled or failed",
    order: serializeOrder(updated)
  });
});

// =============================================================
// ORDERS (COD & LEGACY CHECKOUT — SERVER-SIDE TOTALS)
// =============================================================
app.post("/api/orders", requireAuth, async (req, res) => {
  const idemKey = String(req.headers["x-idempotency-key"] || "").trim().slice(0, 120);
  if (idemKey) {
    const cached = await IdempotencyKey.findOne({ key: idemKey, endpoint: "/api/orders" }).lean();
    if (cached) {
      res.setHeader("X-Idempotent-Replay", "true");
      return res.status(cached.statusCode).json(cached.responseBody);
    }
  }

  const requestedMethod = req.body?.paymentMethod;
  const safeMethod = ["cod", "card", "upi"].includes(requestedMethod) ? requestedMethod : "cod";
  const prep = await prepareOrderInput(req.body, req.user, safeMethod);
  if (prep.error) return res.status(prep.status).json({ error: prep.error });

  const orderItems = prep.resolvedItems.map((r) => ({
    productId: r.prod.code,
    name: r.prod.name,
    image: r.prod.image,
    size: r.size,
    quantity: r.qty,
    unitPrice: r.prod.price
  }));

  const stockResult = await decrementOrderStock(orderItems);
  if (!stockResult.ok) {
    return res.status(409).json({
      error: `Sorry, "${stockResult.failedName}" does not have enough stock remaining.`
    });
  }

  const order = await Order.create({
    orderCode: prep.orderCode,
    userId: req.user ? req.user.id : null,
    customerName: prep.name,
    customerEmail: prep.email,
    customerPhone: prep.phone,
    shippingCity: prep.city,
    shippingAddress: prep.address,
    paymentMethod: safeMethod,
    paymentStatus: safeMethod === "cod" ? "COD" : "Paid",
    paymentGateway: safeMethod === "cod" ? "cod" : "demo",
    paymentChannel: safeMethod,
    promoCode: prep.promoCode,
    subtotal: prep.subtotal,
    discount: prep.discount,
    pointsRedeemed: prep.pointsRedeemed || 0,
    pointsEarned: prep.pointsEarned || 0,
    shippingFee: prep.shippingFee,
    codFee: safeMethod === "cod" ? prep.codFee || 0 : 0,
    total: prep.total,
    status: "Placed",
    items: orderItems
  });

  if (req.user) {
    applyOrderRewards(req.user.id, order).catch(() => {});
  }

  const serialized = serializeOrder(order);
  const responseBody = { order: serialized };
  if (idemKey) {
    await IdempotencyKey.findOneAndUpdate(
      { key: idemKey },
      { key: idemKey, endpoint: "/api/orders", statusCode: 201, responseBody },
      { upsert: true }
    );
  }
  sendOrderConfirmationEmail(serialized).catch(() => {});
  broadcastOrderEvent("order_created", { ...serialized, userId: order.userId });
  createNotification({
    recipientId: order.userId,
    type: "order",
    title: `Order Confirmed · #${order.orderCode}`,
    message: `Thank you, ${order.customerName}! Your ${safeMethod === "cod" ? "COD" : "order"} total is ₹${order.total.toLocaleString("en-IN")}.`,
    linkView: "orders",
    meta: { orderCode: order.orderCode }
  });
  createNotification({
    recipientRole: "admin",
    type: "order",
    title: `New ${safeMethod === "cod" ? "COD" : ""} Order · #${order.orderCode}`.replace(/\s+/g, " "),
    message: `${order.customerName} (${order.shippingCity}) · ₹${order.total.toLocaleString("en-IN")}`,
    linkView: "admin",
    meta: { orderCode: order.orderCode, tab: "orders" }
  });
  res.status(201).json(responseBody);
});

app.get("/api/orders/mine", requireAuth, async (req, res) => {
  const rows = await Order.find({
    $or: [{ userId: req.user.id }, { customerEmail: req.user.email.toLowerCase() }]
  })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ orders: rows.map(serializeOrder) });
});

app.get("/api/orders/track/:code", async (req, res) => {
  const clean = String(req.params.code || "").replace(/^#/, "").trim().toUpperCase();
  const row = await Order.findOne({ orderCode: clean }).lean();
  if (!row) return res.status(404).json({ error: `Order #${clean} not found.` });
  res.json({
    order: {
      orderCode: row.orderCode,
      status: row.status,
      paymentMethod: row.paymentMethod,
      paymentStatus: row.paymentStatus || (row.paymentMethod === "cod" ? "COD" : "Paid"),
      paymentChannel: row.paymentChannel || null,
      razorpayPaymentId: row.razorpayPaymentId || null,
      total: row.total,
      shippingCity: row.shippingCity,
      createdAt: row.createdAt ? new Date(row.createdAt).toLocaleString("en-IN") : "",
      itemCount: (row.items || []).reduce((s, i) => s + i.quantity, 0)
    }
  });
});

// Public promo code validator
app.get("/api/promos/validate/:code", async (req, res) => {
  const code = String(req.params.code || "").trim().toUpperCase();
  const found = await PromoCode.findOne({ code, active: true }).lean();
  if (!found) {
    if (PROMO_CODES[code]) {
      return res.json({ code, discountPercent: Math.round(PROMO_CODES[code] * 100), label: "Promo" });
    }
    return res.status(404).json({ error: "Invalid or inactive promo code." });
  }
  res.json({ code: found.code, discountPercent: found.discountPercent, label: found.label });
});

// =============================================================
// ADMIN STUDIO APIS (ROLE PROTECTED)
// =============================================================
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  const daysParam = String(req.query.days || "all").toLowerCase();
  const days = ["7", "30", "90"].includes(daysParam) ? Number(daysParam) : null;
  const dateFilter = days ? { createdAt: { $gte: new Date(Date.now() - days * 86_400_000) } } : {};

  const [
    revAgg,
    ordersCount,
    productsCount,
    usersCount,
    newsletterCount,
    reviewsCount,
    lowStockDocs,
    statusAgg,
    allOrders,
    allProducts,
    pendingReturnsCount
  ] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          ...dateFilter,
          status: { $ne: "Cancelled" },
          paymentStatus: { $nin: ["Pending", "Failed"] }
        }
      },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } }
    ]),
    Order.countDocuments(dateFilter),
    Product.countDocuments(),
    User.countDocuments(),
    Newsletter.countDocuments(),
    Review.countDocuments(),
    Product.find({ stock: { $lte: 26 } }).sort({ stock: 1 }).limit(6).lean(),
    Order.aggregate([{ $match: dateFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.find({
      ...dateFilter,
      status: { $ne: "Cancelled" },
      paymentStatus: { $nin: ["Pending", "Failed"] }
    })
      .sort({ createdAt: 1 })
      .lean(),
    Product.find().lean(),
    Order.countDocuments({ "returnRequest.status": "Pending" })
  ]);

  const revenue = revAgg[0]?.total || 0;
  const nonCancelledCount = revAgg[0]?.count || 0;
  const avgOrderValue = nonCancelledCount ? Math.round(revenue / nonCancelledCount) : 0;

  // Build department revenue & inventory mix
  const prodCatMap = Object.fromEntries(allProducts.map((p) => [p.code, p.category]));
  const catRevenue = { Men: 0, Women: 0, Kids: 0, Footwear: 0, Accessories: 0 };
  const catStock = { Men: 0, Women: 0, Kids: 0, Footwear: 0, Accessories: 0 };
  const dailyMap = {};
  for (const p of allProducts) {
    if (catStock[p.category] !== undefined) catStock[p.category] += p.stock || 0;
  }
  for (const ord of allOrders) {
    const dayKey = ord.createdAt ? new Date(ord.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "Today";
    dailyMap[dayKey] = (dailyMap[dayKey] || 0) + (ord.total || 0);
    for (const item of ord.items || []) {
      const cat = prodCatMap[item.productId];
      if (cat && catRevenue[cat] !== undefined) {
        catRevenue[cat] += item.unitPrice * item.quantity;
      }
    }
  }
  const dailyRevenue = Object.entries(dailyMap).slice(-10).map(([date, amount]) => ({ date, amount }));

  // Recent 6 orders for overview widget
  const recentOrders = [...allOrders].reverse().slice(0, 5).map(serializeOrder);

  // Payment method breakdown
  const payMix = { razorpay: 0, card: 0, upi: 0, cod: 0 };
  for (const ord of allOrders) {
    if (payMix[ord.paymentMethod] !== undefined) payMix[ord.paymentMethod] += 1;
  }

  res.json({
    range: days ? `${days}d` : "all",
    revenue,
    avgOrderValue,
    ordersCount,
    productsCount,
    usersCount,
    newsletterCount,
    reviewsCount,
    pendingReturnsCount,
    lowStock: lowStockDocs.map(serializeProduct),
    byStatus: Object.fromEntries(statusAgg.map((s) => [s._id, s.count])),
    catRevenue,
    catStock,
    dailyRevenue,
    payMix,
    recentOrders
  });
});

app.get("/api/admin/audit-logs", requireAdmin, async (_req, res) => {
  const rows = await AdminAuditLog.find({}).sort({ createdAt: -1 }).limit(120).lean();
  res.json({
    logs: rows.map((l) => ({
      id: String(l._id),
      adminEmail: l.adminEmail,
      adminName: l.adminName,
      action: l.action,
      target: l.target,
      details: l.details,
      createdAt: l.createdAt ? new Date(l.createdAt).toLocaleString("en-IN") : ""
    }))
  });
});

app.get("/api/admin/abandoned-carts", requireAdmin, async (_req, res) => {
  const rows = await User.find({ "savedCart.0": { $exists: true } })
    .select("name email savedCart cartUpdatedAt cartReminderSentAt")
    .sort({ cartUpdatedAt: -1 })
    .limit(50)
    .lean();
  res.json({
    carts: rows.map((u) => ({
      userId: String(u._id),
      name: u.name,
      email: u.email,
      itemCount: (u.savedCart || []).reduce((s, i) => s + (i.qty || 1), 0),
      totalValue: (u.savedCart || []).reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0),
      items: u.savedCart || [],
      updatedAt: u.cartUpdatedAt ? new Date(u.cartUpdatedAt).toLocaleString("en-IN") : "",
      reminderSentAt: u.cartReminderSentAt ? new Date(u.cartReminderSentAt).toLocaleString("en-IN") : null
    }))
  });
});

app.post("/api/admin/abandoned-carts/remind", requireAdmin, async (req, res) => {
  const userId = String(req.body?.userId || "");
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }
  const user = await User.findById(userId);
  if (!user || !(user.savedCart || []).length) {
    return res.status(404).json({ error: "Abandoned cart not found." });
  }
  const emailRes = await sendAbandonedCartEmail(user.email, user.name, user.savedCart);
  user.cartReminderSentAt = new Date();
  await user.save();
  await logAdminAction(req, "CART_REMINDER_SENT", user.email, `${user.savedCart.length} item(s)`);
  createNotification({
    recipientId: user._id,
    type: "cart",
    title: "Your Saved Bag is Waiting",
    message: `You have ${user.savedCart.length} curated piece(s) waiting in your shopping bag.`,
    linkView: "home"
  });
  res.json({
    ok: emailRes.sent,
    message: emailRes.sent ? `Reminder email sent to ${user.email}` : emailRes.status
  });
});

app.patch("/api/admin/orders/:id/return", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid order ID." });
  }
  const decision = req.body?.decision === "Approved" ? "Approved" : "Rejected";
  const order = await Order.findById(req.params.id);
  if (!order || !order.returnRequest?.status) {
    return res.status(404).json({ error: "Return request not found." });
  }
  order.returnRequest.status = decision;
  order.returnRequest.resolvedAt = new Date();
  order.returnRequest.adminNote = String(req.body?.adminNote || "").slice(0, 160);
  if (decision === "Approved" && order.returnRequest.type === "return") {
    await restoreOrderStock(order.items);
  }
  await order.save();
  await logAdminAction(req, `RETURN_${decision.toUpperCase()}`, order.orderCode, order.returnRequest.type);
  const serialized = serializeOrder(order);
  broadcastOrderEvent("order_updated", { ...serialized, userId: order.userId });
  createNotification({
    recipientId: order.userId,
    type: "return",
    title: `${order.returnRequest.type === "exchange" ? "Exchange" : "Return"} ${decision} · #${order.orderCode}`,
    message:
      decision === "Approved"
        ? `Your ${order.returnRequest.type} request has been approved${order.returnRequest.adminNote ? `: ${order.returnRequest.adminNote}` : "."}`
        : `Your ${order.returnRequest.type} request was not approved${order.returnRequest.adminNote ? `: ${order.returnRequest.adminNote}` : "."}`,
    linkView: "orders",
    meta: { orderCode: order.orderCode }
  });
  res.json({ ok: true, order: serialized });
});

app.get("/api/admin/orders", requireAdmin, async (_req, res) => {
  const rows = await Order.find().sort({ createdAt: -1 }).lean();
  res.json({ orders: rows.map(serializeOrder) });
});

app.delete("/api/admin/orders/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid order ID." });
  }
  const del = await Order.deleteOne({ _id: req.params.id });
  if (del.deletedCount === 0) return res.status(404).json({ error: "Order not found." });
  res.json({ ok: true });
});

// Customers & Users management
app.get("/api/admin/users", requireAdmin, async (_req, res) => {
  const [users, orderAgg] = await Promise.all([
    User.find().select("name email role createdAt").sort({ createdAt: -1 }).lean(),
    Order.aggregate([
      { $match: { status: { $ne: "Cancelled" } } },
      {
        $group: {
          _id: "$customerEmail",
          orders: { $sum: 1 },
          spent: { $sum: "$total" }
        }
      }
    ])
  ]);
  const statMap = Object.fromEntries(orderAgg.map((o) => [String(o._id).toLowerCase(), o]));
  res.json({
    users: users.map((u) => {
      const s = statMap[u.email.toLowerCase()] || { orders: 0, spent: 0 };
      return {
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        orders: s.orders,
        spent: s.spent,
        createdAt: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN") : ""
      };
    })
  });
});

app.patch("/api/admin/users/:id/role", requireAdmin, async (req, res) => {
  const role = String(req.body?.role || "");
  if (!["customer", "admin"].includes(role)) {
    return res.status(400).json({ error: "Invalid role." });
  }
  if (req.params.id === req.user.id && role !== "admin") {
    return res.status(400).json({ error: "You cannot demote your own active admin account." });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }
  const updated = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).lean();
  if (!updated) return res.status(404).json({ error: "User not found." });
  createNotification({
    recipientId: updated._id,
    type: "security",
    title: "Account Role Updated",
    message: `Your account access has been updated to ${role.toUpperCase()}.`,
    linkView: "profile"
  });
  res.json({ user: { id: String(updated._id), name: updated.name, email: updated.email, role: updated.role } });
});

// Reviews moderation
app.get("/api/admin/reviews", requireAdmin, async (_req, res) => {
  const rows = await Review.find().sort({ createdAt: -1 }).lean();
  res.json({ reviews: rows.map(serializeReview) });
});

app.delete("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }
  await Review.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// Newsletter subscribers management
app.get("/api/admin/newsletter", requireAdmin, async (_req, res) => {
  const rows = await Newsletter.find().sort({ createdAt: -1 }).lean();
  res.json({
    subscribers: rows.map((r) => ({
      id: String(r._id),
      email: r.email,
      createdAt: r.createdAt ? new Date(r.createdAt).toLocaleString("en-IN") : ""
    }))
  });
});

app.delete("/api/admin/newsletter/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid subscriber ID." });
  }
  await Newsletter.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// Promo codes CRUD
app.get("/api/admin/promos", requireAdmin, async (_req, res) => {
  const [promos, usageAgg] = await Promise.all([
    PromoCode.find().sort({ createdAt: -1 }).lean(),
    Order.aggregate([
      { $match: { promoCode: { $ne: null } } },
      { $group: { _id: "$promoCode", uses: { $sum: 1 }, totalDiscount: { $sum: "$discount" } } }
    ])
  ]);
  const useMap = Object.fromEntries(usageAgg.map((u) => [u._id, u]));
  res.json({
    promos: promos.map((p) => ({
      id: String(p._id),
      code: p.code,
      discountPercent: p.discountPercent,
      label: p.label,
      active: p.active,
      uses: useMap[p.code]?.uses || 0,
      totalDiscount: useMap[p.code]?.totalDiscount || 0
    }))
  });
});

app.post("/api/admin/promos", requireAdmin, async (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const discountPercent = Math.min(80, Math.max(1, Math.floor(Number(req.body?.discountPercent) || 10)));
  const label = String(req.body?.label || "Custom Offer").trim();
  if (code.length < 3) return res.status(400).json({ error: "Code must be at least 3 alphanumeric characters." });
  const exists = await PromoCode.findOne({ code });
  if (exists) return res.status(409).json({ error: "Promo code already exists." });
  const created = await PromoCode.create({ code, discountPercent, label, active: true });
  await logAdminAction(req, "PROMO_CREATED", code, `${discountPercent}% off — ${label}`);
  broadcastPromosChanged();
  createNotification({
    recipientRole: "all",
    type: "promo",
    title: `New Offer: ${code} (${discountPercent}% Off)`,
    message: `${label} — apply code ${code} at checkout to unlock ${discountPercent}% off your bag.`,
    linkView: "offers",
    meta: { promoCode: code }
  });
  res.status(201).json({ promo: created });
});

app.patch("/api/admin/promos/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid promo ID." });
  }
  const updated = await PromoCode.findByIdAndUpdate(
    req.params.id,
    { active: Boolean(req.body?.active) },
    { new: true }
  ).lean();
  if (!updated) return res.status(404).json({ error: "Promo not found." });
  await logAdminAction(req, "PROMO_TOGGLED", updated.code, updated.active ? "Activated" : "Paused");
  broadcastPromosChanged();
  res.json({ promo: updated });
});

app.delete("/api/admin/promos/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid promo ID." });
  }
  await PromoCode.deleteOne({ _id: req.params.id });
  await logAdminAction(req, "PROMO_DELETED", req.params.id, "Removed promo code");
  broadcastPromosChanged();
  res.json({ ok: true });
});

app.patch("/api/admin/orders/:id/status", requireAdmin, async (req, res) => {
  const status = String(req.body?.status || "");
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: "Invalid order status." });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid order ID." });
  }
  const updated = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true }).lean();
  if (!updated) return res.status(404).json({ error: "Order not found." });
  await logAdminAction(req, "ORDER_STATUS_UPDATED", updated.orderCode, `Marked ${status}`);
  const serialized = serializeOrder(updated);
  broadcastOrderEvent("order_updated", { ...serialized, userId: updated.userId });
  createNotification({
    recipientId: updated.userId,
    type: "status",
    title: `Order #${updated.orderCode} is ${status}`,
    message:
      status === "Packed"
        ? "Your pieces are beautifully wrapped and ready for dispatch."
        : status === "Shipped"
        ? `Your parcel is on the way to ${updated.shippingCity}.`
        : status === "Delivered"
        ? "Your Aayush Fashion order has arrived! Hope you love it."
        : status === "Cancelled"
        ? "Your order status has been updated to Cancelled."
        : `Your order status is now ${status}.`,
    linkView: "orders",
    meta: { orderCode: updated.orderCode }
  });
  res.json({ order: serialized });
});

app.post("/api/admin/products", requireAdmin, async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim();
  const category = String(b.category || "Men").trim();
  const price = Math.max(99, Math.floor(Number(b.price) || 0));
  if (!name || !price) return res.status(400).json({ error: "Product name and valid price required." });

  const img = String(b.image || "/images/men-blazer.jpg").trim();
  const created = await Product.create({
    code: "p" + Date.now().toString(36),
    name,
    category,
    price,
    originalPrice: b.originalPrice ? Math.floor(Number(b.originalPrice)) : null,
    rating: 4.8,
    reviews: 12,
    image: img.startsWith("/") || img.startsWith("http") ? img : `/${img}`,
    imgPos: "center center",
    badge: b.badge ? String(b.badge).trim() : null,
    isNewArrival: Boolean(b.isNew),
    isOffer: Boolean(b.isOffer),
    sizes: Array.isArray(b.sizes) && b.sizes.length ? b.sizes : ["S", "M", "L", "XL"],
    color: String(b.color || "Classic Black").trim(),
    colorHex: String(b.colorHex || "#161412").trim(),
    description: String(b.description || "Curated atelier release from Aayush Fashion.").trim(),
    stock: Math.max(0, Math.floor(Number(b.stock) || 20))
  });
  await logAdminAction(req, "PRODUCT_CREATED", created.code, `${created.name} (₹${created.price})`);
  const serialized = serializeProduct(created);
  broadcastCatalogChanged("created", serialized);
  createNotification({
    recipientRole: "all",
    type: "drop",
    title: `New Arrival: ${created.name}`,
    message: `Just landed in ${created.category} at ₹${created.price.toLocaleString("en-IN")}. Explore it before it sells out.`,
    linkView: "catalog",
    meta: { productId: created.code }
  });
  res.status(201).json({ product: serialized });
});

app.put("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const existing = await Product.findOne({ code: req.params.id });
  if (!existing) return res.status(404).json({ error: "Product not found." });
  const oldPrice = existing.price;
  const oldStock = existing.stock;
  const b = req.body || {};
  if (b.name !== undefined) existing.name = String(b.name).trim();
  if (b.category !== undefined) existing.category = String(b.category).trim();
  if (b.price !== undefined) existing.price = Math.max(99, Math.floor(Number(b.price)));
  if (b.originalPrice !== undefined) existing.originalPrice = b.originalPrice ? Math.floor(Number(b.originalPrice)) : null;
  if (b.badge !== undefined) existing.badge = b.badge ? String(b.badge).trim() : null;
  if (b.isNew !== undefined) existing.isNewArrival = Boolean(b.isNew);
  if (b.isOffer !== undefined) existing.isOffer = Boolean(b.isOffer);
  if (b.stock !== undefined) existing.stock = Math.max(0, Math.floor(Number(b.stock)));
  if (b.color !== undefined) existing.color = String(b.color).trim();
  if (b.description !== undefined) existing.description = String(b.description).trim();
  await existing.save();
  const alertsTriggered = await checkAndTriggerAlerts(existing, oldPrice, oldStock);
  await logAdminAction(req, "PRODUCT_UPDATED", existing.code, `${existing.name} (₹${existing.price}, stock ${existing.stock})`);
  const serialized = serializeProduct(existing);
  broadcastCatalogChanged("updated", serialized);
  broadcastStockUpdate([{ id: existing.code, stock: existing.stock }]);
  res.json({ product: serialized, alertsTriggered });
});

app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const del = await Product.deleteOne({ code: req.params.id });
  if (del.deletedCount === 0) return res.status(404).json({ error: "Product not found." });
  await logAdminAction(req, "PRODUCT_DELETED", req.params.id, "Removed from catalog");
  broadcastCatalogChanged("deleted", { id: req.params.id });
  res.json({ ok: true });
});

// =============================================================
// REAL-TIME ORDER STATUS PUSH (SERVER-SENT EVENTS)
// =============================================================
app.get("/api/events/orders", (req, res) => {
  const orderCode = req.query.orderCode ? String(req.query.orderCode) : null;
  const tokenFromQuery = req.query.token ? String(req.query.token) : "";
  let role = req.user?.role || "public";
  let userId = req.user?.id || null;

  if (!req.user && tokenFromQuery) {
    const payload = verifyToken(tokenFromQuery);
    if (payload?.sub) {
      userId = String(payload.sub);
      role = payload.role || "customer";
    }
  }
  registerSSE(req, res, { orderCode, userId, role });
});

// =============================================================
// REAL-TIME NOTIFICATIONS API
// =============================================================
function buildNotificationQuery(user) {
  const uid = String(user.id);
  const or = [{ recipientId: user.id }, { recipientRole: "all" }];
  if (user.role === "admin") or.push({ recipientRole: "admin" });
  return {
    $or: or,
    dismissedBy: { $ne: uid }
  };
}

app.get("/api/notifications", requireAuth, async (req, res) => {
  const uid = String(req.user.id);
  const filter = buildNotificationQuery(req.user);
  const [rows, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(40).lean(),
    Notification.countDocuments({ ...filter, readBy: { $ne: uid } })
  ]);
  res.json({
    notifications: rows.map((d) => serializeNotification(d, uid)),
    unreadCount
  });
});

app.patch("/api/notifications/:id/read", requireAuth, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid notification ID." });
  }
  const uid = String(req.user.id);
  await Notification.updateOne(
    { _id: req.params.id, ...buildNotificationQuery(req.user) },
    { $addToSet: { readBy: uid } }
  );
  broadcastNotificationSync(uid, "notification:read", { id: req.params.id });
  res.json({ ok: true });
});

app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  const uid = String(req.user.id);
  await Notification.updateMany(
    { ...buildNotificationQuery(req.user), readBy: { $ne: uid } },
    { $addToSet: { readBy: uid } }
  );
  broadcastNotificationSync(uid, "notification:read_all", {});
  res.json({ ok: true });
});

app.delete("/api/notifications/:id", requireAuth, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid notification ID." });
  }
  const uid = String(req.user.id);
  const doc = await Notification.findById(req.params.id);
  if (!doc) return res.json({ ok: true });
  if (doc.recipientRole === "customer" && String(doc.recipientId || "") === uid) {
    await Notification.deleteOne({ _id: doc._id });
  } else {
    await Notification.updateOne({ _id: doc._id }, { $addToSet: { dismissedBy: uid, readBy: uid } });
  }
  broadcastNotificationSync(uid, "notification:dismissed", { id: req.params.id });
  res.json({ ok: true });
});

app.delete("/api/notifications", requireAuth, async (req, res) => {
  const uid = String(req.user.id);
  await Notification.deleteMany({ recipientRole: "customer", recipientId: req.user.id });
  await Notification.updateMany(
    {
      $or: req.user.role === "admin" ? [{ recipientRole: "all" }, { recipientRole: "admin" }] : [{ recipientRole: "all" }]
    },
    { $addToSet: { dismissedBy: uid, readBy: uid } }
  );
  broadcastNotificationSync(uid, "notification:cleared", {});
  res.json({ ok: true });
});

// =============================================================
// PRICE DROP & BACK-IN-STOCK ALERTS
// =============================================================
app.post("/api/alerts", aiLimiter, async (req, res) => {
  const validated = validateAlertInput(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });
  const { email, productCode, alertType, targetPrice } = validated.data;

  const prod = await Product.findOne({ code: productCode }).lean();
  if (!prod) return res.status(404).json({ error: "Product not found." });

  const existing = await PriceStockAlert.findOne({
    email,
    productCode,
    alertType,
    notified: false
  });
  if (existing) {
    return res.json({
      ok: true,
      alreadySubscribed: true,
      message: `You already have an active ${alertType === "price_drop" ? "price-drop" : "back-in-stock"} alert for ${prod.name}.`,
      alert: existing
    });
  }

  const created = await PriceStockAlert.create({
    userId: req.user ? req.user.id : null,
    email,
    productCode: prod.code,
    productName: prod.name,
    alertType,
    targetPrice: targetPrice || (alertType === "price_drop" ? Math.round(prod.price * 0.9) : null),
    originalPriceAtSignup: prod.price
  });

  if (req.user?.id) {
    createNotification({
      recipientId: req.user.id,
      type: "alert",
      title: alertType === "price_drop" ? "Price-Drop Alert Active" : "Back-in-Stock Alert Active",
      message: `We'll alert you right here & by email when ${prod.name} ${alertType === "price_drop" ? `drops to ₹${created.targetPrice.toLocaleString("en-IN")}` : "is restocked"}.`,
      linkView: "profile",
      meta: { productId: prod.code }
    });
  }

  res.status(201).json({
    ok: true,
    message:
      alertType === "price_drop"
        ? `Price-drop alert set! We'll notify ${email} when ${prod.name} drops below ₹${created.targetPrice.toLocaleString("en-IN")}.`
        : `Back-in-stock alert set! We'll notify ${email} as soon as ${prod.name} is restocked.`,
    alert: created
  });
});

app.get("/api/alerts/mine", requireAuth, async (req, res) => {
  const rows = await PriceStockAlert.find({
    $or: [{ userId: req.user.id }, { email: req.user.email.toLowerCase() }]
  })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ alerts: rows });
});

app.get("/api/admin/alerts", requireAdmin, async (_req, res) => {
  const rows = await PriceStockAlert.find({}).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ alerts: rows });
});

app.delete("/api/admin/alerts/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid alert ID." });
  }
  await PriceStockAlert.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// =============================================================
// SEMANTIC / HYBRID FASHION SEARCH
// =============================================================
app.get("/api/search/semantic", async (req, res) => {
  const query = String(req.query.q || "").trim();
  const docs = await Product.find({}).lean();
  const catalog = docs.map(serializeProduct);
  if (!query) {
    return res.json({ query: "", inferredBudget: null, inferredCategory: null, results: catalog });
  }
  const result = semanticSearchProducts(catalog, query, { limit: 24 });
  res.json(result);
});

// =============================================================
// AI FEATURES SUITE (GEMINI FUNCTION CALLING + VISION + FALLBACK)
// =============================================================
app.post("/api/ai/visual-search", aiLimiter, async (req, res) => {
  const { imageBase64, mimeType, filename, hint } = req.body || {};
  if (!imageBase64 && !hint && !filename) {
    return res.status(400).json({ error: "Please upload an image or provide style keywords." });
  }
  const docs = await Product.find({}).lean();
  const catalog = docs.map(serializeProduct);
  const result = await analyzeVisualSearch({ imageBase64, mimeType, filename, hint, catalog });
  res.json(result);
});

app.get("/api/ai/outfit/:code", aiLimiter, async (req, res) => {
  const anchorDoc = await Product.findOne({ code: req.params.code }).lean();
  if (!anchorDoc) return res.status(404).json({ error: "Product not found." });
  const docs = await Product.find({}).lean();
  const catalog = docs.map(serializeProduct);
  const anchor = serializeProduct(anchorDoc);
  const budget = req.query.budget ? Number(req.query.budget) : null;
  const outfit = buildOutfitFromCatalog(anchor, catalog, budget);
  res.json({ outfit, aiMode: process.env.GEMINI_API_KEY ? "gemini-ready" : "style-engine" });
});

app.post("/api/ai/size-recommend", aiLimiter, (req, res) => {
  const validated = validateSizeRecommendInput(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });
  res.json(recommendSize(validated.data));
});

app.get("/api/ai/reviews/summary", async (req, res) => {
  const productName = String(req.query.productName || "").trim();
  const allReviews = await Review.find({}).sort({ createdAt: -1 }).lean();
  const filtered = productName
    ? allReviews.filter((r) => String(r.productName || "").toLowerCase().includes(productName.toLowerCase()))
    : allReviews;
  const summary = analyzeReviewSentiment(filtered.length ? filtered : allReviews, productName || null);
  res.json({
    ...summary,
    scopedToProduct: Boolean(productName && filtered.length)
  });
});

app.get("/api/admin/ai-copilot", requireAdmin, async (_req, res) => {
  const [products, orders, reviews, promos] = await Promise.all([
    Product.find({}).lean(),
    Order.find({}).lean(),
    Review.find({}).lean(),
    PromoCode.find({}).lean()
  ]);

  const catMap = {};
  const prodCatMap = {};
  products.forEach((p) => {
    prodCatMap[p.code] = p.category;
  });
  let revenue = 0;
  for (const o of orders) {
    if (o.status === "Cancelled") continue;
    revenue += o.total;
    for (const item of o.items || []) {
      const cat = prodCatMap[item.productId] || "Other";
      catMap[cat] = (catMap[cat] || 0) + item.unitPrice * item.quantity;
    }
  }

  const copilot = await generateAdminCopilot({
    stats: { revenue, ordersCount: orders.length, catRevenue: catMap },
    products: products.map(serializeProduct),
    orders,
    reviews,
    promos
  });

  res.json({ ...copilot, liveSSEClients: getSSEClientCount() });
});

// =============================================================
// AI PERSONAL STYLIST CONCIERGE CHATBOT (FUNCTION CALLING + DB)
// =============================================================
app.post("/api/chat", aiLimiter, async (req, res) => {
  const raw = String(req.body?.message || "").trim();
  if (!raw) return res.status(400).json({ error: "Please enter a message." });

  const prodDocs = await Product.find({}).sort({ rating: -1 }).lean();
  const catalog = prodDocs.map(serializeProduct);

  let userContext = null;
  if (req.user) {
    const pastOrders = await Order.find({
      $or: [{ userId: req.user.id }, { customerEmail: req.user.email.toLowerCase() }],
      status: { $ne: "Cancelled" }
    })
      .select("items")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();
    const pastSizes = [...new Set(pastOrders.flatMap((o) => (o.items || []).map((i) => i.size)).filter(Boolean))];
    userContext = {
      name: req.user.name,
      fit: req.user.styleProfile?.fit || "regular",
      heightCm: req.user.styleProfile?.heightCm || null,
      weightKg: req.user.styleProfile?.weightKg || null,
      favoriteCategory: req.user.styleProfile?.favoriteCategory || "",
      pastSizes
    };
  }

  const response = await runStylistChat({
    message: raw,
    catalog,
    userContext,
    trackOrderFn: async (code) => {
      const clean = String(code || "").replace(/^#/, "").trim().toUpperCase();
      const row = await Order.findOne({ orderCode: clean }).lean();
      return row
        ? {
            orderCode: row.orderCode,
            status: row.status,
            paymentStatus: row.paymentStatus || (row.paymentMethod === "cod" ? "COD" : "Paid"),
            total: row.total,
            shippingCity: row.shippingCity
          }
        : null;
    },
    getPromosFn: async () => {
      const rows = await PromoCode.find({ active: true }).lean();
      return rows.map((p) => ({ code: p.code, discountPercent: p.discountPercent, label: p.label }));
    }
  });

  res.json(response);
});

// Express async error handler
app.use((err, _req, res, _next) => {
  console.error("API error:", err);
  res.status(500).json({ error: "Internal server error." });
});

// Serve built React frontend
const CLIENT_DIST = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/images/")) return next();
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

connectDB()
  .then(() => {
    const HOST = process.env.HOST || "0.0.0.0";
    const httpServer = http.createServer(app);
    initSocketIO(httpServer, { verifyToken });
    httpServer.listen(PORT, HOST, () => {
      console.log(`Aayush Fashion API, Socket.IO & App running at http://127.0.0.1:${PORT} (bind ${HOST}, MongoDB Atlas)`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB Atlas:", err.message);
    process.exit(1);
  });
