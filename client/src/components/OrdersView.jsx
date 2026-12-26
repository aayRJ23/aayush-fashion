import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { PackageCheck, Search, ArrowLeft } from "lucide-react";
import { apiRequest, formatINR } from "../api";

const STEPS = ["Placed", "Packed", "Shipped", "Delivered"];

export default function OrdersView({ user, onOpenAuth, onBackHome }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [trackCode, setTrackCode] = useState("AF-854210");
  const [tracked, setTracked] = useState(null);
  const [trackError, setTrackError] = useState("");

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoading(true);
    apiRequest("/api/orders/mine")
      .then((d) => setOrders(d.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user]);

  const handleTrack = async (e) => {
    e.preventDefault();
    setTrackError("");
    setTracked(null);
    if (!trackCode.trim()) return;
    try {
      const data = await apiRequest(
        `/api/orders/track/${encodeURIComponent(trackCode.trim())}`
      );
      setTracked(data.order);
    } catch (err) {
      setTrackError(err.message);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="page-shell"
    >
      <div className="container">
        <div className="page-head">
          <div>
            <p className="eyebrow">Real MongoDB Atlas Order History</p>
            <h1 className="section-title">Orders &amp; Live Tracking</h1>
          </div>
          <button className="btn btn-outline btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Store
          </button>
        </div>

        {/* Live Tracking Lookup */}
        <div className="track-box">
          <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.45rem" }}>
            Track Any Order by ID
          </strong>
          <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Try sample seeded IDs: <strong>#AF-854210</strong> or <strong>#AF-741902</strong> (or
            any new order you place).
          </p>
          <form className="track-row" onSubmit={handleTrack}>
            <input
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Enter Order ID e.g. AF-854210"
            />
            <button className="btn btn-primary" type="submit">
              <Search size={15} /> Track
            </button>
          </form>
          {trackError && <p className="form-error">{trackError}</p>}
          {tracked && (
            <div style={{ marginTop: "1.2rem", paddingTop: "1.1rem", borderTop: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.6rem" }}>
                <strong>Order #{tracked.orderCode}</strong>
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  {tracked.paymentStatus && (
                    <span className={`pay-status-chip ${tracked.paymentStatus}`}>{tracked.paymentStatus}</span>
                  )}
                  <span className={`status-chip ${tracked.status}`}>{tracked.status}</span>
                </div>
              </div>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: "0.3rem" }}>
                {tracked.itemCount} item(s) &middot; {formatINR(tracked.total)} &middot;{" "}
                {tracked.shippingCity}
                {tracked.razorpayPaymentId ? ` · Txn: ${tracked.razorpayPaymentId}` : ""}
              </p>
              <div className="timeline">
                {STEPS.map((st, idx) => {
                  const activeIdx = STEPS.indexOf(tracked.status);
                  const done = tracked.status !== "Cancelled" && idx <= activeIdx;
                  return (
                    <div key={st} className={`tl-step ${done ? "done" : ""}`}>
                      <div className="tl-dot">{done ? "✓" : idx + 1}</div>
                      {st}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Signed-in user order history */}
        {!user ? (
          <div className="track-box" style={{ textAlign: "center", padding: "3rem 1.5rem" }}>
            <PackageCheck size={36} color="var(--accent)" style={{ marginBottom: "0.7rem" }} />
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.8rem" }}>
              Sign In to View Your Full History
            </h2>
            <p style={{ color: "var(--text-muted)", margin: "0.4rem auto 1.4rem", maxWidth: 420 }}>
              Use the demo account <strong>demo@aayushfashion.com / Demo@1234</strong> or create your
              own account.
            </p>
            <button className="btn btn-primary" onClick={onOpenAuth}>
              Sign In / Register
            </button>
          </div>
        ) : loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading orders from MongoDB Atlas...</p>
        ) : orders.length === 0 ? (
          <div className="track-box" style={{ textAlign: "center", padding: "2.5rem" }}>
            <p style={{ color: "var(--text-muted)" }}>
              No orders linked to {user.email} yet. Place a demo checkout order to see it here!
            </p>
          </div>
        ) : (
          orders.map((ord) => {
            const activeIdx = STEPS.indexOf(ord.status);
            return (
              <div key={ord.id} className="order-card">
                <div className="order-card-head">
                  <div>
                    <strong style={{ fontSize: "1.02rem" }}>Order #{ord.orderCode}</strong>
                    <div style={{ fontSize: "0.76rem", color: "var(--text-subtle)" }}>
                      {ord.createdAt} &middot; {ord.shippingCity} &middot;{" "}
                      {ord.paymentMethod.toUpperCase()}
                      {ord.paymentChannel && ord.paymentChannel !== ord.paymentMethod ? ` (${ord.paymentChannel.toUpperCase()})` : ""}
                      {ord.razorpayPaymentId ? ` · ${ord.razorpayPaymentId}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                    <strong>{formatINR(ord.total)}</strong>
                    {ord.paymentStatus && (
                      <span className={`pay-status-chip ${ord.paymentStatus}`}>{ord.paymentStatus}</span>
                    )}
                    <span className={`status-chip ${ord.status}`}>{ord.status}</span>
                  </div>
                </div>

                {ord.status !== "Cancelled" && (
                  <div className="timeline">
                    {STEPS.map((st, idx) => {
                      const done = idx <= activeIdx;
                      return (
                        <div key={st} className={`tl-step ${done ? "done" : ""}`}>
                          <div className="tl-dot">{done ? "✓" : idx + 1}</div>
                          {st}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="order-items-mini">
                  {ord.items.map((item, i) => (
                    <div key={i} className="order-item-pill">
                      <img src={item.image} alt={item.name} />
                      <div>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-subtle)" }}>
                          {item.size} &times; {item.quantity} &middot; {formatINR(item.unitPrice)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </motion.section>
  );
}
