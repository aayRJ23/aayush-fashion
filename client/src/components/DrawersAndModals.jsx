import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Heart, Check, Star, Minus, Plus, ShieldCheck, QrCode, Banknote } from "lucide-react";
import { apiRequest, formatINR, setToken } from "../api";
import RazorpayTestModal from "./RazorpayTestModal";

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const PROMO_RATES = { AAYUSH20: 0.2, WELCOME10: 0.1 };
const FREE_SHIPPING = 2999;

export function CartDrawer({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemove,
  promoCode,
  onApplyPromo,
  promoRateOverride,
  onCheckout
}) {
  const [promoInput, setPromoInput] = useState(promoCode || "");
  const [promoMsg, setPromoMsg] = useState("");
  const [promoOk, setPromoOk] = useState(false);

  useEffect(() => {
    setPromoInput(promoCode || "");
  }, [promoCode]);

  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const rate = promoRateOverride ?? (PROMO_RATES[promoCode] || 0);
  const discount = Math.round(subtotal * rate);
  const after = Math.max(0, subtotal - discount);
  const shipping = subtotal === 0 || after >= FREE_SHIPPING ? 0 : 149;
  const total = after + shipping;
  const count = cart.reduce((s, i) => s + i.qty, 0);

  const handlePromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      onApplyPromo("", 0);
      setPromoMsg("Promo cleared.");
      setPromoOk(false);
      return;
    }
    try {
      const res = await apiRequest(`/api/promos/validate/${encodeURIComponent(code)}`);
      onApplyPromo(res.code, res.discountPercent / 100);
      setPromoMsg(`${res.code} applied — ${res.discountPercent}% off!`);
      setPromoOk(true);
    } catch {
      setPromoMsg("Invalid or paused promo code.");
      setPromoOk(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="side-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 290 }}
          >
            <div className="drawer-header">
              <div>
                <h2 className="drawer-title">Shopping Bag</h2>
                <span className="drawer-sub">
                  {count} {count === 1 ? "item" : "items"}
                </span>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close bag">
                <X size={20} />
              </button>
            </div>

            <div className="shipping-meter">
              <p>
                {after >= FREE_SHIPPING
                  ? "Unlocked! Complimentary express shipping."
                  : `Add ${formatINR(FREE_SHIPPING - after)} more for free express shipping`}
              </p>
              <div className="shipping-bar">
                <span style={{ width: `${Math.min(100, (after / FREE_SHIPPING) * 100)}%` }} />
              </div>
            </div>

            <div className="drawer-body">
              {cart.length === 0 ? (
                <div className="drawer-empty">
                  <strong>Your bag is empty</strong>
                  <p>Explore our curated catalog to add pieces.</p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={`${item.product.id}-${item.size}`} className="drawer-item">
                    <img src={item.product.image} alt={item.product.name} />
                    <div className="drawer-item-info">
                      <h4 className="drawer-item-title">{item.product.name}</h4>
                      <p className="drawer-item-meta">
                        {item.product.category} &middot; Size: {item.size}
                      </p>
                      <button
                        className="item-remove-btn"
                        onClick={() => onRemove(item.product.id, item.size)}
                      >
                        Remove
                      </button>
                      <div className="drawer-item-bottom">
                        <div className="qty-stepper">
                          <button onClick={() => onUpdateQty(item.product.id, item.size, -1)}>
                            <Minus size={12} />
                          </button>
                          <span>{item.qty}</span>
                          <button onClick={() => onUpdateQty(item.product.id, item.size, 1)}>
                            <Plus size={12} />
                          </button>
                        </div>
                        <span className="drawer-item-price">
                          {formatINR(item.product.price * item.qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="drawer-footer">
                <div className="promo-row">
                  <input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (AAYUSH20)"
                  />
                  <button className="btn btn-outline btn-sm" onClick={handlePromo}>
                    Apply
                  </button>
                </div>
                <p className={`promo-feedback ${promoOk ? "ok" : promoMsg ? "err" : ""}`}>
                  {promoMsg}
                </p>
                <div className="totals-list">
                  <div className="total-row">
                    <span>Subtotal</span>
                    <span>{formatINR(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="total-row discount-row">
                      <span>Promo ({promoCode})</span>
                      <span>-{formatINR(discount)}</span>
                    </div>
                  )}
                  <div className="total-row">
                    <span>Shipping</span>
                    <span>{shipping === 0 ? "Free" : formatINR(shipping)}</span>
                  </div>
                  <div className="total-row grand-total">
                    <span>Total</span>
                    <span>{formatINR(total)}</span>
                  </div>
                </div>
                <button className="btn btn-primary btn-block" onClick={onCheckout}>
                  Proceed to Checkout
                </button>
                <p className="drawer-note">Razorpay Test Mode (QR / UPI / Card) &bull; Cash on Delivery</p>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function WishlistDrawer({ open, onClose, items, onRemove, onMoveToCart }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="side-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 290 }}
          >
            <div className="drawer-header">
              <div>
                <h2 className="drawer-title">Saved Wishlist</h2>
                <span className="drawer-sub">{items.length} items</span>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close wishlist">
                <X size={20} />
              </button>
            </div>
            <div className="drawer-body">
              {items.length === 0 ? (
                <div className="drawer-empty">
                  <strong>Nothing saved yet</strong>
                  <p>Tap the heart icon on any piece to save it here.</p>
                </div>
              ) : (
                items.map((p) => (
                  <div key={p.id} className="drawer-item">
                    <img src={p.image} alt={p.name} />
                    <div className="drawer-item-info">
                      <h4 className="drawer-item-title">{p.name}</h4>
                      <p className="drawer-item-meta">
                        {p.category} &middot; {formatINR(p.price)}
                      </p>
                      <div style={{ display: "flex", gap: "0.6rem", marginTop: "auto", alignItems: "center" }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => onMoveToCart(p)}
                        >
                          Move to Bag
                        </button>
                        <button className="item-remove-btn" onClick={() => onRemove(p)}>
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function QuickViewModal({ product, onClose, wishlisted, onToggleWishlist, onAddToCart }) {
  const [size, setSize] = useState(product?.sizes?.[0] || "One Size");

  useEffect(() => {
    setSize(product?.sizes?.[0] || "One Size");
  }, [product]);

  return (
    <AnimatePresence>
      {product && (
        <>
          <motion.div
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <div className="modal-center-wrap">
            <motion.div
              className="modal"
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
            >
              <button className="icon-btn modal-close" onClick={onClose} aria-label="Close">
                <X size={19} />
              </button>
              <div className="qv-grid">
                <div className="qv-media">
                  <img
                    src={product.image}
                    alt={product.name}
                    style={{ objectPosition: product.imgPos || "center center" }}
                  />
                </div>
                <div className="qv-body">
                  <p className="eyebrow">{product.category}</p>
                  <h2 className="qv-title">{product.name}</h2>
                  <div className="qv-rating-row">
                    <Star size={14} fill="#d49b35" color="#d49b35" />
                    <strong>{Number(product.rating).toFixed(1)}</strong>
                    <span>({product.reviews} reviews) &middot; Stock: {product.stock}</span>
                  </div>
                  <div className="qv-price-row">
                    <span className="price-current">{formatINR(product.price)}</span>
                    {product.originalPrice && (
                      <span className="price-original">{formatINR(product.originalPrice)}</span>
                    )}
                  </div>
                  <p className="qv-desc">{product.description}</p>
                  <div className="qv-color">
                    <span className="color-swatch" style={{ background: product.colorHex }} />
                    <span>
                      Finish: <strong>{product.color}</strong>
                    </span>
                  </div>
                  <div>
                    <p className="field-label">Select Size</p>
                    <div className="size-pills">
                      {(product.sizes || ["One Size"]).map((s) => (
                        <button
                          key={s}
                          className={`size-pill ${size === s ? "active" : ""}`}
                          onClick={() => setSize(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="qv-actions">
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        onAddToCart(product, size, 1);
                        onClose();
                      }}
                    >
                      Add to Bag &mdash; {formatINR(product.price)}
                    </button>
                    <button
                      className={`qv-wish-btn ${wishlisted ? "active" : ""}`}
                      onClick={() => onToggleWishlist(product)}
                      aria-label="Toggle wishlist"
                    >
                      <Heart size={18} fill={wishlisted ? "currentColor" : "none"} />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

export function AuthModal({ open, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [googleNotice, setGoogleNotice] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setGoogleNotice(false);
      setError("");
    }
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body = mode === "login" ? { email, password } : { name, email, password };
      const data = await apiRequest(endpoint, { method: "POST", body });
      setToken(data.token);
      onAuthSuccess(data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role) => {
    setMode("login");
    if (role === "admin") {
      setEmail("admin@aayushfashion.com");
      setPassword("Admin@1234");
    } else {
      setEmail("demo@aayushfashion.com");
      setPassword("Demo@1234");
    }
    setError("");
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <div className="modal-center-wrap">
            <motion.div
              className="modal modal-sm modal-pad"
              initial={{ opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
            >
              <button className="icon-btn modal-close" onClick={onClose}>
                <X size={18} />
              </button>
              <p className="eyebrow">Aayush Account</p>
              <h2 className="modal-title">
                {mode === "login" ? "Welcome Back" : "Create Account"}
              </h2>

              <div className="auth-tabs">
                <button
                  className={`auth-tab ${mode === "login" ? "active" : ""}`}
                  onClick={() => setMode("login")}
                >
                  Sign In
                </button>
                <button
                  className={`auth-tab ${mode === "register" ? "active" : ""}`}
                  onClick={() => setMode("register")}
                >
                  Register
                </button>
              </div>

              <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                {mode === "register" && (
                  <div className="form-field">
                    <label>Full Name</label>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Kapoor" required />
                  </div>
                )}
                <div className="form-field">
                  <label>Email Address</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
                </div>
                <div className="form-field">
                  <label>Password</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
                </div>
                {error && <p className="form-error">{error}</p>}
                <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
                  {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
                </button>
              </form>

              <div className="auth-divider">
                <span>or</span>
              </div>

              <button
                type="button"
                className="google-auth-btn"
                onClick={() => setGoogleNotice(true)}
                aria-label="Continue with Google (Currently under work)"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                  <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                  <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                  <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                </svg>
                <span>Continue with Google</span>
                <span className="google-wip-badge">Under Work</span>
              </button>

              {googleNotice && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="google-wip-note"
                  role="status"
                >
                  Google Sign-In is currently under work. Please use Email/Password or the quick Demo buttons below.
                </motion.p>
              )}

              <div className="demo-quick-row">
                <button className="btn btn-outline btn-sm" onClick={() => fillDemo("customer")}>
                  Fill Demo User
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => fillDemo("admin")}>
                  Fill Admin User
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

export function CheckoutModal({
  open,
  onClose,
  cart,
  promoCode,
  promoRateOverride,
  user,
  onOrderCreated,
  onViewOrders
}) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [city, setCity] = useState("Mumbai, 400050");
  const [address, setAddress] = useState("42 Linking Road, Bandra West");
  const [method, setMethod] = useState("razorpay");
  const [payConfig, setPayConfig] = useState({ mode: "sandbox-test", configured: false });
  const [sandboxSession, setSandboxSession] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(null);

  useEffect(() => {
    if (open) {
      setConfirmed(null);
      setError("");
      setSandboxSession(null);
      if (user) {
        setName(user.name);
        setEmail(user.email);
      }
      apiRequest("/api/payments/config")
        .then((cfg) => setPayConfig(cfg))
        .catch(() => setPayConfig({ mode: "sandbox-test", configured: false }));
    }
  }, [open, user]);

  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const rate = promoRateOverride ?? (PROMO_RATES[promoCode] || 0);
  const discount = Math.round(subtotal * rate);
  const after = Math.max(0, subtotal - discount);
  const shipping = after >= FREE_SHIPPING ? 0 : 149;
  const total = after + shipping;

  const placeCodOrder = async () => {
    const data = await apiRequest("/api/orders", {
      method: "POST",
      body: {
        items: cart.map((i) => ({ id: i.product.id, size: i.size, qty: i.qty })),
        customer: { name, email, phone, city, address },
        paymentMethod: "cod",
        promoCode
      }
    });
    setConfirmed(data.order);
    onOrderCreated(data.order);
  };

  const launchRealRazorpay = async (session) => {
    const loaded = await loadRazorpayScript();
    if (!loaded) {
      throw new Error("Could not load Razorpay Checkout script. Check your internet connection.");
    }
    const rzp = new window.Razorpay({
      key: session.keyId,
      amount: session.amount,
      currency: session.currency,
      name: "Aayush Fashion",
      description: `Order #${session.order.orderCode} (Test Mode)`,
      order_id: session.razorpayOrderId,
      prefill: { name, email, contact: phone },
      notes: { orderCode: session.order.orderCode },
      theme: { color: "#a67c46" },
      handler: async (response) => {
        try {
          setSubmitting(true);
          const verifyRes = await apiRequest("/api/payments/razorpay/verify", {
            method: "POST",
            body: {
              orderCode: session.order.orderCode,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              paymentChannel: "upi"
            }
          });
          setConfirmed(verifyRes.order);
          onOrderCreated(verifyRes.order);
        } catch (err) {
          setError(err.message);
        } finally {
          setSubmitting(false);
        }
      },
      modal: {
        ondismiss: async () => {
          setSubmitting(false);
          try {
            await apiRequest("/api/payments/razorpay/failed", {
              method: "POST",
              body: {
                orderCode: session.order.orderCode,
                razorpayOrderId: session.razorpayOrderId,
                reason: "Payment popup dismissed"
              }
            });
          } catch {}
          setError("Payment was cancelled. You can retry anytime or switch to Cash on Delivery.");
        }
      }
    });
    rzp.on("payment.failed", async (resp) => {
      setSubmitting(false);
      try {
        await apiRequest("/api/payments/razorpay/failed", {
          method: "POST",
          body: {
            orderCode: session.order.orderCode,
            razorpayOrderId: session.razorpayOrderId,
            reason: resp?.error?.description || "Payment failed"
          }
        });
      } catch {}
      setError(resp?.error?.description || "Test payment failed. Please retry.");
    });
    rzp.open();
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (method === "cod") {
        await placeCodOrder();
        setSubmitting(false);
        return;
      }

      const session = await apiRequest("/api/payments/razorpay/create-order", {
        method: "POST",
        body: {
          items: cart.map((i) => ({ id: i.product.id, size: i.size, qty: i.qty })),
          customer: { name, email, phone, city, address },
          promoCode
        }
      });

      if (session.mode === "razorpay-test") {
        await launchRealRazorpay(session);
      } else {
        setSubmitting(false);
        setSandboxSession(session);
      }
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <div className="modal-center-wrap">
              <motion.div
                className="modal modal-md"
                initial={{ opacity: 0, scale: 0.93, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
              >
                <button className="icon-btn modal-close" onClick={onClose}>
                  <X size={18} />
                </button>

                {confirmed ? (
                  <div className="checkout-success">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 260, damping: 16 }}
                      className="success-icon"
                    >
                      <Check size={32} />
                    </motion.div>
                    <p className="eyebrow">
                      {confirmed.paymentStatus === "Paid"
                        ? "Razorpay Test Payment Verified"
                        : "Cash on Delivery Order Placed"}
                    </p>
                    <h2 className="modal-title">Order Confirmed!</h2>
                    <p style={{ marginBottom: "0.6rem" }}>
                      Order ID: <strong>#{confirmed.orderCode}</strong> &middot; Total:{" "}
                      <strong>{formatINR(confirmed.total)}</strong>
                    </p>
                    <div className="checkout-receipt-meta">
                      <div>
                        <span>Payment Status</span>
                        <span className={`pay-status-chip ${confirmed.paymentStatus}`}>
                          {confirmed.paymentStatus}
                        </span>
                      </div>
                      {confirmed.paymentChannel && (
                        <div>
                          <span>Channel</span>
                          <strong>{confirmed.paymentChannel.toUpperCase()}</strong>
                        </div>
                      )}
                      {confirmed.razorpayOrderId && (
                        <div>
                          <span>Razorpay Order</span>
                          <code>{confirmed.razorpayOrderId}</code>
                        </div>
                      )}
                      {confirmed.razorpayPaymentId && (
                        <div>
                          <span>Payment ID</span>
                          <code>{confirmed.razorpayPaymentId}</code>
                        </div>
                      )}
                    </div>
                    <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", maxWidth: 420, margin: "0 auto 1.4rem" }}>
                      Saved in MongoDB Atlas and visible in Order Tracking &amp; Admin Studio. Zero real money charged.
                    </p>
                    <div style={{ display: "flex", gap: "0.7rem", justifyContent: "center", flexWrap: "wrap" }}>
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          onClose();
                          onViewOrders();
                        }}
                      >
                        Track My Order
                      </button>
                      <button className="btn btn-outline" onClick={onClose}>
                        Continue Shopping
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="modal-pad">
                    <div className="demo-banner">
                      <ShieldCheck size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />
                      {payConfig.configured
                        ? "RAZORPAY TEST MODE ACTIVE — Live rzp_test_ keys connected, zero real money charged."
                        : "RAZORPAY TEST SANDBOX — QR Code, UPI, Card & Netbanking ready (no KYC / no real money)."}
                    </div>
                    <h2 className="modal-title">Checkout</h2>
                    <form onSubmit={submit}>
                      <div className="form-grid">
                        <div className="form-field">
                          <label>Full Name</label>
                          <input value={name} onChange={(e) => setName(e.target.value)} required />
                        </div>
                        <div className="form-field">
                          <label>Email</label>
                          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                        </div>
                        <div className="form-field">
                          <label>Phone</label>
                          <input value={phone} onChange={(e) => setPhone(e.target.value)} required />
                        </div>
                        <div className="form-field">
                          <label>City &amp; PIN</label>
                          <input value={city} onChange={(e) => setCity(e.target.value)} required />
                        </div>
                        <div className="form-field full">
                          <label>Shipping Address</label>
                          <input value={address} onChange={(e) => setAddress(e.target.value)} required />
                        </div>
                      </div>

                      <p className="field-label" style={{ marginTop: "1.1rem" }}>
                        Select Payment Method
                      </p>
                      <div className="pay-method-cards">
                        <button
                          type="button"
                          className={`pay-method-card ${method === "razorpay" ? "active" : ""}`}
                          onClick={() => setMethod("razorpay")}
                        >
                          <QrCode size={20} />
                          <div>
                            <strong>Razorpay Online (Test Mode)</strong>
                            <span>Scan QR, UPI, Card, Netbanking &amp; Wallet</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className={`pay-method-card ${method === "cod" ? "active" : ""}`}
                          onClick={() => setMethod("cod")}
                        >
                          <Banknote size={20} />
                          <div>
                            <strong>Cash on Delivery (COD)</strong>
                            <span>Pay when your order arrives at your door</span>
                          </div>
                        </button>
                      </div>

                      <div className="checkout-summary">
                        <div className="total-row">
                          <span>Subtotal</span>
                          <span>{formatINR(subtotal)}</span>
                        </div>
                        {discount > 0 && (
                          <div className="total-row discount-row">
                            <span>Promo ({promoCode})</span>
                            <span>-{formatINR(discount)}</span>
                          </div>
                        )}
                        <div className="total-row">
                          <span>Shipping</span>
                          <span>{shipping === 0 ? "Free" : formatINR(shipping)}</span>
                        </div>
                        <div className="total-row grand-total">
                          <span>Total Payable</span>
                          <span>{formatINR(total)}</span>
                        </div>
                      </div>

                      {error && <p className="form-error">{error}</p>}
                      <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
                        {submitting
                          ? "Connecting to Payment Gateway..."
                          : method === "razorpay"
                          ? `Pay ${formatINR(total)} with Razorpay (Test)`
                          : `Place COD Order — ${formatINR(total)}`}
                      </button>
                    </form>
                  </div>
                )}
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      <RazorpayTestModal
        session={sandboxSession}
        onClose={() => setSandboxSession(null)}
        onVerified={(verifiedOrder) => {
          setSandboxSession(null);
          setConfirmed(verifiedOrder);
          onOrderCreated(verifiedOrder);
        }}
        onFailed={() => {
          // Keep modal open to show failed state and retry/COD buttons
        }}
        onSwitchCod={() => {
          setSandboxSession(null);
          setMethod("cod");
        }}
      />
    </>
  );
}
