import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  X,
  Sparkles,
  Upload,
  Scale,
  Printer,
  Star,
  ShoppingBag,
  Trash2,
  CheckCircle2
} from "lucide-react";
import QRCode from "qrcode";
import { apiRequest, formatINR } from "../api";
import Spinner from "./Spinner";

// =============================================================
// AI VISUAL SEARCH MODAL ("SHOP BY PHOTO")
// =============================================================
export function VisualSearchModal({ open, onClose, onQuickView, onAddToCart }) {
  const [preview, setPreview] = useState("");
  const [imageBase64, setImageBase64] = useState("");
  const [mimeType, setMimeType] = useState("image/jpeg");
  const [filename, setFilename] = useState("");
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setError("");
    }
  }, [open]);

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPG, PNG, or WebP).");
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setError("Image size must be under 4.5 MB.");
      return;
    }
    setError("");
    setFilename(file.name);
    setMimeType(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setPreview(dataUrl);
      setImageBase64(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const runSearch = async (e) => {
    e?.preventDefault();
    if (!imageBase64 && !hint.trim()) {
      setError("Upload a photo or type a quick style clue.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/ai/visual-search", {
        method: "POST",
        body: { imageBase64, mimeType, filename, hint: hint.trim() }
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setPreview("");
    setImageBase64("");
    setFilename("");
    setHint("");
    setResult(null);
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
              className="modal modal-md modal-pad"
              initial={{ opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
            >
              <button className="icon-btn modal-close" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
              <p className="eyebrow">
                <Sparkles size={12} style={{ verticalAlign: "-1px", marginRight: 5 }} />
                AI Visual Search
              </p>
              <h2 className="modal-title">Shop by Photo</h2>
              <p className="modal-sub">
                Upload any outfit photo — Gemini Vision (or smart catalog matcher) finds closest Aayush Fashion pieces.
              </p>

              <form onSubmit={runSearch}>
                <div
                  className={`visual-dropzone ${preview ? "has-preview" : ""}`}
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFile(e.dataTransfer.files?.[0]);
                  }}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                  {preview ? (
                    <img src={preview} alt="Uploaded fashion query" className="visual-preview-img" />
                  ) : (
                    <>
                      <Upload size={26} color="var(--accent)" />
                      <strong>Click or drop a fashion photo</strong>
                      <span>Supports JPG, PNG, WebP up to 4.5 MB</span>
                    </>
                  )}
                </div>

                <div className="form-field" style={{ marginTop: "0.85rem" }}>
                  <label>Optional style clue (color, occasion, item)</label>
                  <input
                    value={hint}
                    onChange={(e) => setHint(e.target.value)}
                    placeholder="e.g. black leather jacket, floral dress, white sneakers..."
                  />
                </div>

                {error && <p className="form-error">{error}</p>}

                <div style={{ display: "flex", gap: "0.65rem", marginTop: "0.9rem", flexWrap: "wrap" }}>
                  <button className="btn btn-primary" type="submit" disabled={loading}>
                    {loading ? (
                      <Spinner size={14} label="Analyzing Style..." />
                    ) : (
                      <>
                        <Camera size={15} /> Find Similar Pieces
                      </>
                    )}
                  </button>
                  {(preview || result) && (
                    <button type="button" className="btn btn-outline" onClick={reset}>
                      Clear
                    </button>
                  )}
                </div>
              </form>

              {result && (
                <div className="visual-results">
                  <div className="ai-insight-banner">
                    <div>
                      <strong>
                        {result.aiMode === "gemini-vision" ? "Gemini Vision Analysis" : "Smart Style Match"}
                      </strong>
                      <p>{result.detected?.summary}</p>
                    </div>
                    {result.detected?.category && (
                      <span className="ai-pill">{result.detected.category}</span>
                    )}
                  </div>
                  <div className="visual-grid">
                    {(result.results || []).map((p) => (
                      <div key={p.id} className="visual-result-card">
                        <img
                          src={p.image}
                          alt={p.name}
                          onClick={() => {
                            onClose();
                            onQuickView(p);
                          }}
                        />
                        <div className="visual-result-info">
                          <strong>{p.name}</strong>
                          <span>
                            {formatINR(p.price)} &middot; {p.matchScore}% match
                          </span>
                          <button
                            className="btn btn-outline btn-sm"
                            style={{ width: "100%", marginTop: "0.35rem" }}
                            onClick={() => onAddToCart(p, p.sizes?.[0], 1)}
                          >
                            <ShoppingBag size={12} /> Add
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

// =============================================================
// SMART COMPARE TRAY & SIDE-BY-SIDE MODAL
// =============================================================
export function CompareTray({ items, onOpen, onRemove, onClear }) {
  return (
    <AnimatePresence>
      {items.length > 0 && (
        <motion.div
          className="compare-tray"
          initial={{ y: 90, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 90, opacity: 0 }}
        >
          <div className="compare-tray-items">
            <Scale size={16} color="var(--accent)" />
            <span className="compare-tray-label">Compare ({items.length}/3):</span>
            {items.map((p) => (
              <div key={p.id} className="compare-chip">
                <img src={p.image} alt={p.name} />
                <span>{p.name.slice(0, 16)}{p.name.length > 16 ? "…" : ""}</span>
                <button onClick={() => onRemove(p.id)} aria-label={`Remove ${p.name}`}>
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
          <div className="compare-tray-actions">
            <button className="btn btn-primary btn-sm" onClick={onOpen} disabled={items.length < 2}>
              Compare Now
            </button>
            <button className="icon-btn" onClick={onClear} title="Clear compare">
              <Trash2 size={15} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CompareModal({ open, onClose, items, onRemove, onAddToCart }) {
  const bestPrice = items.length ? Math.min(...items.map((p) => p.price)) : 0;
  const bestRating = items.length ? Math.max(...items.map((p) => Number(p.rating || 0))) : 0;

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
              className="modal modal-lg modal-pad"
              initial={{ opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
            >
              <button className="icon-btn modal-close" onClick={onClose}>
                <X size={18} />
              </button>
              <p className="eyebrow">Side-by-Side Spec View</p>
              <h2 className="modal-title">Compare Pieces</h2>

              <div className="compare-table-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>Attribute</th>
                      {items.map((p) => (
                        <th key={p.id}>
                          <div className="compare-head-card">
                            <button className="compare-remove-x" onClick={() => onRemove(p.id)}>
                              <X size={12} />
                            </button>
                            <img src={p.image} alt={p.name} />
                            <strong>{p.name}</strong>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Category</td>
                      {items.map((p) => (
                        <td key={p.id}>{p.category}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Price</td>
                      {items.map((p) => (
                        <td key={p.id}>
                          <strong style={{ color: p.price === bestPrice ? "var(--success)" : undefined }}>
                            {formatINR(p.price)}
                          </strong>
                          {p.price === bestPrice && <span className="ai-mini-badge">Best Value</span>}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Rating</td>
                      {items.map((p) => (
                        <td key={p.id}>
                          <Star size={12} fill="#d49b35" color="#d49b35" style={{ verticalAlign: "-1px" }} />{" "}
                          {Number(p.rating).toFixed(1)} ({p.reviews})
                          {Number(p.rating) === bestRating && <span className="ai-mini-badge">Top Rated</span>}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Finish / Color</td>
                      {items.map((p) => (
                        <td key={p.id}>
                          <span className="color-swatch" style={{ background: p.colorHex, verticalAlign: "-3px", marginRight: 6 }} />
                          {p.color}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Sizes</td>
                      {items.map((p) => (
                        <td key={p.id}>{(p.sizes || ["One Size"]).join(", ")}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Stock</td>
                      {items.map((p) => (
                        <td key={p.id}>
                          {p.stock > 0 ? (
                            <span style={{ color: p.stock <= 10 ? "var(--warning)" : "var(--success)" }}>
                              {p.stock} available
                            </span>
                          ) : (
                            <span style={{ color: "var(--danger)" }}>Out of stock</span>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Action</td>
                      {items.map((p) => (
                        <td key={p.id}>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => onAddToCart(p, p.sizes?.[0], 1)}
                          >
                            Add to Bag
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

// =============================================================
// BRANDED TAX INVOICE MODAL (WITH TRACKING QR CODE + PDF PRINT)
// =============================================================
export function InvoiceModal({ order, onClose }) {
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    if (!order) return;
    const trackUrl = `${window.location.origin}/#track-${order.orderCode}`;
    QRCode.toDataURL(trackUrl, { width: 120, margin: 1, color: { dark: "#161412", light: "#ffffff" } })
      .then(setQrUrl)
      .catch(() => setQrUrl(""));
  }, [order]);

  if (!order) return null;

  const gstRate = 0.12;
  const taxableValue = Math.round(order.subtotal / (1 + gstRate));
  const gstAmount = order.subtotal - taxableValue;

  return (
    <AnimatePresence>
      <>
        <motion.div
          className="backdrop invoice-no-print"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
        <div className="modal-center-wrap invoice-print-wrap">
          <motion.div
            className="modal modal-md invoice-card"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
          >
            <button className="icon-btn modal-close invoice-no-print" onClick={onClose} aria-label="Close invoice">
              <X size={18} />
            </button>

            <div className="invoice-sheet">
              <div className="invoice-head">
                <div>
                  <div className="invoice-brand">AAYUSH <span>FASHION</span></div>
                  <p className="invoice-muted">Tax Invoice &bull; Order Receipt</p>
                </div>
                <div className="invoice-meta-right">
                  <strong>#{order.orderCode}</strong>
                  <span>{order.createdAt || new Date().toLocaleDateString("en-IN")}</span>
                  <span className={`pay-status-chip ${order.paymentStatus}`}>{order.paymentStatus}</span>
                </div>
              </div>

              <div className="invoice-parties">
                <div>
                  <span className="invoice-label">Billed &amp; Shipped To</span>
                  <strong>{order.customerName}</strong>
                  <p>{order.shippingAddress}</p>
                  <p>{order.shippingCity}</p>
                  <p>{order.customerEmail} &middot; {order.customerPhone}</p>
                </div>
                <div className="invoice-qr-box">
                  {qrUrl && <img src={qrUrl} alt={`Track ${order.orderCode}`} />}
                  <span>Scan to Track</span>
                </div>
              </div>

              <table className="invoice-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Size</th>
                    <th>Qty</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).map((item, i) => (
                    <tr key={i}>
                      <td>{item.name}</td>
                      <td>{item.size}</td>
                      <td>{item.quantity}</td>
                      <td style={{ textAlign: "right" }}>{formatINR(item.unitPrice * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="invoice-totals">
                <div className="total-row">
                  <span>Taxable Value (Excl. 12% GST)</span>
                  <span>{formatINR(taxableValue)}</span>
                </div>
                <div className="total-row">
                  <span>GST (CGST 6% + SGST 6%)</span>
                  <span>{formatINR(gstAmount)}</span>
                </div>
                {order.flashDiscount > 0 && (
                  <div className="total-row discount-row">
                    <span>Flash Drop Discount</span>
                    <span>-{formatINR(order.flashDiscount)}</span>
                  </div>
                )}
                {order.discount > 0 && (
                  <div className="total-row discount-row">
                    <span>Promo Discount ({order.promoCode})</span>
                    <span>-{formatINR(order.discount)}</span>
                  </div>
                )}
                {order.pointsRedeemed > 0 && (
                  <div className="total-row discount-row">
                    <span>Rewards Redeemed</span>
                    <span>-{formatINR(order.pointsRedeemed)}</span>
                  </div>
                )}
                {order.giftWrapFee > 0 && (
                  <div className="total-row">
                    <span>Luxury Gift Wrap</span>
                    <span>{formatINR(order.giftWrapFee)}</span>
                  </div>
                )}
                {order.giftCardDiscount > 0 && (
                  <div className="total-row discount-row">
                    <span>Gift Card ({order.giftCardCode})</span>
                    <span>-{formatINR(order.giftCardDiscount)}</span>
                  </div>
                )}
                <div className="total-row">
                  <span>Shipping</span>
                  <span>{order.shippingFee === 0 ? "Free" : formatINR(order.shippingFee)}</span>
                </div>
                {order.codFee > 0 && (
                  <div className="total-row">
                    <span>COD Handling Fee</span>
                    <span>{formatINR(order.codFee)}</span>
                  </div>
                )}
                <div className="total-row grand-total">
                  <span>Grand Total</span>
                  <span>{formatINR(order.total)}</span>
                </div>
              </div>

              <div className="invoice-foot-note">
                <CheckCircle2 size={14} color="var(--success)" />
                <span>
                  Payment via {String(order.paymentMethod || "cod").toUpperCase()}
                  {order.razorpayPaymentId ? ` · Ref ${order.razorpayPaymentId}` : ""}
                  {" · "}Thank you for shopping with Aayush Fashion.
                </span>
              </div>
            </div>

            <div className="invoice-actions invoice-no-print">
              <button className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> Print / Save as PDF
              </button>
              <button className="btn btn-outline" onClick={onClose}>
                Close
              </button>
            </div>
          </motion.div>
        </div>
      </>
    </AnimatePresence>
  );
}
