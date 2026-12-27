const test = require("node:test");
const assert = require("node:assert/strict");
const { computeOrderTotals, FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, buildDefaultSizeStock, sumSizeStock } = require("../services/pricing");
const { LRUCache, estimatePincodeETA } = require("../services/cache");
const { sendEmail } = require("../services/email");
const { generateOtpCode, hashOtpCode, verifyOtpHash } = require("../services/otp");
const {
  stripDangerousKeys,
  createRateLimiter,
  validateEmail,
  validateAlertInput,
  validateSizeRecommendInput
} = require("../middleware/security");
const {
  extractBudget,
  detectCategoryIntent,
  semanticSearchProducts,
  buildOutfitFromCatalog,
  recommendSize,
  analyzeReviewSentiment
} = require("../services/ai");

const SAMPLE_CATALOG = [
  {
    id: "m1",
    name: "Midnight Obsidian Blazer",
    category: "Men",
    price: 4499,
    rating: 4.9,
    color: "Black",
    isOffer: true,
    isNew: true,
    stock: 15,
    description: "Tailored luxury evening blazer for weddings and formal parties."
  },
  {
    id: "w1",
    name: "Ivory Floral Midi Dress",
    category: "Women",
    price: 2799,
    rating: 4.8,
    color: "White",
    isOffer: false,
    isNew: true,
    stock: 10,
    description: "Breezy cotton summer dress for brunch and dates."
  },
  {
    id: "f1",
    name: "Classic Onyx Chelsea Boots",
    category: "Footwear",
    price: 3299,
    rating: 4.7,
    color: "Black",
    isOffer: true,
    isNew: false,
    stock: 8,
    description: "Minimal leather boots for winter and formal outfits."
  },
  {
    id: "a1",
    name: "Champagne Gold Chronograph Watch",
    category: "Accessories",
    price: 1899,
    rating: 4.9,
    color: "Gold",
    isOffer: false,
    isNew: true,
    stock: 20,
    description: "Signature gift watch with clean dial."
  }
];

test("computeOrderTotals applies promo and free shipping threshold accurately", () => {
  const res = computeOrderTotals([{ unitPrice: 2000, qty: 2 }], 0.2);
  assert.equal(res.subtotal, 4000);
  assert.equal(res.discount, 800);
  assert.equal(res.shippingFee, 0);
  assert.equal(res.total, 3200);

  const belowFree = computeOrderTotals([{ unitPrice: 1000, qty: 2 }], 0);
  assert.equal(belowFree.shippingFee, SHIPPING_FEE);
  assert.equal(belowFree.total, 2000 + SHIPPING_FEE);
  assert.ok(FREE_SHIPPING_THRESHOLD === 2999);
});

test("computeOrderTotals clamps extreme promo rates safely", () => {
  const res = computeOrderTotals([{ unitPrice: 1000, qty: 1 }], 5.0);
  assert.equal(res.promoRate, 0.8);
  assert.equal(res.discount, 800);
});

test("stripDangerousKeys removes prototype pollution and NoSQL $ operators", () => {
  const dirty = {
    name: "Test",
    $gt: "",
    nested: { ok: true, $where: "malicious", __proto__: { polluted: true } }
  };
  const clean = stripDangerousKeys(dirty);
  assert.equal(clean.name, "Test");
  assert.equal(Object.hasOwn(clean, "$gt"), false);
  assert.equal(Object.hasOwn(clean.nested, "$where"), false);
  assert.equal(clean.nested.ok, true);
});

test("createRateLimiter blocks excess requests with HTTP 429", () => {
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2, message: "Blocked" });
  const makeRes = () => ({
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  });
  const req = { headers: {}, ip: "127.0.0.1", path: "/api/test" };
  let nextCalls = 0;

  limiter(req, makeRes(), () => { nextCalls += 1; });
  limiter(req, makeRes(), () => { nextCalls += 1; });
  const blockedRes = makeRes();
  limiter(req, blockedRes, () => { nextCalls += 1; });

  assert.equal(nextCalls, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.error, "Blocked");
  assert.ok(blockedRes.headers["Retry-After"]);
});

