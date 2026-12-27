import React, { useState, useEffect, useRef, useCallback } from "react";
import { Zap, Gift, Headphones, Activity, Trash2, Send, RefreshCw, Check, CheckCheck } from "lucide-react";
import { apiRequest, formatINR } from "../api";
import { getSocket } from "../socket";
import Spinner from "./Spinner";

export function AdminFlashSalesPanel({ showToast }) {
  const [sales, setSales] = useState([]);
  const [title, setTitle] = useState("Midnight Atelier Drop");
  const [discountPercent, setDiscountPercent] = useState(15);
  const [durationHours, setDurationHours] = useState(2);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiRequest("/api/admin/flash-sales")
      .then((d) => setSales(d.sales || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const launch = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest("/api/admin/flash-sales", {
        method: "POST",
        body: { title, discountPercent: Number(discountPercent), durationHours: Number(durationHours) }
      });
      showToast?.("Flash Drop is LIVE for all shoppers!");
      load();
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setBusy(false);
    }
  };

  const endSale = async (id) => {
    try {
      await apiRequest(`/api/admin/flash-sales/${id}`, { method: "DELETE" });
      showToast?.("Flash Drop ended.");
      load();
    } catch (err) {
      showToast?.(err.message);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      <form className="admin-panel" onSubmit={launch}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.45rem", display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.8rem" }}>
          <Zap size={18} color="var(--accent)" /> Launch Live Flash Drop
        </h3>
        <div className="promo-create-grid">
          <div className="form-field">
            <label>Drop Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="form-field">
            <label>Extra Discount %</label>
            <input required type="number" min="5" max="60" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
          </div>
          <div className="form-field">
            <label>Duration (Hours)</label>
            <input required type="number" min="1" max="72" value={durationHours} onChange={(e) => setDurationHours(e.target.value)} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? <Spinner size={13} /> : "Go Live"}
          </button>
        </div>
      </form>

      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Discount</th>
              <th>Ends At</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)", padding: "1.8rem" }}>No flash drops created yet.</td></tr>
            ) : (
              sales.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.title}</strong></td>
                  <td>{s.discountPercent}% off</td>
                  <td className="td-sub">{new Date(s.endsAt).toLocaleString("en-IN")}</td>
                  <td><span className={`status-chip ${s.active ? "Delivered" : "Cancelled"}`}>{s.active ? "Live" : "Ended"}</span></td>
                  <td>
                    {s.active && (
                      <button className="btn-danger-outline" onClick={() => endSale(s.id)}>End Now</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminGiftCardsPanel({ showToast }) {
  const [cards, setCards] = useState([]);
  const [amount, setAmount] = useState(2000);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [customCode, setCustomCode] = useState("");

  const load = useCallback(() => {
    apiRequest("/api/admin/gift-cards")
      .then((d) => setCards(d.giftCards || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const issue = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/api/admin/gift-cards", {
        method: "POST",
        body: {
          amount: Number(amount),
          recipientEmail: recipientEmail.trim(),
          code: customCode.trim().toUpperCase() || undefined
        }
      });
      showToast?.(`Issued gift card ${res.giftCard.code}!`);
      setRecipientEmail("");
      setCustomCode("");
      load();
    } catch (err) {
      showToast?.(err.message);
    }
  };

  const remove = async (id) => {
    await apiRequest(`/api/admin/gift-cards/${id}`, { method: "DELETE" }).catch(() => {});
    load();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      <form className="admin-panel" onSubmit={issue}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.45rem", display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.8rem" }}>
          <Gift size={18} color="var(--accent)" /> Issue Digital Gift Card
        </h3>
        <div className="promo-create-grid">
          <div className="form-field">
            <label>Amount (₹)</label>
            <input required type="number" min="100" max="50000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="form-field">
            <label>Recipient Email (optional)</label>
            <input type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} placeholder="client@example.com" />
          </div>
          <div className="form-field">
            <label>Custom Code (optional)</label>
            <input value={customCode} onChange={(e) => setCustomCode(e.target.value.toUpperCase())} placeholder="AF-VIP-2026" />
          </div>
          <button className="btn btn-primary" type="submit">Issue Card</button>
        </div>
      </form>

      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Initial</th>
              <th>Balance</th>
              <th>Recipient</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {cards.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-muted)", padding: "1.8rem" }}>No digital gift cards issued yet.</td></tr>
            ) : (
              cards.map((g) => (
                <tr key={g.id}>
                  <td><strong>{g.code}</strong></td>
                  <td>{formatINR(g.initialValue)}</td>
                  <td>{formatINR(g.balance)}</td>
                  <td className="td-sub">{g.recipientEmail || "Any shopper"}</td>
                  <td><span className={`status-chip ${g.active ? "Delivered" : "Cancelled"}`}>{g.active ? "Active" : "Used"}</span></td>
                  <td>
                    <button className="icon-btn" style={{ color: "var(--danger)" }} onClick={() => remove(g.id)} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminLiveSupportPanel({ adminUser, showToast }) {
  const [conversations, setConversations] = useState([]);
  const [activeCid, setActiveCid] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState("");
  const [custTyping, setCustTyping] = useState(false);
  const endRef = useRef(null);

  const loadConvs = useCallback(() => {
    apiRequest("/api/admin/support/conversations")
      .then((d) => {
        const list = d.conversations || [];
        setConversations(list);
        setActiveCid((curr) => curr || list[0]?.conversationId || null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadConvs();
  }, [loadConvs]);

  useEffect(() => {
    if (!activeCid) return;
    apiRequest(`/api/support/messages/${encodeURIComponent(activeCid)}`)
      .then((d) => setMessages(d.messages || []))
      .catch(() => {});
    apiRequest("/api/support/read", {
      method: "POST",
      body: { conversationId: activeCid, asAdmin: true }
    }).then(() => loadConvs()).catch(() => {});

    const socket = getSocket();
    socket.emit("support:join", activeCid);

    const onMsg = ({ conversationId, message }) => {
      loadConvs();
      if (conversationId === activeCid && message) {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      }
    };
    const onTyping = ({ conversationId, isTyping, senderRole }) => {
      if (conversationId === activeCid && senderRole === "customer") {
        setCustTyping(Boolean(isTyping));
      }
    };
    const onRead = ({ conversationId, readerRole }) => {
      if (conversationId === activeCid && readerRole === "customer") {
        setMessages((prev) => prev.map((m) => ({ ...m, readByCustomer: true })));
      }
    };

    socket.on("support:message", onMsg);
    socket.on("support:typing", onTyping);
    socket.on("support:read", onRead);
    return () => {
      socket.emit("support:leave", activeCid);
      socket.off("support:message", onMsg);
      socket.off("support:typing", onTyping);
      socket.off("support:read", onRead);
    };
  }, [activeCid, loadConvs]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, custTyping]);

  const sendReply = async (e) => {
    e.preventDefault();
    if (!activeCid || !reply.trim()) return;
    const text = reply.trim();
    setReply("");
    getSocket().emit("support:typing", {
      conversationId: activeCid,
      isTyping: false,
      senderName: adminUser?.name || "Concierge",
      senderRole: "admin"
    });
    try {
      const res = await apiRequest("/api/support/messages", {
        method: "POST",
        body: { conversationId: activeCid, text, asAdmin: true }
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      loadConvs();
    } catch (err) {
      showToast?.(err.message);
    }
  };

  return (
    <div className="admin-support-grid">
      <div className="admin-panel" style={{ padding: "0.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.25rem 0.45rem 0.7rem" }}>
          <strong style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
            <Headphones size={16} color="var(--accent)" /> Live Inbox
          </strong>
          <button className="icon-btn" onClick={loadConvs} title="Refresh"><RefreshCw size={14} /></button>
        </div>
        {conversations.length === 0 ? (
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", padding: "1.2rem 0.5rem" }}>
            No live concierge chats yet. Open Chatbot &rarr; &ldquo;Live Concierge&rdquo; to test!
          </p>
        ) : (
          <div className="support-conv-list">
            {conversations.map((c) => (
              <button
                key={c.conversationId}
                type="button"
                className={`support-conv-item ${activeCid === c.conversationId ? "active" : ""}`}
                onClick={() => setActiveCid(c.conversationId)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.4rem" }}>
                  <strong>{c.customerName}</strong>
                  {c.unread > 0 && <span className="nav-badge" style={{ position: "static" }}>{c.unread}</span>}
                </div>
                <p>{c.lastMessage}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="admin-panel admin-support-thread">
        {!activeCid ? (
          <p style={{ color: "var(--text-muted)", margin: "auto" }}>Select a conversation to reply live.</p>
        ) : (
          <>
            <div className="support-messages" style={{ flex: 1, minHeight: 280, maxHeight: 420 }}>
              {messages.map((m) => {
                const mine = m.senderRole === "admin";
                return (
                  <div key={m.id} className={`support-bubble-row ${mine ? "mine" : "theirs"}`}>
                    <div className="support-bubble">
                      {m.orderCode && <span className="support-order-chip">#{m.orderCode}</span>}
                      <p>{m.text}</p>
                      <div className="support-bubble-meta">
                        <span>{new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                        {mine && (m.readByCustomer ? <CheckCheck size={12} color="var(--accent)" /> : <Check size={12} />)}
                      </div>
                    </div>
                  </div>
                );
              })}
              {custTyping && <div className="support-typing">Customer is typing...</div>}
              <div ref={endRef} />
            </div>
            <form className="support-input-bar" onSubmit={sendReply}>
              <input
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value);
                  getSocket().emit("support:typing", {
                    conversationId: activeCid,
                    isTyping: e.target.value.trim().length > 0,
                    senderName: adminUser?.name || "Concierge",
                    senderRole: "admin"
                  });
                }}
                placeholder="Write a live reply..."
              />
              <button type="submit" className="btn btn-primary btn-sm"><Send size={14} /></button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export function AdminSystemHealthPanel() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiRequest("/api/admin/system-health");
      setHealth(d);
    } catch {
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [load]);

  if (loading && !health) {
    return (
      <div className="af-loading-panel">
        <Spinner size={24} />
        <span>Measuring system telemetry...</span>
      </div>
    );
  }
  if (!health) return <div className="admin-panel">Could not load system metrics.</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <Activity size={18} color="var(--accent)" /> System Health &amp; Observability
        </h3>
        <button className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
      </div>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span>MongoDB Ping</span>
          <strong>{health.dbPingMs} ms</strong>
          <small>{health.ok ? "Healthy" : "Degraded"} &middot; {health.dbName}</small>
        </div>
        <div className="kpi-card">
          <span>LRU Cache Hit Ratio</span>
          <strong>{health.cache.hitRatioPercent}%</strong>
          <small>{health.cache.hits} hits / {health.cache.misses} misses ({health.cache.entries} keys)</small>
        </div>
        <div className="kpi-card">
          <span>API Avg / P95 Latency</span>
          <strong>{health.latency.avgMs} ms</strong>
          <small>P95: {health.latency.p95Ms} ms &middot; Errors: {health.latency.errorRatePercent}%</small>
        </div>
        <div className="kpi-card">
          <span>Socket.IO Live</span>
          <strong>{health.realtime.sockets} clients</strong>
          <small>{health.realtime.rooms} active rooms &middot; SSE: {health.realtime.sseClients}</small>
        </div>
        <div className="kpi-card">
          <span>Process Memory (Heap)</span>
          <strong>{health.memoryMB.heapUsed} MB</strong>
          <small>RSS: {health.memoryMB.rss} MB &middot; {health.nodeVersion}</small>
        </div>
        <div className="kpi-card">
          <span>Uptime</span>
          <strong>{Math.floor(health.uptimeSeconds / 60)}m {health.uptimeSeconds % 60}s</strong>
          <small>Auto-refreshes every 10s</small>
        </div>
      </div>

      {health.realtime.activeProducts?.length > 0 && (
        <div className="admin-panel">
          <strong style={{ display: "block", marginBottom: "0.6rem" }}>Most Viewed Products Right Now</strong>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {health.realtime.activeProducts.map((p) => (
              <span key={p.productId} className="live-viewer-pill">
                <span className="live-dot" /> {p.productId}: {p.viewers} watching
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
