const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { User, Product, Order, Review, Newsletter, PromoCode } = require("./models");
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

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const PROMO_CODES = {
  AAYUSH20: 0.2,
  WELCOME10: 0.1
};
const FREE_SHIPPING_THRESHOLD = 2999;
const SHIPPING_FEE = 149;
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

async function prepareOrderInput(body) {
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
  const discount = Math.round(subtotal * promoRate);
  const afterDiscount = Math.max(0, subtotal - discount);
  const shippingFee = afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total = afterDiscount + shippingFee;

  return {
    name,
    email,
    phone,
    city,
    address,
    resolvedItems,
    promoCode: promoRate > 0 ? normalizedPromo : null,
    subtotal,
    discount,
    shippingFee,
    total,
    orderCode: "AF-" + crypto.randomInt(100000, 999999)
  };
}

async function decrementOrderStock(orderItems) {
  for (const item of orderItems || []) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    await Product.updateOne(
      { code: item.productId, stock: { $gte: qty } },
      { $inc: { stock: -qty } }
    );
  }
}

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Attach authenticated user if Bearer token is valid
async function authOptional(req, _res, next) {
  try {
    const header = req.headers.authorization || "";
    if (header.startsWith("Bearer ")) {
      const payload = verifyToken(header.slice(7));
      if (payload?.sub && mongoose.Types.ObjectId.isValid(payload.sub)) {
        const user = await User.findById(payload.sub).select("name email role createdAt").lean();
        if (user) {
          req.user = {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role
          };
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

app.get("/api/products/:id", async (req, res) => {
  const doc = await Product.findOne({ code: req.params.id }).lean();
  if (!doc) return res.status(404).json({ error: "Product not found." });
  res.json({ product: serializeProduct(doc) });
});

// =============================================================
// AUTH
// =============================================================
app.post("/api/auth/register", async (req, res) => {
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
  res.status(201).json({ token, user });
});

app.post("/api/auth/login", async (req, res) => {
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

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// =============================================================
// REVIEWS & NEWSLETTER
// =============================================================
app.get("/api/reviews", async (_req, res) => {
  const rows = await Review.find().sort({ createdAt: -1 }).limit(12).lean();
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
  const created = await Review.create({
    userId: req.user.id,
    name: req.user.name,
    city,
    productName,
    rating,
    quote
  });
  res.status(201).json({ review: serializeReview(created) });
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

app.post("/api/payments/razorpay/create-order", async (req, res) => {
  const prep = await prepareOrderInput(req.body);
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
    shippingFee: prep.shippingFee,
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

  res.status(201).json({
    mode: gateway,
    isTestMode: cfg.isTestMode,
    keyId: cfg.keyId,
    razorpayOrderId,
    amount: amountPaise,
    currency: "INR",
    qrPayload,
    order: serializeOrder(order)
  });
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
    await decrementOrderStock(updated.items);
    return res.json({ ok: true, order: serializeOrder(updated) });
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
app.post("/api/orders", async (req, res) => {
  const prep = await prepareOrderInput(req.body);
  if (prep.error) return res.status(prep.status).json({ error: prep.error });

  const requestedMethod = req.body?.paymentMethod;
  const safeMethod = ["cod", "card", "upi"].includes(requestedMethod) ? requestedMethod : "cod";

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
    shippingFee: prep.shippingFee,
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

  await decrementOrderStock(order.items);
  res.status(201).json({ order: serializeOrder(order) });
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
app.get("/api/admin/stats", requireAdmin, async (_req, res) => {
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
    allProducts
  ] = await Promise.all([
    Order.aggregate([
      { $match: { status: { $ne: "Cancelled" }, paymentStatus: { $nin: ["Pending", "Failed"] } } },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } }
    ]),
    Order.countDocuments(),
    Product.countDocuments(),
    User.countDocuments(),
    Newsletter.countDocuments(),
    Review.countDocuments(),
    Product.find({ stock: { $lte: 26 } }).sort({ stock: 1 }).limit(6).lean(),
    Order.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.find({ status: { $ne: "Cancelled" }, paymentStatus: { $nin: ["Pending", "Failed"] } }).sort({ createdAt: 1 }).lean(),
    Product.find().lean()
  ]);

  const revenue = revAgg[0]?.total || 0;
  const nonCancelledCount = revAgg[0]?.count || 0;
  const avgOrderValue = nonCancelledCount ? Math.round(revenue / nonCancelledCount) : 0;

  // Build department revenue & inventory mix
  const prodCatMap = Object.fromEntries(allProducts.map((p) => [p.code, p.category]));
  const catRevenue = { Men: 0, Women: 0, Kids: 0, Footwear: 0, Accessories: 0 };
  const catStock = { Men: 0, Women: 0, Kids: 0, Footwear: 0, Accessories: 0 };
  for (const p of allProducts) {
    if (catStock[p.category] !== undefined) catStock[p.category] += p.stock || 0;
  }
  for (const ord of allOrders) {
    for (const item of ord.items || []) {
      const cat = prodCatMap[item.productId];
      if (cat && catRevenue[cat] !== undefined) {
        catRevenue[cat] += item.unitPrice * item.quantity;
      }
    }
  }

  // Recent 6 orders for overview widget
  const recentOrders = [...allOrders].reverse().slice(0, 5).map(serializeOrder);

  // Payment method breakdown
  const payMix = { razorpay: 0, card: 0, upi: 0, cod: 0 };
  for (const ord of allOrders) {
    if (payMix[ord.paymentMethod] !== undefined) payMix[ord.paymentMethod] += 1;
  }

  res.json({
    revenue,
    avgOrderValue,
    ordersCount,
    productsCount,
    usersCount,
    newsletterCount,
    reviewsCount,
    lowStock: lowStockDocs.map(serializeProduct),
    byStatus: Object.fromEntries(statusAgg.map((s) => [s._id, s.count])),
    catRevenue,
    catStock,
    payMix,
    recentOrders
  });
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
  res.json({ promo: updated });
});

app.delete("/api/admin/promos/:id", requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: "Invalid promo ID." });
  }
  await PromoCode.deleteOne({ _id: req.params.id });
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
  res.json({ order: serializeOrder(updated) });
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
  res.status(201).json({ product: serializeProduct(created) });
});

app.put("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const existing = await Product.findOne({ code: req.params.id });
  if (!existing) return res.status(404).json({ error: "Product not found." });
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
  res.json({ product: serializeProduct(existing) });
});

app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const del = await Product.deleteOne({ code: req.params.id });
  if (del.deletedCount === 0) return res.status(404).json({ error: "Product not found." });
  res.json({ ok: true });
});

// =============================================================
// LIVE MONGODB ATLAS CONCIERGE CHATBOT
// =============================================================
app.post("/api/chat", async (req, res) => {
  const raw = String(req.body?.message || "").trim();
  const q = raw.toLowerCase();

  const orderMatch = raw.match(/#?AF-(\d{4,6})/i);
  if (orderMatch) {
    const code = `AF-${orderMatch[1]}`;
    const row = await Order.findOne({ orderCode: code }).lean();
    if (row) {
      return res.json({
        reply: `Order **#${row.orderCode}** MongoDB Atlas se mil gaya!\nStatus: **${row.status}**\nTotal: ₹${row.total.toLocaleString("en-IN")} • City: ${row.shippingCity}`,
        actions: [{ label: "Open My Orders", type: "view", value: "orders" }]
      });
    }
    return res.json({
      reply: `Atlas database mein **#${code}** nahi mila. Sample tracking ID **#AF-854210** try karo!`,
      actions: [{ label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" }]
    });
  }

  if (/^(hi|hello|hey|namaste|hii+|yo|hola)\b/.test(q)) {
    return res.json({
      reply: "Namaste! Main **Aayush Stylist** hoon — live **MongoDB Atlas** database se connected concierge. Outfits, offers, sizes, ya real order tracking — kya help karun?",
      actions: [
        { label: "Best Offers", type: "prompt", value: "Show best offers" },
        { label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" }
      ]
    });
  }

  if (/(offer|sale|discount|promo|coupon|code|deal|aayush20|welcome10)/.test(q)) {
    const deals = await Product.find({ isOffer: true }).sort({ rating: -1 }).limit(3).lean();
    return res.json({
      reply: "Abhi 2 live demo codes chal rahe hain: **AAYUSH20** (20% off) & **WELCOME10** (10% off). Top markdown picks:",
      products: deals.map(serializeProduct),
      actions: [
        { label: "Apply AAYUSH20", type: "promo", value: "AAYUSH20" },
        { label: "Apply WELCOME10", type: "promo", value: "WELCOME10" }
      ]
    });
  }

  const catMap = [
    ["Men", /\b(men|mens|man|blazer|shirt|jacket|jeans|suit)\b/],
    ["Women", /\b(women|womens|woman|dress|gown|coat|poncho|lady|ladies)\b/],
    ["Kids", /\b(kid|kids|child|baby|toddler|frock|romper)\b/],
    ["Footwear", /\b(shoe|shoes|sneaker|sneakers|boot|boots|heel|heels|footwear|runner|oxford)\b/],
    ["Accessories", /\b(bag|handbag|tote|watch|sunglass|belt|necklace|jewel|accessor)/]
  ];
  for (const [cat, re] of catMap) {
    if (re.test(q)) {
      const items = await Product.find({ category: cat }).sort({ rating: -1, reviews: -1 }).limit(3).lean();
      return res.json({
        reply: `${cat} collection se MongoDB Atlas ke top-rated pieces:`,
        products: items.map(serializeProduct),
        actions: [{ label: `Browse All ${cat}`, type: "category", value: cat }]
      });
    }
  }

  if (/(ship|shipping|deliver|return|exchange|refund|free)/.test(q)) {
    return res.json({
      reply: "**Shipping & Returns:** ₹2,999+ ke orders par free express shipping (warna ₹149). 14-day complimentary exchange available."
    });
  }

  if (/(size|fit|chart|medium|large|small|xl)/.test(q)) {
    return res.json({
      reply: "**Quick Size Guide:** XS (34\") • S (36-38\") • M (39-40\") • L (41-42\") • XL (43-45\"). Relaxed fit ke liye ek size up chuno!"
    });
  }

  if (/(track|order|status)/.test(q)) {
    return res.json({
      reply: "Real MongoDB Atlas order status dekhne ke liye ID bhejo — jaise **#AF-854210**!",
      actions: [
        { label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" },
        { label: "Open My Orders", type: "view", value: "orders" }
      ]
    });
  }

  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length) {
    const regexes = words.map((w) => new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
    const matches = await Product.find({
      $or: regexes.flatMap((re) => [{ name: re }, { category: re }, { color: re }])
    })
      .limit(3)
      .lean();
    if (matches.length) {
      return res.json({
        reply: "Live Atlas catalog mein mujhe yeh matching pieces mile:",
        products: matches.map(serializeProduct)
      });
    }
  }

  return res.json({
    reply: "Try poochhna: **\"Offers\"**, **\"Men\"**, **\"Women\"**, **\"Kids\"**, **\"Footwear\"**, **\"Shipping\"**, ya **\"Track #AF-854210\"**!",
    actions: [
      { label: "Offers", type: "prompt", value: "Show best offers" },
      { label: "New Arrivals", type: "category", value: "All" }
    ]
  });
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
    app.listen(PORT, HOST, () => {
      console.log(`Aayush Fashion API & App running at http://127.0.0.1:${PORT} (bind ${HOST}, MongoDB Atlas)`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB Atlas:", err.message);
    process.exit(1);
  });