test("input validators enforce email, alert, and size constraints", () => {
  assert.equal(validateEmail("USER@Example.com"), "user@example.com");
  assert.equal(validateEmail("not-an-email"), null);

  const badAlert = validateAlertInput({ email: "bad", productCode: "m1", alertType: "price_drop" });
  assert.ok(badAlert.error);

  const okAlert = validateAlertInput({
    email: "a@b.com",
    productCode: "m1",
    alertType: "price_drop",
    targetPrice: 2500
  });
  assert.equal(okAlert.data.targetPrice, 2500);

  assert.ok(validateSizeRecommendInput({ heightCm: 50, weightKg: 60 }).error);
  assert.equal(validateSizeRecommendInput({ heightCm: 175, weightKg: 70, fit: "regular" }).data.heightCm, 175);
});

test("semanticSearchProducts understands Hinglish occasion & budget intent", () => {
  assert.equal(extractBudget("shaadi outfit under 5k"), 5000);
  assert.equal(detectCategoryIntent("black leather joota"), "Footwear");

  const res = semanticSearchProducts(SAMPLE_CATALOG, "shaadi black outfit under 5000");
  assert.equal(res.inferredBudget, 5000);
  assert.ok(res.results.length >= 1);
  assert.equal(res.results[0].id, "m1");
});

test("buildOutfitFromCatalog composes a 3-piece discounted look", () => {
  const outfit = buildOutfitFromCatalog(SAMPLE_CATALOG[0], SAMPLE_CATALOG);
  assert.ok(outfit);
  assert.equal(outfit.items.length, 3);
  assert.ok(outfit.bundleTotal < outfit.originalTotal);
  assert.equal(outfit.bundleDiscountPercent, 10);
});

test("recommendSize handles apparel and footwear profiles", () => {
  const apparel = recommendSize({ heightCm: 175, weightKg: 70, fit: "regular", category: "Men" });
  assert.ok(["S", "M", "L"].includes(apparel.recommendedSize));
  assert.ok(apparel.confidence >= 78 && apparel.confidence <= 96);

  const shoe = recommendSize({ heightCm: 175, weightKg: 72, fit: "regular", category: "Footwear" });
  assert.match(shoe.recommendedSize, /^UK \d+$/);
});

test("analyzeReviewSentiment extracts accurate sentiment & summary", () => {
  const pos = analyzeReviewSentiment([
    { rating: 5, quote: "Amazing premium fabric and tailored fit, loved it!" },
    { rating: 5, quote: "Super fast delivery and luxurious finish." }
  ]);
  assert.equal(pos.sentiment, "Positive");
  assert.equal(pos.positivePercent, 100);
  assert.ok(pos.highlights.length > 0);

  const empty = analyzeReviewSentiment([], "Test Blazer");
  assert.equal(empty.totalReviews, 0);
  assert.equal(empty.sentiment, "Neutral");
});

test("computeOrderTotals applies automatic 10% Complete Look bundle discount for 3+ categories", () => {
  const bundleItems = [
    { unitPrice: 4000, qty: 1, category: "Men" },
    { unitPrice: 3000, qty: 1, category: "Footwear" },
    { unitPrice: 2000, qty: 1, category: "Accessories" }
  ];
  const auto = computeOrderTotals(bundleItems, 0);
  assert.equal(auto.bundleEligible, true);
  assert.equal(auto.discountType, "bundle");
  assert.equal(auto.discount, 900);
  assert.equal(auto.total, 8100);

  // Higher promo (20%) overrides 10% bundle (never double-stacks)
  const withPromo = computeOrderTotals(bundleItems, 0.2);
  assert.equal(withPromo.discountType, "promo");
  assert.equal(withPromo.discount, 1800);
  assert.equal(withPromo.total, 7200);
});

test("sendEmail degrades gracefully when RESEND_API_KEY is unset", async () => {
  const prev = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const res = await sendEmail({ to: "test@example.com", subject: "Hi", text: "Hello" });
  assert.equal(res.sent, false);
  assert.equal(res.provider, "none");
  if (prev !== undefined) process.env.RESEND_API_KEY = prev;
});

