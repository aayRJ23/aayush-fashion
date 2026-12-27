import React, { useState, useEffect, useCallback } from "react";
import { Sparkles, Copy, Trash2, Gift, Shield, LogOut } from "lucide-react";
import { apiRequest, formatINR } from "../api";

export function ProfileLooksCard({ showToast }) {
  const [looks, setLooks] = useState([]);

  const load = useCallback(() => {
    apiRequest("/api/looks/mine")
      .then((d) => setLooks(d.looks || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copyShare = async (shareCode) => {
    const url = `${window.location.origin}/look/${shareCode}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast?.("Shareable look link copied!");
    } catch {
      showToast?.(url);
    }
  };

  const remove = async (id) => {
    await apiRequest(`/api/looks/${id}`, { method: "DELETE" }).catch(() => {});
    setLooks((prev) => prev.filter((l) => l.id !== id));
    showToast?.("Look removed from closet");
  };

  return (
    <div className="profile-card">
      <div className="profile-card-head">
        <Sparkles size={18} color="var(--accent)" />
        <div>
          <h2>My Saved Looks</h2>
          <p>Shareable 3-piece outfits saved from AI Styling.</p>
        </div>
      </div>
      {looks.length === 0 ? (
        <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
          No looks saved yet. Open any product &rarr; &ldquo;Style This With AI&rdquo; &rarr; &ldquo;Save Look&rdquo;!
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
          {looks.map((l) => (
            <div key={l.id} className="saved-look-row">
              <div>
                <strong>{l.title}</strong>
                <span>{l.shareCode} &middot; {l.items?.length || 0} pieces &middot; {l.views} views</span>
              </div>
              <div style={{ display: "flex", gap: "0.35rem" }}>
                <button className="btn btn-outline btn-xs" onClick={() => copyShare(l.shareCode)}>
                  <Copy size={12} /> Share
                </button>
                <button className="icon-btn" style={{ color: "var(--danger)", width: 28, height: 28 }} onClick={() => remove(l.id)}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileGiftCardsCard({ user, showToast }) {
  const [cards, setCards] = useState([]);
  const [amount, setAmount] = useState(1000);
  const [buying, setBuying] = useState(false);

  const load = useCallback(() => {
    apiRequest("/api/gift-cards/mine")
      .then((d) => setCards(d.giftCards || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const buy = async () => {
    setBuying(true);
    try {
      const res = await apiRequest("/api/gift-cards/buy", {
        method: "POST",
        body: { amount: Number(amount), recipientEmail: user?.email }
      });
      showToast?.(`Gift Card ${res.giftCard.code} ready!`);
      load();
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setBuying(false);
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast?.(`Copied ${code}`);
    } catch {}
  };

  return (
    <div className="profile-card">
      <div className="profile-card-head">
        <Gift size={18} color="var(--accent)" />
        <div>
          <h2>Digital Gift Cards</h2>
          <p>Instant luxury e-gift codes redeemable at checkout.</p>
        </div>
      </div>
      <div style={{ display: "flex", gap: "0.45rem", marginBottom: "0.8rem" }}>
        <select
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          style={{ flex: 1, padding: "0.48rem 0.6rem", borderRadius: 8, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text)" }}
        >
          <option value={500}>₹500</option>
          <option value={1000}>₹1,000</option>
          <option value={2500}>₹2,500</option>
          <option value={5000}>₹5,000</option>
        </select>
        <button className="btn btn-primary btn-sm" onClick={buy} disabled={buying}>
          {buying ? "Issuing..." : "Create Card"}
        </button>
      </div>
      {cards.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
          {cards.map((g) => (
            <div key={g.id} className="saved-look-row">
              <div>
                <strong>{g.code}</strong>
                <span>Balance: {formatINR(g.balance)} / {formatINR(g.initialValue)}</span>
              </div>
              <button className="btn btn-outline btn-xs" onClick={() => copyCode(g.code)}>
                <Copy size={12} /> Copy
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileSessionsCard({ showToast }) {
  const [sessions, setSessions] = useState([]);

  const load = useCallback(() => {
    apiRequest("/api/profile/sessions")
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revokeOne = async (id) => {
    await apiRequest(`/api/profile/sessions/${id}`, { method: "DELETE" }).catch(() => {});
    setSessions((prev) => prev.filter((s) => s.id !== id));
    showToast?.("Device session signed out.");
  };

  const revokeAll = async () => {
    try {
      const res = await apiRequest("/api/profile/sessions/revoke-all", { method: "POST" });
      showToast?.(res.message || "Other devices signed out.");
      load();
    } catch (err) {
      showToast?.(err.message);
    }
  };

  return (
    <div className="profile-card">
      <div className="profile-card-head">
        <Shield size={18} color="var(--accent)" />
        <div>
          <h2>Active Sessions</h2>
          <p>Devices currently signed in to your account.</p>
        </div>
      </div>
      {sessions.length === 0 ? (
        <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Active session tracking starts on your next sign-in.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginBottom: "0.75rem" }}>
          {sessions.map((s) => (
            <div key={s.id} className="saved-look-row">
              <div>
                <strong>
                  {s.deviceLabel} {s.isCurrent && <span className="ai-mini-badge">This Device</span>}
                </strong>
                <span>IP: {s.ip} &middot; Active {s.lastActiveAt}</span>
              </div>
              {!s.isCurrent && (
                <button className="btn btn-outline btn-xs" onClick={() => revokeOne(s.id)}>Revoke</button>
              )}
            </div>
          ))}
        </div>
      )}
      {sessions.filter((s) => !s.isCurrent).length > 0 && (
        <button className="btn btn-outline btn-sm btn-block" onClick={revokeAll}>
          <LogOut size={13} /> Sign Out All Other Devices
        </button>
      )}
    </div>
  );
}
