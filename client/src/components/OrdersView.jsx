import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { PackageCheck, Search, ArrowLeft, Radio, FileText } from "lucide-react";
import { apiRequest, formatINR, getToken } from "../api";
import { getSocket } from "../socket";
import { InvoiceModal } from "./AIFeatures";
import Spinner from "./Spinner";

const STEPS = ["Placed", "Packed", "Shipped", "Delivered"];

export default function OrdersView({ user, onOpenAuth, onBackHome, showToast }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [trackCode, setTrackCode] = useState("AF-854210");
  const [tracked, setTracked] = useState(null);
  const [trackError, setTrackError] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [returnTargetId, setReturnTargetId] = useState(null);
  const [returnType, setReturnType] = useState("return");
  const [returnReason, setReturnReason] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [smartSwap, setSmartSwap] = useState(null);

  const openSmartExchange = async (ord) => {
    setBusyId(ord.id);
    try {
      const info = await apiRequest(`/api/orders/${ord.id}/smart-exchange`, {
        method: "POST",
        body: {}
      });
      setSmartSwap({ orderId: ord.id, orderCode: ord.orderCode, ...info });
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmSmartExchange = async (targetSize) => {
    if (!smartSwap) return;
    setBusyId(smartSwap.orderId);
    try {
      const res = await apiRequest(`/api/orders/${smartSwap.orderId}/smart-exchange`, {
        method: "POST",
        body: { targetSize }
      });
      setOrders((prev) => prev.map((o) => (o.id === smartSwap.orderId ? res.order : o)));
      setSmartSwap(null);
      showToast?.(res.message || "Smart size exchange submitted!");
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const cancelOrder = async (ord) => {
    setBusyId(ord.id);
    try {
      const res = await apiRequest(`/api/orders/${ord.id}/cancel`, {
        method: "POST",
        body: { reason: "Cancelled by customer from My Orders" }
      });
      setOrders((prev) => prev.map((o) => (o.id === ord.id ? res.order : o)));
      if (showToast) showToast(res.message || "Order cancelled & stock restored.");
    } catch (err) {
      if (showToast) showToast(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const submitReturn = async (e, ordId) => {
    e.preventDefault();
    setBusyId(ordId);
    try {
      const res = await apiRequest(`/api/orders/${ordId}/return`, {
        method: "POST",
        body: { type: returnType, reason: returnReason }
      });
      setOrders((prev) => prev.map((o) => (o.id === ordId ? res.order : o)));
      setReturnTargetId(null);
      setReturnReason("");
      if (showToast) showToast(res.message || "Request submitted!");
    } catch (err) {
      if (showToast) showToast(err.message);
    } finally {
      setBusyId(null);
    }
  };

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

  // Real-time Socket.IO subscription (instant sub-second order status updates)
  useEffect(() => {
    const socket = getSocket();
    const syncConnected = () => setLiveConnected(socket.connected);
    syncConnected();

    if (tracked?.orderCode) {
      socket.emit("order:subscribe", tracked.orderCode);
    }

    const onUpdated = (data) => {
      setOrders((prev) =>
        prev.map((o) =>
          o.orderCode === data.orderCode
            ? { ...(data.order || o), status: data.status || o.status, paymentStatus: data.paymentStatus || o.paymentStatus }
            : o
        )
      );
      setTracked((prev) =>
        prev && prev.orderCode === data.orderCode
          ? { ...prev, status: data.status || prev.status, paymentStatus: data.paymentStatus || prev.paymentStatus }
          : prev
      );
      if (showToast) showToast(`Live update: #${data.orderCode} is now ${data.status}`);
    };
    const onCreated = (data) => {
      if (data.order && user) {
        setOrders((prev) =>
          prev.some((o) => o.orderCode === data.orderCode) ? prev : [data.order, ...prev]
        );
      }
    };

    socket.on("connect", syncConnected);
    socket.on("disconnect", syncConnected);
    socket.on("order:updated", onUpdated);
    socket.on("order:created", onCreated);

    return () => {
      if (tracked?.orderCode) socket.emit("order:unsubscribe", tracked.orderCode);
      socket.off("connect", syncConnected);
      socket.off("disconnect", syncConnected);
      socket.off("order:updated", onUpdated);
      socket.off("order:created", onCreated);
    };
  }, [tracked?.orderCode, user, showToast]);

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
            <p className="eyebrow" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              Your Aayush Account
              <span className={`live-sse-badge ${liveConnected ? "online" : ""}`}>
                <Radio size={11} /> {liveConnected ? "Live Updates" : "Connecting"}
              </span>
            </p>
            <h1 className="section-title">Orders &amp; Tracking</h1>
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
            Enter your order confirmation ID (e.g. <strong>#AF-854210</strong>) for real-time dispatch updates.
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
          <div className="af-loading-panel">
            <Spinner size={28} />
            <span>Loading your orders...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="track-box" style={{ textAlign: "center", padding: "2.5rem" }}>
            <p style={{ color: "var(--text-muted)" }}>
              No orders linked to {user.email} yet. Explore our latest collection to place your first order!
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
                      {ord.codFee > 0 ? ` · +${formatINR(ord.codFee)} COD fee` : ""}
                      {ord.razorpayPaymentId ? ` · ${ord.razorpayPaymentId}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                    <strong>{formatINR(ord.total)}</strong>
                    {ord.paymentStatus && (
                      <span className={`pay-status-chip ${ord.paymentStatus}`}>{ord.paymentStatus}</span>
                    )}
                    <span className={`status-chip ${ord.status}`}>{ord.status}</span>
                    {ord.returnRequest?.status && (
                      <span className={`sentiment-chip ${ord.returnRequest.status === "Approved" ? "Positive" : ord.returnRequest.status === "Rejected" ? "Caution" : "Mixed"}`}>
                        {ord.returnRequest.type.toUpperCase()}: {ord.returnRequest.status}
                      </span>
                    )}
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setInvoiceOrder(ord)}
                      title="Open Tax Invoice with QR Code"
                    >
                      <FileText size={13} /> Invoice PDF
                    </button>
                    {["Placed", "Packed"].includes(ord.status) && (
                      <button
                        className="btn-danger-outline"
                        disabled={busyId === ord.id}
                        onClick={() => cancelOrder(ord)}
                      >
                        Cancel Order
                      </button>
                    )}
                    {ord.status === "Delivered" && !ord.returnRequest?.status && (
                      <>
                        <button
                          className="btn btn-outline btn-sm"
                          disabled={busyId === ord.id}
                          onClick={() => openSmartExchange(ord)}
                        >
                          1-Click Size Swap
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setReturnTargetId(returnTargetId === ord.id ? null : ord.id);
                            setReturnType("return");
                            setReturnReason("");
                          }}
                        >
                          Return / Exchange
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {smartSwap?.orderId === ord.id && (
                  <div className="ai-subpanel" style={{ marginBottom: "0.8rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: "0.84rem" }}>
                        1-Click Size Exchange &mdash; Currently {smartSwap.currentSize}
                      </strong>
                      <button type="button" className="btn-text" onClick={() => setSmartSwap(null)}>Close</button>
                    </div>
                    <p className="ai-sub-note">Pick an in-stock size for {smartSwap.productName}:</p>
                    <div className="size-pills">
                      {(smartSwap.alternatives || []).map((alt) => (
                        <button
                          key={alt.size}
                          type="button"
                          disabled={alt.stock <= 0 || busyId === ord.id}
                          className={`size-pill ${alt.stock <= 0 ? "oos" : ""}`}
                          onClick={() => confirmSmartExchange(alt.size)}
                        >
                          {alt.size} ({alt.stock > 0 ? `${alt.stock} left` : "OOS"})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {ord.giftWrap && (
                  <p style={{ fontSize: "0.74rem", color: "var(--accent)", margin: "0.25rem 0" }}>
                    Gift Wrapped (+₹{ord.giftWrapFee || 99}){ord.giftNote ? ` · Note: "${ord.giftNote}"` : ""}
                  </p>
                )}

                {(ord.pointsEarned > 0 || ord.pointsRedeemed > 0 || ord.giftCardDiscount > 0 || ord.flashDiscount > 0) && (
                  <p style={{ fontSize: "0.75rem", color: "var(--accent)", margin: "0.35rem 0 0.5rem" }}>
                    {[
                      ord.flashDiscount > 0 ? `Flash Drop -${formatINR(ord.flashDiscount)}` : "",
                      ord.giftCardDiscount > 0 ? `Gift Card -${formatINR(ord.giftCardDiscount)}` : "",
                      ord.pointsEarned > 0 ? `+${ord.pointsEarned} reward pts earned` : "",
                      ord.pointsRedeemed > 0 ? `${ord.pointsRedeemed} pts redeemed` : ""
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}

                {returnTargetId === ord.id && (
                  <form className="ai-subpanel" onSubmit={(e) => submitReturn(e, ord.id)} style={{ marginBottom: "0.8rem" }}>
                    <strong style={{ fontSize: "0.84rem" }}>Request Return or Size Exchange</strong>
                    <div className="ai-alert-row">
                      <select
                        value={returnType}
                        onChange={(e) => setReturnType(e.target.value)}
                        style={{ padding: "0.48rem 0.6rem", borderRadius: 8, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text)" }}
                      >
                        <option value="return">Return (Refund)</option>
                        <option value="exchange">Size Exchange</option>
                      </select>
                      <input
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder="Short reason (e.g. need size L, fit too snug)..."
                        required
                      />
                      <button className="btn btn-primary btn-sm" type="submit" disabled={busyId === ord.id}>
                        Submit Request
                      </button>
                    </div>
                  </form>
                )}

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
      <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
    </motion.section>
  );
}
