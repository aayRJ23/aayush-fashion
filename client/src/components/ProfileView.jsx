import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  User,
  MapPin,
  Ruler,
  Bell,
  ShieldCheck,
  Package,
  Heart,
  Trash2,
  Check,
  LogOut,
  Mail
} from "lucide-react";
import { apiRequest, formatINR } from "../api";
import Spinner from "./Spinner";
import { ProfileLooksCard, ProfileGiftCardsCard, ProfileSessionsCard } from "./ProfileExtras";

const FIT_OPTIONS = [
  { value: "slim", label: "Slim Fit" },
  { value: "regular", label: "Regular Fit" },
  { value: "relaxed", label: "Relaxed Fit" },
  { value: "oversized", label: "Oversized" }
];
const DEPARTMENTS = ["", "Men", "Women", "Kids", "Footwear", "Accessories"];

export default function ProfileView({
  user,
  wishlistCount = 0,
  onUserUpdated,
  onOpenOrders,
  onOpenAuth,
  onLogout,
  onBackHome,
  showToast
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({
    ordersCount: 0,
    deliveredCount: 0,
    totalSpend: 0,
    activeAlertsCount: 0,
    reviewsCount: 0
  });
  const [alerts, setAlerts] = useState([]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [fit, setFit] = useState("regular");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [favoriteCategory, setFavoriteCategory] = useState("");
  const [authProvider, setAuthProvider] = useState("email");
  const [memberSince, setMemberSince] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState({ text: "", err: false });
  const [savingPw, setSavingPw] = useState(false);

  const [addresses, setAddresses] = useState([]);
  const [rewardsPoints, setRewardsPoints] = useState(0);
  const [rewardsHistory, setRewardsHistory] = useState([]);
  const [newAddr, setNewAddr] = useState({ label: "Home", street: "", city: "", state: "", pincode: "", isDefault: false });
  const [savingAddr, setSavingAddr] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiRequest("/api/profile");
      const u = data.user;
      setName(u.name || "");
      setPhone(u.phone || "");
      setStreet(u.address?.street || "");
      setCity(u.address?.city || "");
      setStateName(u.address?.state || "");
      setPincode(u.address?.pincode || "");
      setFit(u.styleProfile?.fit || "regular");
      setHeightCm(u.styleProfile?.heightCm ?? "");
      setWeightKg(u.styleProfile?.weightKg ?? "");
      setFavoriteCategory(u.styleProfile?.favoriteCategory || "");
      setAuthProvider(u.authProvider || "email");
      setMemberSince(
        u.createdAt
          ? new Date(u.createdAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
          : "Member"
      );
      setAddresses(u.addresses || []);
      setRewardsPoints(u.rewardsPoints || 0);
      setRewardsHistory(u.rewardsHistory || []);
      setStats(data.stats || {});
      setAlerts(data.alerts || []);
      if (onUserUpdated) onUserUpdated(u);
    } catch (err) {
      if (showToast) showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest("/api/profile", {
        method: "PUT",
        body: {
          name,
          phone,
          address: { street, city, state: stateName, pincode },
          styleProfile: {
            fit,
            heightCm: heightCm === "" ? null : Number(heightCm),
            weightKg: weightKg === "" ? null : Number(weightKg),
            favoriteCategory
          }
        }
      });
      if (onUserUpdated) onUserUpdated(res.user);
      if (showToast) showToast("Profile & preferences saved!");
    } catch (err) {
      if (showToast) showToast(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ text: "", err: false });
    setSavingPw(true);
    try {
      const res = await apiRequest("/api/profile/password", {
        method: "POST",
        body: { currentPassword, newPassword }
      });
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg({ text: res.message || "Password updated.", err: false });
      if (showToast) showToast("Password updated!");
    } catch (err) {
      setPwMsg({ text: err.message, err: true });
    } finally {
      setSavingPw(false);
    }
  };

  const removeAlert = async (alertId) => {
    try {
      await apiRequest(`/api/alerts/${alertId}`, { method: "DELETE" });
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      setStats((prev) => ({
        ...prev,
        activeAlertsCount: Math.max(0, (prev.activeAlertsCount || 0) - 1)
      }));
      if (showToast) showToast("Alert removed");
    } catch (err) {
      if (showToast) showToast(err.message);
    }
  };

  const addAddress = async (e) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      const res = await apiRequest("/api/profile/addresses", {
        method: "POST",
        body: newAddr
      });
      setAddresses(res.user.addresses || []);
      setNewAddr({ label: "Office", street: "", city: "", state: "", pincode: "", isDefault: false });
      if (onUserUpdated) onUserUpdated(res.user);
      if (showToast) showToast("Address saved to your address book!");
    } catch (err) {
      if (showToast) showToast(err.message);
    } finally {
      setSavingAddr(false);
    }
  };

  const deleteAddress = async (addrId) => {
    try {
      const res = await apiRequest(`/api/profile/addresses/${addrId}`, { method: "DELETE" });
      setAddresses(res.user.addresses || []);
      if (onUserUpdated) onUserUpdated(res.user);
      if (showToast) showToast("Address removed");
    } catch (err) {
      if (showToast) showToast(err.message);
    }
  };

  if (!user) {
    return (
      <section className="page-shell">
        <div className="container">
          <div className="track-box" style={{ textAlign: "center", padding: "3.5rem 1.5rem" }}>
            <User size={36} color="var(--accent)" style={{ marginBottom: "0.7rem" }} />
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: "2rem" }}>Your Aayush Account</h1>
            <p style={{ color: "var(--text-muted)", margin: "0.4rem auto 1.4rem", maxWidth: 420 }}>
              Sign in to manage your saved address, size &amp; fit profile, price alerts, and order history.
            </p>
            <button className="btn btn-primary" onClick={onOpenAuth}>
              Sign In / Register
            </button>
          </div>
        </div>
      </section>
    );
  }

  const providerLabel =
    authProvider === "google" ? "Google Sign-In" : authProvider === "otp" ? "Email OTP" : "Email & Password";

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="page-shell"
    >
      <div className="container">
        <div className="page-head">
          <div>
            <p className="eyebrow">Aayush Account &bull; Member Since {memberSince}</p>
            <h1 className="section-title">{name || user.name}</h1>
            <div className="profile-meta-pills">
              <span className="profile-pill">
                <Mail size={12} /> {user.email}
              </span>
              <span className="profile-pill accent">{user.role.toUpperCase()}</span>
              <span className="profile-pill">{providerLabel}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button className="btn btn-outline btn-sm" onClick={onOpenOrders}>
              <Package size={14} /> My Orders
            </button>
            <button className="btn btn-outline btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Store
            </button>
          </div>
        </div>

        {/* Account Summary KPIs */}
        <div className="profile-kpi-grid">
          <div className="profile-kpi-card" onClick={onOpenOrders} role="button" tabIndex={0}>
            <Package size={18} color="var(--accent)" />
            <strong>{stats.ordersCount || 0}</strong>
            <span>Orders Placed</span>
          </div>
          <div className="profile-kpi-card">
            <Check size={18} color="var(--success)" />
            <strong>{formatINR(stats.totalSpend || 0)}</strong>
            <span>Total Spend</span>
          </div>
          <div className="profile-kpi-card">
            <Bell size={18} color="var(--info)" />
            <strong>{stats.activeAlertsCount || 0}</strong>
            <span>Active Alerts</span>
          </div>
          <div className="profile-kpi-card">
            <Heart size={18} color="var(--accent)" />
            <strong>{wishlistCount}</strong>
            <span>Saved Wishlist</span>
          </div>
        </div>

        {loading ? (
          <div className="af-loading-panel">
            <Spinner size={28} />
            <span>Loading your profile...</span>
          </div>
        ) : (
          <div className="profile-layout">
            {/* Main Editable Form */}
            <form className="profile-card" onSubmit={handleSave}>
              <div className="profile-card-head">
                <User size={18} color="var(--accent)" />
                <div>
                  <h2>Personal Details</h2>
                  <p>Used for order updates and express checkout.</p>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label>Full Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="form-field">
                  <label>Phone Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="form-field full">
                  <label>Verified Email Address</label>
                  <input value={user.email} disabled style={{ opacity: 0.72 }} />
                </div>
              </div>

              <div className="profile-divider" />

              <div className="profile-card-head">
                <MapPin size={18} color="var(--accent)" />
                <div>
                  <h2>Default Shipping Address</h2>
                  <p>Automatically pre-filled whenever you check out.</p>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-field full">
                  <label>Street Address / Flat / Landmark</label>
                  <input
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="House No., Street, Area"
                  />
                </div>
                <div className="form-field">
                  <label>City</label>
                  <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Mumbai" />
                </div>
                <div className="form-field">
                  <label>State</label>
                  <input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="Maharashtra" />
                </div>
                <div className="form-field">
                  <label>PIN Code</label>
                  <input
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="400001"
                  />
                </div>
              </div>

              <div className="profile-divider" />

              <div className="profile-card-head">
                <Ruler size={18} color="var(--accent)" />
                <div>
                  <h2>Style &amp; Fit Preferences</h2>
                  <p>Auto-fills our Size Recommender and personalizes your storefront.</p>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label>Preferred Fit</label>
                  <select value={fit} onChange={(e) => setFit(e.target.value)}>
                    {FIT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Favorite Department</label>
                  <select
                    value={favoriteCategory}
                    onChange={(e) => setFavoriteCategory(e.target.value)}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d || "all"} value={d}>
                        {d || "No preference"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Height (cm)</label>
                  <input
                    type="number"
                    min="110"
                    max="230"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="175"
                  />
                </div>
                <div className="form-field">
                  <label>Weight (kg)</label>
                  <input
                    type="number"
                    min="25"
                    max="180"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="70"
                  />
                </div>
              </div>

              <div style={{ marginTop: "1.4rem", display: "flex", justifyContent: "flex-end" }}>
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? <Spinner size={14} label="Saving..." /> : "Save Profile Changes"}
                </button>
              </div>
            </form>

            {/* Right Sidebar: Rewards, Address Book, Alerts & Security */}
            <div className="profile-side-col">
              <div className="profile-card rewards-wallet-card">
                <div className="profile-card-head" style={{ marginBottom: "0.6rem" }}>
                  <Check size={18} color="var(--accent)" />
                  <div>
                    <h2>Aayush Rewards Wallet</h2>
                    <p>Earn 5% points on every order &middot; 1 pt = &#8377;1</p>
                  </div>
                </div>
                <div className="rewards-balance">
                  <strong>{rewardsPoints}</strong>
                  <span>Points Available (worth {formatINR(rewardsPoints)})</span>
                </div>
                {rewardsHistory.length > 0 && (
                  <div className="profile-alerts-list" style={{ marginTop: "0.75rem" }}>
                    {rewardsHistory.slice(0, 4).map((rh, idx) => (
                      <div key={idx} className="profile-alert-row">
                        <div>
                          <strong>{rh.note || (rh.type === "earn" ? "Order reward" : "Checkout redemption")}</strong>
                          <span>{rh.orderCode ? `#${rh.orderCode}` : "Aayush Rewards"}</span>
                        </div>
                        <strong style={{ color: rh.type === "earn" ? "var(--success)" : "var(--warning)" }}>
                          {rh.type === "earn" ? "+" : "-"}{rh.points}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="profile-card">
                <div className="profile-card-head">
                  <MapPin size={18} color="var(--accent)" />
                  <div>
                    <h2>Saved Address Book</h2>
                    <p>Pick any address directly during checkout.</p>
                  </div>
                </div>
                {addresses.length > 0 && (
                  <div className="profile-alerts-list" style={{ marginBottom: "0.85rem" }}>
                    {addresses.map((a) => (
                      <div key={a.id} className="profile-alert-row">
                        <div>
                          <strong>
                            {a.label} {a.isDefault ? <span className="ai-mini-badge">Default</span> : null}
                          </strong>
                          <span>{a.street}, {a.city}{a.pincode ? ` - ${a.pincode}` : ""}</span>
                        </div>
                        <button
                          className="icon-btn"
                          style={{ color: "var(--danger)", width: 30, height: 30 }}
                          onClick={() => deleteAddress(a.id)}
                          title="Delete address"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={addAddress} style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                  <div className="ai-alert-row">
                    <select
                      value={newAddr.label}
                      onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                      style={{ padding: "0.45rem 0.6rem", borderRadius: 8, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text)" }}
                    >
                      <option value="Home">Home</option>
                      <option value="Office">Office</option>
                      <option value="Parents">Parents</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      placeholder="City"
                      required
                    />
                  </div>
                  <input
                    value={newAddr.street}
                    onChange={(e) => setNewAddr({ ...newAddr, street: e.target.value })}
                    placeholder="Street / Flat / Landmark"
                    required
                    style={{ padding: "0.48rem 0.65rem", borderRadius: 8, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text)", fontSize: "0.82rem" }}
                  />
                  <div className="ai-alert-row">
                    <input
                      value={newAddr.state}
                      onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                      placeholder="State"
                    />
                    <input
                      value={newAddr.pincode}
                      onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                      placeholder="PIN Code"
                    />
                  </div>
                  <button className="btn btn-outline btn-sm btn-block" type="submit" disabled={savingAddr}>
                    {savingAddr ? "Saving..." : "+ Add Saved Address"}
                  </button>
                </form>
              </div>
              <div className="profile-card">
                <div className="profile-card-head">
                  <Bell size={18} color="var(--accent)" />
                  <div>
                    <h2>Price &amp; Stock Alerts</h2>
                    <p>You&apos;ll be emailed automatically when triggered.</p>
                  </div>
                </div>
                {alerts.length === 0 ? (
                  <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
                    No alerts set yet. Open any product&apos;s Quick View to set a price-drop or restock alert.
                  </p>
                ) : (
                  <div className="profile-alerts-list">
                    {alerts.map((a) => (
                      <div key={a.id} className="profile-alert-row">
                        <div>
                          <strong>{a.productName}</strong>
                          <span>
                            {a.alertType === "price_drop"
                              ? `Price drop below ${formatINR(a.targetPrice)}`
                              : "Back in stock"}
                            {a.notified ? " · Sent" : " · Watching"}
                          </span>
                        </div>
                        <button
                          className="icon-btn"
                          style={{ color: "var(--danger)", width: 30, height: 30 }}
                          onClick={() => removeAlert(a.id)}
                          title="Remove alert"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form className="profile-card" onSubmit={handleChangePassword}>
                <div className="profile-card-head">
                  <ShieldCheck size={18} color="var(--accent)" />
                  <div>
                    <h2>Account Security</h2>
                    <p>
                      {authProvider === "email"
                        ? "Update your account password anytime."
                        : `Signed in via ${providerLabel}. Set an optional password below.`}
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {authProvider === "email" && (
                    <div className="form-field">
                      <label>Current Password</label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                      />
                    </div>
                  )}
                  <div className="form-field">
                    <label>New Password (min 8 chars)</label>
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  {pwMsg.text && (
                    <p style={{ fontSize: "0.8rem", color: pwMsg.err ? "var(--danger)" : "var(--success)" }}>
                      {pwMsg.text}
                    </p>
                  )}
                  <button className="btn btn-outline btn-sm btn-block" type="submit" disabled={savingPw}>
                    {savingPw ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>

              <ProfileLooksCard showToast={showToast} />
              <ProfileGiftCardsCard user={user} showToast={showToast} />
              <ProfileSessionsCard showToast={showToast} />

              <div className="profile-card" style={{ padding: "1.1rem 1.4rem" }}>
                <button
                  className="btn btn-outline btn-sm btn-block"
                  style={{ color: "var(--danger)", borderColor: "rgba(180,60,53,0.35)" }}
                  onClick={onLogout}
                >
                  <LogOut size={14} /> Sign Out of Account
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}
