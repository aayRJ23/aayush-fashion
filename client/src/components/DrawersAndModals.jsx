import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Heart,
  Check,
  Star,
  Minus,
  Plus,
  ShieldCheck,
  QrCode,
  Banknote,
  Sparkles,
  Ruler,
  Bell,
  FileText
} from "lucide-react";
import { apiRequest, formatINR, setToken } from "../api";
import RazorpayTestModal from "./RazorpayTestModal";
import { InvoiceModal } from "./AIFeatures";
import Spinner from "./Spinner";
import PincodeChecker from "./PincodeChecker";
import { getSocket } from "../socket";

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
  flashSale = null,
  onCheckout
}) {
  const [promoInput, setPromoInput] = useState(promoCode || "");
  const [promoMsg, setPromoMsg] = useState("");
  const [promoOk, setPromoOk] = useState(false);

  useEffect(() => {
    setPromoInput(promoCode || "");
    if (!promoCode) {
      setPromoMsg("");
      setPromoOk(false);
    }
  }, [promoCode]);

  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const flashRate = flashSale?.discountPercent ? flashSale.discountPercent / 100 : 0;
  const flashDiscount = flashRate > 0 ? Math.round(subtotal * flashRate) : 0;
  const afterFlash = Math.max(0, subtotal - flashDiscount);
  const distinctCats = new Set(cart.map((i) => i.product.category).filter(Boolean)).size;
  const bundleEligible = distinctCats >= 3;
  const promoRateVal = promoRateOverride ?? (PROMO_RATES[promoCode] || 0);
  const useBundle = bundleEligible && 0.1 > promoRateVal;
  const rate = useBundle ? 0.1 : promoRateVal;
  const discountLabel = useBundle ? "Complete Look (10% Off)" : `Promo (${promoCode})`;
  const discount = Math.round(afterFlash * rate);
  const after = Math.max(0, afterFlash - discount);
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
                  {flashDiscount > 0 && (
                    <div className="total-row discount-row">
                      <span>Flash Drop ({flashSale.discountPercent}% Off)</span>
                      <span>-{formatINR(flashDiscount)}</span>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="total-row discount-row">
                      <span>{discountLabel}</span>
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
                <div style={{ margin: "0.6rem 0" }}>
                  <PincodeChecker compact />
                </div>
                <button className="btn btn-primary btn-block" onClick={onCheckout}>
                  Proceed to Checkout
                </button>
                <p className="drawer-note">Secure UPI, Cards, Netbanking &bull; Cash on Delivery</p>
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

export function QuickViewModal({
  product,
  onClose,
  wishlisted,
  onToggleWishlist,
  onAddToCart,
  onAddBundle,
  user,
  onRequireAuth
}) {
  const [size, setSize] = useState(product?.sizes?.[0] || "One Size");
  const [showSizeAI, setShowSizeAI] = useState(false);
  const [heightCm, setHeightCm] = useState(172);
  const [weightKg, setWeightKg] = useState(68);
  const [fitPref, setFitPref] = useState("regular");
  const [sizeRec, setSizeRec] = useState(null);

  const [outfit, setOutfit] = useState(null);
  const [loadingOutfit, setLoadingOutfit] = useState(false);

  const [revSummary, setRevSummary] = useState(null);

  const [showAlertBox, setShowAlertBox] = useState(false);
  const [alertEmail, setAlertEmail] = useState(user?.email || "");
  const [alertTarget, setAlertTarget] = useState("");
  const [alertMsg, setAlertMsg] = useState("");
  const [viewerCount, setViewerCount] = useState(0);
  const [lookSavedMsg, setLookSavedMsg] = useState("");

  useEffect(() => {
    if (!product?.id) return;
    const socket = getSocket();
    socket.emit("product:join", product.id);
    const onViewers = ({ productId, count }) => {
      if (productId === product.id) setViewerCount(count || 0);
    };
    socket.on("product:viewers", onViewers);
    return () => {
      socket.emit("product:leave", product.id);
      socket.off("product:viewers", onViewers);
      setViewerCount(0);
    };
  }, [product?.id]);

  const sizeStockMap = product?.sizeStock || null;
  const getStockForSize = (s) => {
    if (sizeStockMap && sizeStockMap[s] !== undefined) return Math.max(0, Number(sizeStockMap[s]) || 0);
    return product?.stock ?? 10;
  };
  const selectedSizeStock = product ? getStockForSize(size) : 0;

  const saveLookToCloset = async () => {
    if (!user && onRequireAuth) {
      onRequireAuth("Please sign in to save outfits to My Looks.");
      return;
    }
    if (!outfit?.items?.length) return;
    try {
      const res = await apiRequest("/api/looks", {
        method: "POST",
        body: {
          title: outfit.title || `${product.name} Look`,
          note: outfit.stylingNote || "",
          productIds: outfit.items.map((x) => x.id)
        }
      });
      setLookSavedMsg(`Saved! Share code: ${res.look.shareCode}`);
    } catch (err) {
      setLookSavedMsg(err.message);
    }
  };

  useEffect(() => {
    setSize(product?.sizes?.[0] || "One Size");
    setShowSizeAI(false);
    setSizeRec(null);
    setOutfit(null);
    setShowAlertBox(false);
    setAlertMsg("");
    setAlertEmail(user?.email || "");
    if (user?.styleProfile?.heightCm) setHeightCm(user.styleProfile.heightCm);
    if (user?.styleProfile?.weightKg) setWeightKg(user.styleProfile.weightKg);
    if (user?.styleProfile?.fit) setFitPref(user.styleProfile.fit);
    if (product) {
      setAlertTarget(String(Math.round(product.price * 0.9)));
      apiRequest(`/api/ai/reviews/summary?productName=${encodeURIComponent(product.name)}`)
        .then(setRevSummary)
        .catch(() => setRevSummary(null));
    }
  }, [product, user?.email]);

  const runSizeAI = async () => {
    try {
      const rec = await apiRequest("/api/ai/size-recommend", {
        method: "POST",
        body: { heightCm: Number(heightCm), weightKg: Number(weightKg), fit: fitPref, category: product.category }
      });
      setSizeRec(rec);
      const matched = (product.sizes || []).find(
        (s) => s.toUpperCase() === rec.recommendedSize.toUpperCase()
      );
      if (matched) setSize(matched);
    } catch (err) {
      setSizeRec({ explanation: err.message });
    }
  };

  const loadOutfitAI = async () => {
    setLoadingOutfit(true);
    try {
      const d = await apiRequest(`/api/ai/outfit/${encodeURIComponent(product.id)}`);
      setOutfit(d.outfit);
    } catch {
      setOutfit(null);
    } finally {
      setLoadingOutfit(false);
    }
  };

  const submitAlert = async (e) => {
    e.preventDefault();
    setAlertMsg("");
    try {
      const isOut = (product.stock ?? 1) === 0;
      const res = await apiRequest("/api/alerts", {
        method: "POST",
        body: {
          email: alertEmail,
          productCode: product.id,
          alertType: isOut ? "back_in_stock" : "price_drop",
          targetPrice: isOut ? null : Number(alertTarget)
        }
      });
      setAlertMsg(res.message);
    } catch (err) {
      setAlertMsg(err.message);
    }
  };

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
                    {viewerCount > 0 && (
                      <span className="live-viewer-pill">
                        <span className="live-dot" /> {viewerCount} viewing now
                      </span>
                    )}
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
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                      <p className="field-label" style={{ marginBottom: 0 }}>Select Size</p>
                      <button
                        type="button"
                        className="btn-text"
                        style={{ fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                        onClick={() => setShowSizeAI((v) => !v)}
                      >
                        <Ruler size={13} /> Find My Size (AI)
                      </button>
                    </div>
                    <div className="size-pills" style={{ marginTop: "0.45rem" }}>
                      {(product.sizes || ["One Size"]).map((s) => {
                        const szStock = getStockForSize(s);
                        const soldOut = szStock <= 0;
                        return (
                          <button
                            key={s}
                            className={`size-pill ${size === s ? "active" : ""} ${soldOut ? "oos" : ""}`}
                            onClick={() => setSize(s)}
                            title={soldOut ? `${s} — Sold Out` : `${szStock} left in ${s}`}
                          >
                            {s}
                            {soldOut && <small className="sz-oos-tag">0</small>}
                          </button>
                        );
                      })}
                    </div>
                    {selectedSizeStock <= 0 ? (
                      <p className="sz-stock-warn">Size {size} is sold out — tap &ldquo;Notify Restock&rdquo; below.</p>
                    ) : selectedSizeStock <= 4 ? (
                      <p className="sz-stock-warn low">Only {selectedSizeStock} left in size {size} — selling fast!</p>
                    ) : null}

                    {showSizeAI && (
                      <div className="ai-subpanel">
                        <div className="ai-size-grid">
                          <label>
                            Height (cm)
                            <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} min="110" max="230" />
                          </label>
                          <label>
                            Weight (kg)
                            <input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} min="25" max="180" />
                          </label>
                          <label>
                            Fit
                            <select value={fitPref} onChange={(e) => setFitPref(e.target.value)}>
                              <option value="slim">Slim</option>
                              <option value="regular">Regular</option>
                              <option value="relaxed">Relaxed</option>
                              <option value="oversized">Oversized</option>
                            </select>
                          </label>
                        </div>
                        <button type="button" className="btn btn-outline btn-sm" onClick={runSizeAI}>
                          <Sparkles size={13} /> Recommend Size
                        </button>
                        {sizeRec && (
                          <div className="ai-size-result">
                            {sizeRec.recommendedSize && (
                              <strong>
                                Best Match: {sizeRec.recommendedSize} ({sizeRec.confidence}% confidence)
                              </strong>
                            )}
                            <p>{sizeRec.explanation}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {revSummary && revSummary.totalReviews > 0 && (
                    <div className="ai-rev-summary">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                        <span className="ai-mini-heading">
                          <Sparkles size={12} /> AI Review Takeaway
                        </span>
                        <span className={`sentiment-chip ${revSummary.sentiment}`}>
                          {revSummary.sentiment} &middot; {revSummary.positivePercent}%
                        </span>
                      </div>
                      <p>{revSummary.summary}</p>
                    </div>
                  )}

                  <div className="qv-actions">
                    <button
                      className="btn btn-primary"
                      disabled={selectedSizeStock <= 0}
                      onClick={() => {
                        onAddToCart(product, size, 1);
                        onClose();
                      }}
                    >
                      {selectedSizeStock <= 0
                        ? `Size ${size} Out of Stock`
                        : `Add to Bag — ${formatINR(product.price)}`}
                    </button>
                    <button
                      className={`qv-wish-btn ${wishlisted ? "active" : ""}`}
                      onClick={() => onToggleWishlist(product)}
                      aria-label="Toggle wishlist"
                    >
                      <Heart size={18} fill={wishlisted ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <div style={{ marginTop: "0.75rem" }}>
                    <PincodeChecker compact />
                  </div>

                  <div className="qv-ai-extras">
                    <button type="button" className="btn btn-outline btn-sm" onClick={loadOutfitAI} disabled={loadingOutfit}>
                      {loadingOutfit ? <Spinner size={13} label="Styling..." /> : <><Sparkles size={13} /> Style This With AI</>}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        if (!user && onRequireAuth) {
                          onRequireAuth("Please sign in to set price-drop or restock alerts.");
                          return;
                        }
                        setShowAlertBox((v) => !v);
                      }}
                    >
                      <Bell size={13} /> {(product.stock ?? 1) === 0 ? "Notify Restock" : "Price Drop Alert"}
                    </button>
                  </div>

                  {outfit && (
                    <div className="ai-subpanel">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                        <strong style={{ fontSize: "0.86rem" }}>{outfit.title}</strong>
                        <span className="ai-mini-badge">Save {outfit.bundleDiscountPercent}%</span>
                      </div>
                      <p className="ai-sub-note">{outfit.stylingNote}</p>
                      <div className="outfit-mini-row">
                        {outfit.items.map((it) => (
                          <div key={it.id} className="outfit-mini-card">
                            <img src={it.image} alt={it.name} />
                            <span>{it.name}</span>
                            <strong>{formatINR(it.price)}</strong>
                          </div>
                        ))}
                      </div>
                      {onAddBundle && (
                        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1 }}
                            onClick={() => {
                              onAddBundle(outfit.items.map((x) => x.id));
                              onClose();
                            }}
                          >
                            Add Full Look &mdash; {formatINR(outfit.bundleTotal)}
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={saveLookToCloset}>
                            Save Look
                          </button>
                        </div>
                      )}
                      {lookSavedMsg && <p className="ai-sub-note" style={{ color: "var(--success)" }}>{lookSavedMsg}</p>}
                    </div>
                  )}

                  {showAlertBox && (
                    <form className="ai-subpanel" onSubmit={submitAlert}>
                      <strong style={{ fontSize: "0.84rem" }}>
                        {(product.stock ?? 1) === 0
                          ? "Back-in-Stock Alert"
                          : "Price Drop Notification"}
                      </strong>
                      <div className="ai-alert-row">
                        <input
                          type="email"
                          value={alertEmail}
                          onChange={(e) => setAlertEmail(e.target.value)}
                          placeholder="you@example.com"
                          required
                        />
                        {(product.stock ?? 1) > 0 && (
                          <input
                            type="number"
                            value={alertTarget}
                            onChange={(e) => setAlertTarget(e.target.value)}
                            placeholder="Target ₹"
                            min="99"
                            style={{ maxWidth: 105 }}
                          />
                        )}
                        <button type="submit" className="btn btn-primary btn-sm">Set Alert</button>
                      </div>
                      {alertMsg && <p className="ai-sub-note" style={{ color: "var(--success)" }}>{alertMsg}</p>}
                    </form>
                  )}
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
  const [infoMsg, setInfoMsg] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [googleNotice, setGoogleNotice] = useState(false);
  const [googleCfg, setGoogleCfg] = useState({
    googleConfigured: false,
    googleClientId: null,
    otpEmailConfigured: false
  });
  const [loading, setLoading] = useState(false);
  const googleBtnRef = React.useRef(null);

  useEffect(() => {
    if (open) {
      setGoogleNotice(false);
      setError("");
      setInfoMsg("");
      setOtpCode("");
      setOtpSent(false);
      apiRequest("/api/auth/config")
        .then((cfg) => setGoogleCfg(cfg))
        .catch(() =>
          setGoogleCfg({ googleConfigured: false, googleClientId: null, otpEmailConfigured: false })
        );
    }
  }, [open]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  // Dynamically render official Google Identity Services button when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!open || !googleCfg.googleConfigured || !googleCfg.googleClientId) return;
    const initGSI = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleCfg.googleClientId,
        callback: async (response) => {
          setError("");
          setLoading(true);
          try {
            const data = await apiRequest("/api/auth/google", {
              method: "POST",
              body: { idToken: response.credential }
            });
            setToken(data.token);
            onAuthSuccess(data.user);
            onClose();
          } catch (err) {
            setError(err.message);
          } finally {
            setLoading(false);
          }
        }
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 340,
        text: "continue_with"
      });
    };

    if (window.google?.accounts?.id) {
      initGSI();
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", initGSI);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGSI;
    document.body.appendChild(script);
  }, [open, googleCfg, onAuthSuccess, onClose]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    setError("");
    setInfoMsg("");
    setLoading(true);
    try {
      const data = await apiRequest("/api/auth/otp/send", {
        method: "POST",
        body: { email }
      });
      setOtpSent(true);
      setOtpCooldown(data.cooldownSeconds || 60);
      setInfoMsg(data.message || "6-digit code sent to your email.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/api/auth/otp/verify", {
        method: "POST",
        body: { email, code: otpCode.trim() }
      });
      setToken(data.token);
      onAuthSuccess(data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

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
                {mode === "login"
                  ? "Welcome Back"
                  : mode === "register"
                  ? "Create Account"
                  : "Sign In with OTP"}
              </h2>

              {mode !== "otp" ? (
                <div className="auth-tabs">
                  <button
                    className={`auth-tab ${mode === "login" ? "active" : ""}`}
                    onClick={() => {
                      setMode("login");
                      setError("");
                      setInfoMsg("");
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    className={`auth-tab ${mode === "register" ? "active" : ""}`}
                    onClick={() => {
                      setMode("register");
                      setError("");
                      setInfoMsg("");
                    }}
                  >
                    Register
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-text"
                  style={{ marginBottom: "0.9rem", fontSize: "0.8rem" }}
                  onClick={() => {
                    setMode("login");
                    setOtpSent(false);
                    setOtpCode("");
                    setError("");
                    setInfoMsg("");
                  }}
                >
                  &larr; Back to Email &amp; Password
                </button>
              )}

              {mode === "otp" ? (
                <form
                  onSubmit={otpSent ? verifyOtp : sendOtp}
                  style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}
                >
                  <div className="form-field">
                    <label>Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      required
                      disabled={otpSent}
                    />
                  </div>
                  {otpSent && (
                    <div className="form-field">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <label>6-Digit Verification Code</label>
                        <button
                          type="button"
                          className="btn-text"
                          style={{ fontSize: "0.74rem" }}
                          onClick={() => {
                            setOtpSent(false);
                            setOtpCode("");
                            setInfoMsg("");
                          }}
                        >
                          Change email
                        </button>
                      </div>
                      <input
                        className="otp-code-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        pattern="\d{6}"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="• • • • • •"
                        required
                      />
                    </div>
                  )}
                  {infoMsg && <p className="otp-info-note">{infoMsg}</p>}
                  {error && <p className="form-error">{error}</p>}
                  <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
                    {loading ? (
                      <Spinner size={14} label={otpSent ? "Verifying..." : "Sending OTP..."} />
                    ) : otpSent ? (
                      "Verify & Sign In"
                    ) : (
                      "Send 6-Digit OTP"
                    )}
                  </button>
                  {otpSent && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm btn-block"
                      disabled={otpCooldown > 0 || loading}
                      onClick={sendOtp}
                    >
                      {otpCooldown > 0 ? `Resend OTP in ${otpCooldown}s` : "Resend OTP"}
                    </button>
                  )}
                </form>
              ) : (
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
                    {loading ? (
                      <Spinner size={14} label="Please wait..." />
                    ) : mode === "login" ? (
                      "Sign In"
                    ) : (
                      "Create Account"
                    )}
                  </button>
                </form>
              )}

              <div className="auth-divider">
                <span>or</span>
              </div>

              <div className="auth-social-stack">
                {mode !== "otp" && (
                  <button
                    type="button"
                    className="auth-provider-btn"
                    onClick={() => {
                      setMode("otp");
                      setOtpSent(false);
                      setOtpCode("");
                      setError("");
                      setInfoMsg("");
                    }}
                  >
                    <span className="auth-provider-icon" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                        <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" stroke="#a67c46" strokeWidth="1.9" />
                        <path d="M3.8 6.5L12 12.8L20.2 6.5" stroke="#a67c46" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="auth-provider-text">Continue with Email OTP</span>
                  </button>
                )}

                {googleCfg.googleConfigured ? (
                  <div ref={googleBtnRef} className="google-gsi-slot" />
                ) : (
                  <button
                    type="button"
                    className="auth-provider-btn"
                    onClick={() => setGoogleNotice(true)}
                    aria-label="Continue with Google"
                  >
                    <span className="auth-provider-icon" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 48 48">
                        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                        <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                      </svg>
                    </span>
                    <span className="auth-provider-text">Continue with Google</span>
                  </button>
                )}
              </div>

              {googleNotice && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="google-wip-note"
                  role="status"
                >
                  Google Sign-In will activate once OAuth credentials are enabled. Please continue with your email and password.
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
              <button
                type="button"
                className="btn-text"
                style={{ display: "block", margin: "0.8rem auto 0", fontSize: "0.8rem", color: "var(--text-muted)" }}
                onClick={onClose}
              >
                Continue browsing as Guest &rarr;
              </button>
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
  flashSale = null,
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
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [idemKey, setIdemKey] = useState("");
  const [usePoints, setUsePoints] = useState(false);
  const [selectedAddrId, setSelectedAddrId] = useState("");
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftNote, setGiftNote] = useState("");
  const [giftCardInput, setGiftCardInput] = useState("");
  const [giftCardApplied, setGiftCardApplied] = useState(null);
  const [giftCardMsg, setGiftCardMsg] = useState("");
  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    // Only reset checkout state when modal freshly opens (never wipe confirmation screen on user refresh!)
    setConfirmed(null);
    setInvoiceOpen(false);
    setError("");
    setUsePoints(false);
    setGiftWrap(false);
    setGiftNote("");
    setGiftCardInput("");
    setGiftCardApplied(null);
    setGiftCardMsg("");
    setSandboxSession(null);
    setIdemKey(`chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    if (user) {
      setName(user.name);
      setEmail(user.email);
      if (user.phone) setPhone(user.phone);
      const defAddr = (user.addresses || []).find((a) => a.isDefault) || (user.addresses || [])[0];
      if (defAddr) {
        setSelectedAddrId(defAddr.id);
        setCity([defAddr.city, defAddr.pincode].filter(Boolean).join(" - "));
        setAddress([defAddr.street, defAddr.state].filter(Boolean).join(", "));
      } else {
        if (user.address?.city || user.address?.pincode) {
          const cityPin = [user.address.city, user.address.pincode].filter(Boolean).join(" - ");
          if (cityPin) setCity(cityPin);
        }
        if (user.address?.street) {
          const fullAddr = [user.address.street, user.address.state].filter(Boolean).join(", ");
          if (fullAddr) setAddress(fullAddr);
        }
      }
    }
    apiRequest("/api/payments/config")
      .then((cfg) => setPayConfig(cfg))
      .catch(() => setPayConfig({ mode: "sandbox-test", configured: false }));
  }, [open, user]);

  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const flashRate = flashSale?.discountPercent ? flashSale.discountPercent / 100 : 0;
  const flashDiscount = flashRate > 0 ? Math.round(subtotal * flashRate) : 0;
  const afterFlash = Math.max(0, subtotal - flashDiscount);
  const distinctCats = new Set(cart.map((i) => i.product.category).filter(Boolean)).size;
  const bundleEligible = distinctCats >= 3;
  const promoRateVal = promoRateOverride ?? (PROMO_RATES[promoCode] || 0);
  const useBundle = bundleEligible && 0.1 > promoRateVal;
  const rate = useBundle ? 0.1 : promoRateVal;
  const discountLabel = useBundle ? "Complete Look (10% Off)" : `Promo (${promoCode})`;
  const discount = Math.round(afterFlash * rate);
  const afterDiscount = Math.max(0, afterFlash - discount);
  const maxRedeemablePts = user ? Math.min(user.rewardsPoints || 0, Math.floor(afterDiscount * 0.25)) : 0;
  const pointsApplied = usePoints ? maxRedeemablePts : 0;
  const after = Math.max(0, afterDiscount - pointsApplied);
  const shipping = subtotal === 0 || after >= FREE_SHIPPING ? 0 : 149;
  const codFee = subtotal > 0 && method === "cod" ? 10 : 0;
  const giftWrapFee = subtotal > 0 && giftWrap ? 99 : 0;
  const preGc = after + shipping + codFee + giftWrapFee;
  const giftCardDiscount = giftCardApplied ? Math.min(preGc, giftCardApplied.balance) : 0;
  const total = Math.max(0, preGc - giftCardDiscount);

  const applyGiftCard = async () => {
    const code = giftCardInput.trim().toUpperCase();
    setGiftCardMsg("");
    if (!code) {
      setGiftCardApplied(null);
      return;
    }
    try {
      const res = await apiRequest(`/api/gift-cards/validate/${encodeURIComponent(code)}`);
      setGiftCardApplied(res);
      setGiftCardMsg(`Applied ${res.code} — Balance ${formatINR(res.balance)}`);
    } catch (err) {
      setGiftCardApplied(null);
      setGiftCardMsg(err.message);
    }
  };

  const placeCodOrder = async () => {
    const data = await apiRequest("/api/orders", {
      method: "POST",
      headers: idemKey ? { "X-Idempotency-Key": idemKey } : undefined,
      body: {
        items: cart.map((i) => ({ id: i.product.id, size: i.size, qty: i.qty })),
        customer: { name, email, phone, city, address },
        paymentMethod: "cod",
        promoCode,
        redeemPoints: pointsApplied,
        giftWrap,
        giftNote,
        giftCardCode: giftCardApplied?.code || undefined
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
        headers: idemKey ? { "X-Idempotency-Key": `${idemKey}-rzp` } : undefined,
        body: {
          items: cart.map((i) => ({ id: i.product.id, size: i.size, qty: i.qty })),
          customer: { name, email, phone, city, address },
          promoCode,
          redeemPoints: pointsApplied,
          giftWrap,
          giftNote,
          giftCardCode: giftCardApplied?.code || undefined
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
                      Your order has been received and is now being prepared for dispatch. Track status live anytime from My Orders.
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
                      <button className="btn btn-outline" onClick={() => setInvoiceOpen(true)}>
                        <FileText size={14} /> Invoice PDF
                      </button>
                      <button className="btn btn-outline" onClick={onClose}>
                        Continue Shopping
                      </button>
                    </div>
                  </div>
                ) : cart.length === 0 ? (
                  <div className="checkout-success">
                    <h2 className="modal-title">Your Bag Is Empty</h2>
                    <p style={{ color: "var(--text-muted)", margin: "0.5rem auto 1.4rem", maxWidth: 360 }}>
                      Add pieces from our collection before proceeding to checkout.
                    </p>
                    <button className="btn btn-primary" onClick={onClose}>
                      Continue Shopping
                    </button>
                  </div>
                ) : (
                  <div className="modal-pad">
                    <div className="demo-banner">
                      <ShieldCheck size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />
                      {payConfig.configured
                        ? "256-bit Encrypted Checkout — Secured by Razorpay (Test Mode active)."
                        : "Secure Encrypted Checkout — Pay via UPI, QR Code, Cards, Netbanking, or Cash on Delivery."}
                    </div>
                    <h2 className="modal-title">Checkout</h2>
                    <form onSubmit={submit}>
                      {user?.addresses?.length > 0 && (
                        <div style={{ marginBottom: "0.95rem" }}>
                          <p className="field-label">Saved Addresses</p>
                          <div className="saved-addr-picker">
                            {user.addresses.map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                className={`saved-addr-pill ${selectedAddrId === a.id ? "active" : ""}`}
                                onClick={() => {
                                  setSelectedAddrId(a.id);
                                  setCity([a.city, a.pincode].filter(Boolean).join(" - "));
                                  setAddress([a.street, a.state].filter(Boolean).join(", "));
                                }}
                              >
                                <strong>{a.label}</strong>
                                <span>{a.city}{a.pincode ? ` - ${a.pincode}` : ""}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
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
                            <span>Pay at your door &middot; +&#8377;10 COD handling fee</span>
                          </div>
                        </button>
                      </div>

                      <div className="checkout-gift-box">
                        <label className="rewards-redeem-toggle">
                          <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} />
                          <span>Add Luxury Signature Gift Wrapping (+&#8377;99)</span>
                        </label>
                        {giftWrap && (
                          <input
                            type="text"
                            maxLength={180}
                            value={giftNote}
                            onChange={(e) => setGiftNote(e.target.value)}
                            placeholder="Write a personal gift card message (optional)..."
                            className="gift-note-input"
                          />
                        )}
                        <div className="promo-row" style={{ marginTop: "0.45rem" }}>
                          <input
                            value={giftCardInput}
                            onChange={(e) => setGiftCardInput(e.target.value.toUpperCase())}
                            placeholder="Gift card code (AF-GIFT-...)"
                          />
                          <button type="button" className="btn btn-outline btn-sm" onClick={applyGiftCard}>
                            Apply
                          </button>
                        </div>
                        {giftCardMsg && (
                          <p style={{ fontSize: "0.74rem", color: giftCardApplied ? "var(--success)" : "var(--danger)", marginTop: "0.2rem" }}>
                            {giftCardMsg}
                          </p>
                        )}
                      </div>

                      <div className="checkout-summary">
                        <div className="total-row">
                          <span>Subtotal</span>
                          <span>{formatINR(subtotal)}</span>
                        </div>
                        {flashDiscount > 0 && (
                          <div className="total-row discount-row">
                            <span>Flash Drop ({flashSale.discountPercent}% Off)</span>
                            <span>-{formatINR(flashDiscount)}</span>
                          </div>
                        )}
                        {discount > 0 && (
                          <div className="total-row discount-row">
                            <span>{discountLabel}</span>
                            <span>-{formatINR(discount)}</span>
                          </div>
                        )}
                        {maxRedeemablePts > 0 && (
                          <label className="rewards-redeem-toggle">
                            <input
                              type="checkbox"
                              checked={usePoints}
                              onChange={(e) => setUsePoints(e.target.checked)}
                            />
                            <span>
                              Redeem <strong>{maxRedeemablePts} Aayush Points</strong> (-{formatINR(maxRedeemablePts)})
                            </span>
                          </label>
                        )}
                        {pointsApplied > 0 && (
                          <div className="total-row discount-row">
                            <span>Rewards Redeemed</span>
                            <span>-{formatINR(pointsApplied)}</span>
                          </div>
                        )}
                        {giftWrapFee > 0 && (
                          <div className="total-row">
                            <span>Luxury Gift Wrap</span>
                            <span>{formatINR(giftWrapFee)}</span>
                          </div>
                        )}
                        {giftCardDiscount > 0 && (
                          <div className="total-row discount-row">
                            <span>Gift Card ({giftCardApplied?.code})</span>
                            <span>-{formatINR(giftCardDiscount)}</span>
                          </div>
                        )}
                        <div className="total-row">
                          <span>Shipping</span>
                          <span>{shipping === 0 ? "Free" : formatINR(shipping)}</span>
                        </div>
                        {codFee > 0 && (
                          <div className="total-row">
                            <span>COD Handling Fee</span>
                            <span>{formatINR(codFee)}</span>
                          </div>
                        )}
                        <div className="total-row grand-total">
                          <span>Total Payable</span>
                          <span>{formatINR(total)}</span>
                        </div>
                      </div>

                      {error && <p className="form-error">{error}</p>}
                      <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
                        {submitting ? (
                          <Spinner
                            size={14}
                            label={method === "razorpay" ? "Connecting to Gateway..." : "Placing Order..."}
                          />
                        ) : method === "razorpay" ? (
                          `Pay ${formatINR(total)} with Razorpay (Test)`
                        ) : (
                          `Place COD Order — ${formatINR(total)}`
                        )}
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

      <InvoiceModal order={invoiceOpen ? confirmed : null} onClose={() => setInvoiceOpen(false)} />
    </>
  );
}
