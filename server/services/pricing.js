// Pure pricing helpers shared by Express checkout routes & automated tests
const FREE_SHIPPING_THRESHOLD = 2999;
const SHIPPING_FEE = 149;
const COD_FEE = 10;
const GIFT_WRAP_FEE = 99;
const BUNDLE_MIN_CATEGORIES = 3;
const BUNDLE_DISCOUNT_RATE = 0.1;
const REWARDS_EARN_RATE = 0.05; // 5% rewards earned on every order
const REWARDS_MAX_REDEEM_RATIO = 0.25; // max 25% of order payable via points

function buildDefaultSizeStock(sizes = ["One Size"], totalStock = 25) {
  const list = Array.isArray(sizes) && sizes.length ? sizes : ["One Size"];
  const safeTotal = Math.max(0, Math.floor(Number(totalStock) || 0));
  const base = Math.floor(safeTotal / list.length);
  let rem = safeTotal - base * list.length;
  const result = {};
  for (const sz of list) {
    result[String(sz)] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
  }
  return result;
}

function sumSizeStock(sizeStock = {}) {
  return Object.values(sizeStock || {}).reduce((s, v) => s + Math.max(0, Math.floor(Number(v) || 0)), 0);
}

function computeOrderTotals(
  lineItems,
  promoRate = 0,
  pointsToRedeem = 0,
  paymentMethod = "razorpay",
  extras = {}
) {
  const safePromoRate = Math.min(0.8, Math.max(0, Number(promoRate) || 0));
  const safeFlashRate = Math.min(0.7, Math.max(0, Number(extras?.flashDiscountRate) || 0));
  const giftWrap = Boolean(extras?.giftWrap);
  const giftCardBalance = Math.max(0, Math.floor(Number(extras?.giftCardBalance) || 0));
  const items = lineItems || [];

  const subtotal = items.reduce((sum, item) => {
    const unit = Math.max(0, Number(item.unitPrice) || 0);
    const qty = Math.min(20, Math.max(1, Math.floor(Number(item.qty ?? item.quantity) || 1)));
    return sum + unit * qty;
  }, 0);

  const distinctCategories = new Set(
    items.map((i) => String(i.category || "").trim()).filter(Boolean)
  );
  const bundleEligible = distinctCategories.size >= BUNDLE_MIN_CATEGORIES;
  const bundleRate = bundleEligible ? BUNDLE_DISCOUNT_RATE : 0;

  // Apply the best single privilege (promo code vs Complete Look 10% bundle)
  const useBundle = bundleRate > safePromoRate;
  const effectiveRate = useBundle ? bundleRate : safePromoRate;
  const discountType = effectiveRate === 0 ? "none" : useBundle ? "bundle" : "promo";

  const flashDiscount = safeFlashRate > 0 ? Math.round(subtotal * safeFlashRate) : 0;
  const afterFlash = Math.max(0, subtotal - flashDiscount);
  const discount = Math.round(afterFlash * effectiveRate);
  const afterDiscount = Math.max(0, afterFlash - discount);
  const maxRedeemable = Math.floor(afterDiscount * REWARDS_MAX_REDEEM_RATIO);
  const pointsRedeemed = Math.min(maxRedeemable, Math.max(0, Math.floor(Number(pointsToRedeem) || 0)));
  const afterPoints = Math.max(0, afterDiscount - pointsRedeemed);
  const shippingFee = subtotal === 0 || afterPoints >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const codFee = subtotal > 0 && paymentMethod === "cod" ? COD_FEE : 0;
  const giftWrapFee = subtotal > 0 && giftWrap ? GIFT_WRAP_FEE : 0;
  const preGiftCardTotal = afterPoints + shippingFee + codFee + giftWrapFee;
  const giftCardDiscount = Math.min(preGiftCardTotal, giftCardBalance);
  const total = Math.max(0, preGiftCardTotal - giftCardDiscount);
  const pointsEarned = Math.floor(total * REWARDS_EARN_RATE);

  return {
    subtotal,
    flashDiscount,
    discount,
    pointsRedeemed,
    pointsEarned,
    discountType,
    bundleEligible,
    bundleDiscountPercent: bundleEligible ? Math.round(BUNDLE_DISCOUNT_RATE * 100) : 0,
    shippingFee,
    codFee,
    giftWrapFee,
    giftCardDiscount,
    total,
    promoRate: safePromoRate,
    effectiveRate
  };
}

module.exports = {
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_FEE,
  COD_FEE,
  GIFT_WRAP_FEE,
  BUNDLE_MIN_CATEGORIES,
  BUNDLE_DISCOUNT_RATE,
  REWARDS_EARN_RATE,
  REWARDS_MAX_REDEEM_RATIO,
  buildDefaultSizeStock,
  sumSizeStock,
  computeOrderTotals
};