test("OTP helpers generate 6-digit codes and verify HMAC hashes safely", () => {
  const code = generateOtpCode();
  assert.match(code, /^\d{6}$/);

  const hash = hashOtpCode("User@Example.com", code, "test-secret");
  assert.equal(hash.length, 64);
  assert.notEqual(hash, code);

  assert.equal(verifyOtpHash("user@example.com", code, hash, "test-secret"), true);
  assert.equal(verifyOtpHash("user@example.com", "000000", hash, "test-secret"), false);
  assert.equal(verifyOtpHash("other@example.com", code, hash, "test-secret"), false);
});

test("computeOrderTotals caps rewards redemption at 25% and awards 5% points", () => {
  const res = computeOrderTotals([{ unitPrice: 4000, qty: 1, category: "Men" }], 0, 5000);
  assert.equal(res.pointsRedeemed, 1000); // 25% cap of ₹4000
  assert.equal(res.total, 3000); // free shipping above ₹2999
  assert.equal(res.pointsEarned, 150); // 5% of ₹3000
});

test("computeOrderTotals adds ₹10 COD fee only for non-empty COD orders", () => {
  const cod = computeOrderTotals([{ unitPrice: 3000, qty: 1, category: "Men" }], 0, 0, "cod");
  assert.equal(cod.codFee, 10);
  assert.equal(cod.shippingFee, 0);
  assert.equal(cod.total, 3010);

  const online = computeOrderTotals([{ unitPrice: 3000, qty: 1, category: "Men" }], 0, 0, "razorpay");
  assert.equal(online.codFee, 0);
  assert.equal(online.total, 3000);

  const empty = computeOrderTotals([], 0, 0, "cod");
  assert.equal(empty.codFee, 0);
  assert.equal(empty.shippingFee, 0);
  assert.equal(empty.total, 0);
});

test("buildDefaultSizeStock & sumSizeStock split SKU inventory evenly across sizes", () => {
  const map = buildDefaultSizeStock(["S", "M", "L", "XL"], 10);
  assert.equal(map.S, 3);
  assert.equal(map.M, 3);
  assert.equal(map.L, 2);
  assert.equal(map.XL, 2);
  assert.equal(sumSizeStock(map), 10);
});

test("computeOrderTotals supports Flash Sale discount, Gift Wrap (+₹99), and Gift Card redemption", () => {
  const res = computeOrderTotals(
    [{ unitPrice: 4000, qty: 1, category: "Men" }],
    0,
    0,
    "razorpay",
    { flashDiscountRate: 0.15, giftWrap: true, giftCardBalance: 1000 }
  );
  assert.equal(res.flashDiscount, 600);
  assert.equal(res.giftWrapFee, 99);
  assert.equal(res.shippingFee, 0);
  assert.equal(res.giftCardDiscount, 1000);
  assert.equal(res.total, 2499);
});

test("LRUCache enforces TTL, LRU eviction, prefix invalidation, and hit ratio stats", () => {
  const cache = new LRUCache(2);
  cache.set("products:a", 1, 5000);
  cache.set("products:b", 2, 5000);
  assert.equal(cache.get("products:a"), 1);
  cache.set("storefront", 3, 5000);
  assert.equal(cache.get("products:b"), undefined);
  cache.invalidatePrefix("products:");
  assert.equal(cache.get("products:a"), undefined);
  const st = cache.stats();
  assert.equal(st.hits, 1);
  assert.equal(st.misses, 2);
});

test("estimatePincodeETA returns zone ETA for valid Indian pincodes and rejects invalid ones", () => {
  const bad = estimatePincodeETA("0123");
  assert.ok(bad.error);
  const mum = estimatePincodeETA("400050");
  assert.equal(mum.serviceable, true);
  assert.equal(mum.zone, "Mumbai Metro");
  assert.equal(mum.codAvailable, true);
  assert.ok(mum.etaRange.length > 3);
});
