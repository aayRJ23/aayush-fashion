const crypto = require("crypto");
const mongoose = require("mongoose");
const { User, Product, Order, Review, PromoCode } = require("../models");
const { PRODUCTS, CUSTOMER_REVIEWS } = require("../seed/catalog");
const { buildDefaultSizeStock, sumSizeStock } = require("../services/pricing");

const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 24
    ? process.env.JWT_SECRET
    : crypto.randomBytes(48).toString("hex");

// Secure scrypt password hashing
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// Compact HMAC-SHA256 JWT
const base64url = (buf) =>
  Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

function signToken(payload, expiresInSeconds = 60 * 60 * 24 * 7) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const sig = base64url(
    crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = base64url(
    crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function serializeProduct(doc) {
  if (!doc) return null;
  const p = doc.toObject ? doc.toObject() : doc;
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["One Size"];
  const hasSizeStock = p.sizeStock && typeof p.sizeStock === "object" && Object.keys(p.sizeStock).length > 0;
  const sizeStock = hasSizeStock
    ? Object.fromEntries(sizes.map((s) => [s, Math.max(0, Math.floor(Number(p.sizeStock[s]) || 0))]))
    : buildDefaultSizeStock(sizes, p.stock ?? 25);
  const stock = hasSizeStock ? sumSizeStock(sizeStock) : (p.stock ?? 25);
  return {
    id: p.code,
    name: p.name,
    category: p.category,
    price: p.price,
    originalPrice: p.originalPrice ?? null,
    rating: Number(p.rating),
    reviews: p.reviews,
    image: p.image.startsWith("/") || p.image.startsWith("http") ? p.image : `/${p.image}`,
    imgPos: p.imgPos || "center center",
    badge: p.badge || null,
    isNew: Boolean(p.isNewArrival),
    isOffer: Boolean(p.isOffer),
    sizes,
    sizeStock,
    color: p.color,
    colorHex: p.colorHex,
    description: p.description,
    stock
  };
}

function serializeOrder(doc) {
  const o = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(o._id),
    orderCode: o.orderCode,
    customerName: o.customerName,
    customerEmail: o.customerEmail,
    customerPhone: o.customerPhone,
    shippingCity: o.shippingCity,
    shippingAddress: o.shippingAddress,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus || (o.paymentMethod === "cod" ? "COD" : "Paid"),
    paymentGateway: o.paymentGateway || "demo",
    paymentChannel: o.paymentChannel || null,
    razorpayOrderId: o.razorpayOrderId || null,
    razorpayPaymentId: o.razorpayPaymentId || null,
    paidAt: o.paidAt ? new Date(o.paidAt).toLocaleString("en-IN") : null,
    promoCode: o.promoCode,
    subtotal: o.subtotal,
    discount: o.discount,
    pointsRedeemed: o.pointsRedeemed || 0,
    pointsEarned: o.pointsEarned || 0,
    shippingFee: o.shippingFee,
    codFee: o.codFee || 0,
    giftWrap: Boolean(o.giftWrap),
    giftWrapFee: o.giftWrapFee || 0,
    giftNote: o.giftNote || "",
    giftCardCode: o.giftCardCode || null,
    giftCardDiscount: o.giftCardDiscount || 0,
    flashDiscount: o.flashDiscount || 0,
    flashSaleTitle: o.flashSaleTitle || null,
    total: o.total,
    status: o.status,
    cancelledAt: o.cancelledAt ? new Date(o.cancelledAt).toLocaleString("en-IN") : null,
    cancelReason: o.cancelReason || null,
    returnRequest: o.returnRequest?.status
      ? {
          type: o.returnRequest.type,
          reason: o.returnRequest.reason,
          status: o.returnRequest.status,
          requestedAt: o.returnRequest.requestedAt
            ? new Date(o.returnRequest.requestedAt).toLocaleString("en-IN")
            : null,
          resolvedAt: o.returnRequest.resolvedAt
            ? new Date(o.returnRequest.resolvedAt).toLocaleString("en-IN")
            : null,
          adminNote: o.returnRequest.adminNote || ""
        }
      : null,
    createdAt: o.createdAt ? new Date(o.createdAt).toLocaleString("en-IN") : "",
    items: o.items || []
  };
}

function serializeReview(doc) {
  const r = doc.toObject ? doc.toObject() : doc;
  const votes = Array.isArray(r.helpfulVotes) ? r.helpfulVotes : [];
  return {
    id: String(r._id),
    name: r.name,
    city: r.city,
    product_name: r.productName,
    rating: r.rating,
    quote: r.quote,
    verifiedPurchase: Boolean(r.verifiedPurchase),
    photoData: r.photoData || null,
    helpfulCount: votes.length,
    helpfulVotes: votes,
    createdAt: r.createdAt
  };
}

async function seedIfEmpty() {
  if ((await Product.countDocuments()) === 0) {
    await Product.insertMany(
      PRODUCTS.map((p) => ({
        code: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        originalPrice: p.originalPrice || null,
        rating: p.rating,
        reviews: p.reviews,
        image: p.image.startsWith("/") ? p.image : `/${p.image}`,
        imgPos: p.imgPos || "center center",
        badge: p.badge || null,
        isNewArrival: Boolean(p.isNew),
        isOffer: Boolean(p.isOffer),
        sizes: p.sizes || ["One Size"],
        color: p.color || "Classic",
        colorHex: p.colorHex || "#161412",
        description: p.description || "",
        stock: 24 + (p.name.length % 19)
      }))
    );
    console.log("Seeded 34 products into MongoDB Atlas.");
  }

  if ((await Review.countDocuments()) === 0) {
    await Review.insertMany(
      CUSTOMER_REVIEWS.map((r) => ({
        name: r.name,
        city: r.city,
        productName: r.product,
        rating: r.rating,
        quote: r.quote
      }))
    );
    console.log("Seeded customer reviews into MongoDB Atlas.");
  }

  if ((await User.countDocuments()) === 0) {
    await User.insertMany([
      {
        name: "Aayush Demo",
        email: "demo@aayushfashion.com",
        passwordHash: hashPassword("Demo@1234"),
        role: "customer"
      },
      {
        name: "Studio Admin",
        email: "admin@aayushfashion.com",
        passwordHash: hashPassword("Admin@1234"),
        role: "admin"
      }
    ]);
    console.log("Seeded demo customer & admin accounts into MongoDB Atlas.");
  }

  if ((await Order.countDocuments()) === 0) {
    const demoUser = await User.findOne({ email: "demo@aayushfashion.com" });
    await Order.insertMany([
      {
        orderCode: "AF-854210",
        userId: demoUser ? demoUser._id : null,
        customerName: "Aayush Demo",
        customerEmail: "demo@aayushfashion.com",
        customerPhone: "+91 98765 43210",
        shippingCity: "Mumbai, 400050",
        shippingAddress: "42 Linking Road, Bandra West",
        paymentMethod: "card",
        promoCode: "AAYUSH20",
        subtotal: 12398,
        discount: 2480,
        shippingFee: 0,
        total: 9918,
        status: "Shipped",
        items: [
          {
            productId: "m1",
            name: "Navy Tailored Suit Blazer",
            image: "/images/men-blazer.jpg",
            size: "L",
            quantity: 1,
            unitPrice: 6499
          },
          {
            productId: "m2",
            name: "Terracotta Structured Blazer",
            image: "/images/men-blazer-2.jpg",
            size: "L",
            quantity: 1,
            unitPrice: 5899
          }
        ]
      },
      {
        orderCode: "AF-741902",
        userId: demoUser ? demoUser._id : null,
        customerName: "Ananya Sharma",
        customerEmail: "ananya@example.com",
        customerPhone: "+91 98111 22334",
        shippingCity: "New Delhi, 110003",
        shippingAddress: "18 Khan Market, Rabindra Nagar",
        paymentMethod: "upi",
        promoCode: null,
        subtotal: 7999,
        discount: 0,
        shippingFee: 0,
        total: 7999,
        status: "Delivered",
        items: [
          {
            productId: "w5",
            name: "Powder Blue Wool Overcoat",
            image: "/images/women-editorial.jpg",
            size: "M",
            quantity: 1,
            unitPrice: 7999
          }
        ]
      }
    ]);
    console.log("Seeded 2 sample orders into MongoDB Atlas.");
  }

  if ((await PromoCode.countDocuments()) === 0) {
    await PromoCode.insertMany([
      { code: "AAYUSH20", discountPercent: 20, label: "Seasonal 20% Off", active: true },
      { code: "WELCOME10", discountPercent: 10, label: "Welcome First Order", active: true }
    ]);
    console.log("Seeded promo codes into MongoDB Atlas.");
  }
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is missing in server/.env");
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 12000 });
  console.log("Connected to MongoDB Atlas database:", mongoose.connection.name);
  await seedIfEmpty();
}

module.exports = {
  connectDB,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  serializeProduct,
  serializeOrder,
  serializeReview
};
