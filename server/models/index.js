const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    authProvider: { type: String, enum: ["email", "google", "otp"], default: "email" },
    phone: { type: String, default: "", trim: true },
    address: {
      street: { type: String, default: "", trim: true },
      city: { type: String, default: "", trim: true },
      state: { type: String, default: "", trim: true },
      pincode: { type: String, default: "", trim: true }
    },
    styleProfile: {
      fit: {
        type: String,
        enum: ["slim", "regular", "relaxed", "oversized"],
        default: "regular"
      },
      heightCm: { type: Number, default: null },
      weightKg: { type: Number, default: null },
      favoriteCategory: {
        type: String,
        enum: ["Men", "Women", "Kids", "Footwear", "Accessories", ""],
        default: ""
      }
    },
    addresses: {
      type: [
        {
          label: { type: String, default: "Home", trim: true },
          street: { type: String, required: true, trim: true },
          city: { type: String, required: true, trim: true },
          state: { type: String, default: "", trim: true },
          pincode: { type: String, default: "", trim: true },
          isDefault: { type: Boolean, default: false }
        }
      ],
      default: []
    },
    wishlist: { type: [String], default: [] },
    savedCart: {
      type: [
        {
          productId: { type: String, required: true },
          name: { type: String, default: "" },
          price: { type: Number, default: 0 },
          image: { type: String, default: "" },
          size: { type: String, default: "One Size" },
          qty: { type: Number, default: 1 }
        }
      ],
      default: []
    },
    cartUpdatedAt: { type: Date, default: null },
    cartReminderSentAt: { type: Date, default: null },
    rewardsPoints: { type: Number, default: 0, min: 0 },
    rewardsHistory: {
      type: [
        {
          type: { type: String, enum: ["earn", "redeem"], required: true },
          points: { type: Number, required: true },
          orderCode: { type: String, default: "" },
          note: { type: String, default: "" },
          createdAt: { type: Date, default: Date.now }
        }
      ],
      default: []
    }
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ["Men", "Women", "Kids", "Footwear", "Accessories"],
      index: true
    },
    price: { type: Number, required: true, min: 1 },
    originalPrice: { type: Number, default: null },
    rating: { type: Number, default: 4.8 },
    reviews: { type: Number, default: 12 },
    image: { type: String, required: true },
    imgPos: { type: String, default: "center center" },
    badge: { type: String, default: null },
    isNewArrival: { type: Boolean, default: false },
    isOffer: { type: Boolean, default: false },
    sizes: { type: [String], default: ["S", "M", "L", "XL"] },
    color: { type: String, default: "Classic" },
    colorHex: { type: String, default: "#161412" },
    description: { type: String, default: "" },
    stock: { type: Number, default: 25, min: 0 },
    sizeStock: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    image: { type: String, required: true },
    size: { type: String, default: "One Size" },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderCode: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true, lowercase: true },
    customerPhone: { type: String, required: true },
    shippingCity: { type: String, required: true },
    shippingAddress: { type: String, required: true },
    paymentMethod: { type: String, enum: ["razorpay", "card", "upi", "cod"], default: "razorpay" },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed", "COD"],
      default: "Pending"
    },
    paymentGateway: {
      type: String,
      enum: ["razorpay-test", "sandbox-test", "cod", "demo"],
      default: "demo"
    },
    paymentChannel: { type: String, default: null },
    razorpayOrderId: { type: String, default: null, index: true },
    razorpayPaymentId: { type: String, default: null },
    razorpaySignature: { type: String, default: null },
    paidAt: { type: Date, default: null },
    promoCode: { type: String, default: null },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    pointsRedeemed: { type: Number, default: 0 },
    pointsEarned: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    giftWrap: { type: Boolean, default: false },
    giftWrapFee: { type: Number, default: 0 },
    giftNote: { type: String, default: "" },
    giftCardCode: { type: String, default: null },
    giftCardDiscount: { type: Number, default: 0 },
    flashDiscount: { type: Number, default: 0 },
    flashSaleTitle: { type: String, default: null },
    total: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"],
      default: "Placed"
    },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: null },
    returnRequest: {
      type: { type: String, enum: ["return", "exchange"], default: null },
      reason: { type: String, default: "" },
      status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: null },
      requestedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
      adminNote: { type: String, default: "" }
    },
    items: { type: [orderItemSchema], default: [] }
  },
  { timestamps: true }
);

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true },
    city: { type: String, default: "India" },
    productName: { type: String, default: "Aayush Collection" },
    rating: { type: Number, required: true, min: 1, max: 5 },
    quote: { type: String, required: true },
    verifiedPurchase: { type: Boolean, default: false },
    photoData: { type: String, default: null },
    helpfulVotes: { type: [String], default: [] }
  },
  { timestamps: true }
);

const newsletterSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true }
  },
  { timestamps: true }
);

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountPercent: { type: Number, required: true, min: 1, max: 80 },
    label: { type: String, default: "Seasonal Privilege" },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const alertSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    productCode: { type: String, required: true, index: true },
    productName: { type: String, required: true },
    alertType: { type: String, enum: ["back_in_stock", "price_drop"], required: true },
    targetPrice: { type: Number, default: null },
    originalPriceAtSignup: { type: Number, default: null },
    notified: { type: Boolean, default: false, index: true },
    notifiedAt: { type: Date, default: null },
    deliveryLog: { type: String, default: null }
  },
  { timestamps: true }
);

const idempotencySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    endpoint: { type: String, required: true },
    statusCode: { type: Number, required: true },
    responseBody: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 }
  },
  { versionKey: false }
);

const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, expires: 0 }
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    adminEmail: { type: String, required: true },
    adminName: { type: String, default: "Admin" },
    action: { type: String, required: true, index: true },
    target: { type: String, default: "" },
    details: { type: String, default: "" }
  },
  { timestamps: true }
);

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    recipientRole: {
      type: String,
      enum: ["customer", "admin", "all"],
      default: "customer",
      index: true
    },
    type: {
      type: String,
      enum: ["order", "status", "return", "promo", "drop", "alert", "rewards", "review", "security", "cart", "system"],
      default: "system"
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 300 },
    linkView: {
      type: String,
      enum: ["home", "orders", "profile", "admin", "offers", "catalog", "reviews"],
      default: "home"
    },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    readBy: { type: [String], default: [] },
    dismissedBy: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }
  },
  { versionKey: false }
);
notificationSchema.index({ createdAt: -1 });

const flashSaleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 90 },
    discountPercent: { type: Number, required: true, min: 5, max: 60 },
    category: { type: String, default: "All" },
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, required: true },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const giftCardSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    initialValue: { type: Number, required: true, min: 100 },
    balance: { type: Number, required: true, min: 0 },
    purchasedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    recipientEmail: { type: String, default: "", lowercase: true, trim: true },
    message: { type: String, default: "", maxlength: 180 },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) }
  },
  { timestamps: true }
);

const savedLookSchema = new mongoose.Schema(
  {
    shareCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    authorName: { type: String, default: "Aayush Member" },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    note: { type: String, default: "", maxlength: 220 },
    productIds: { type: [String], default: [] },
    views: { type: Number, default: 0 },
    isPublic: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const supportMessageSchema = new mongoose.Schema(
  {
    conversationId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    customerName: { type: String, default: "Guest Shopper" },
    customerEmail: { type: String, default: "" },
    senderRole: { type: String, enum: ["customer", "admin"], required: true },
    senderName: { type: String, default: "Concierge" },
    text: { type: String, required: true, trim: true, maxlength: 1200 },
    orderCode: { type: String, default: null },
    readByAdmin: { type: Boolean, default: false },
    readByCustomer: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 60 }
  },
  { versionKey: false }
);

const userSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jti: { type: String, required: true, unique: true, index: true },
    deviceLabel: { type: String, default: "Web Browser" },
    ip: { type: String, default: "" },
    revoked: { type: Boolean, default: false },
    lastActiveAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, expires: 0 }
  },
  { timestamps: true }
);

module.exports = {
  User: mongoose.model("User", userSchema),
  Product: mongoose.model("Product", productSchema),
  Order: mongoose.model("Order", orderSchema),
  Review: mongoose.model("Review", reviewSchema),
  Newsletter: mongoose.model("Newsletter", newsletterSchema),
  PromoCode: mongoose.model("PromoCode", promoSchema),
  PriceStockAlert: mongoose.model("PriceStockAlert", alertSchema),
  IdempotencyKey: mongoose.model("IdempotencyKey", idempotencySchema),
  OtpCode: mongoose.model("OtpCode", otpSchema),
  AdminAuditLog: mongoose.model("AdminAuditLog", auditLogSchema),
  Notification: mongoose.model("Notification", notificationSchema),
  FlashSale: mongoose.model("FlashSale", flashSaleSchema),
  GiftCard: mongoose.model("GiftCard", giftCardSchema),
  SavedLook: mongoose.model("SavedLook", savedLookSchema),
  SupportMessage: mongoose.model("SupportMessage", supportMessageSchema),
  UserSession: mongoose.model("UserSession", userSessionSchema)
};
