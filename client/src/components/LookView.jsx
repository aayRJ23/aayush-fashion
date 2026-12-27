import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Copy, Eye, ShoppingBag, Sparkles } from "lucide-react";
import { apiRequest, formatINR } from "../api";
import Spinner from "./Spinner";

export default function LookView({ shareCode, onBackHome, onAddBundle, onQuickView, showToast }) {
  const [look, setLook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    setLoading(true);
    setErr("");
    apiRequest(`/api/looks/share/${encodeURIComponent(shareCode)}`)
      .then((d) => setLook(d.look))
      .catch((e) => setErr(e.message || "Look not found."))
      .finally(() => setLoading(false));
  }, [shareCode]);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast?.("Shareable look link copied!");
    } catch {
      showToast?.(window.location.href);
    }
  };

  if (loading) {
    return (
      <section className="page-shell">
        <div className="container af-loading-panel">
          <Spinner size={28} />
          <span>Loading curated look...</span>
        </div>
      </section>
    );
  }

  if (err || !look) {
    return (
      <section className="page-shell">
        <div className="container track-box" style={{ textAlign: "center", padding: "3.5rem 1rem" }}>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.9rem" }}>Look not found</h2>
          <p style={{ color: "var(--text-muted)", margin: "0.5rem 0 1.2rem" }}>{err}</p>
          <button className="btn btn-primary" onClick={onBackHome}>Back to Store</button>
        </div>
      </section>
    );
  }

  const total = (look.items || []).reduce((s, p) => s + p.price, 0);
  const bundleEligible = new Set((look.items || []).map((p) => p.category)).size >= 3;
  const finalTotal = bundleEligible ? Math.round(total * 0.9) : total;

  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="page-shell">
      <div className="container">
        <div className="page-head">
          <div>
            <p className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <Sparkles size={13} color="var(--accent)" /> Shared Look &middot; {look.shareCode}
            </p>
            <h1 className="section-title">{look.title}</h1>
            <p className="section-subtitle">
              Styled by <strong>{look.authorName}</strong> &middot; <Eye size={13} style={{ verticalAlign: -2 }} /> {look.views} views
              {look.note ? ` — "${look.note}"` : ""}
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button className="btn btn-outline btn-sm" onClick={copyUrl}>
              <Copy size={14} /> Copy Link
            </button>
            <button className="btn btn-outline btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Store
            </button>
          </div>
        </div>

        <div className="products-grid">
          {(look.items || []).map((p) => (
            <div key={p.id} className="product-card" style={{ cursor: "pointer" }} onClick={() => onQuickView?.(p)}>
              <div className="product-media">
                <img src={p.image} alt={p.name} />
              </div>
              <div className="product-info">
                <span className="product-cat">{p.category}</span>
                <h3 className="product-title">{p.name}</h3>
                <div className="product-price-row">
                  <span className="price-current">{formatINR(p.price)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="track-box" style={{ marginTop: "2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <strong>Complete This Look</strong>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              {bundleEligible
                ? `3+ categories unlocked automatic 10% bundle discount (Save ${formatINR(total - finalTotal)})`
                : `${look.items.length} curated pieces ready to add`}
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => onAddBundle?.(look.items.map((x) => x.id))}>
            <ShoppingBag size={15} /> Add Entire Look &mdash; {formatINR(finalTotal)}
          </button>
        </div>
      </div>
    </motion.section>
  );
}
