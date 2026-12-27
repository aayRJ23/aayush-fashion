import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Users,
  MessageSquare,
  Mail,
  Tag,
  Plus,
  Pencil,
  Trash2,
  Download,
  Search,
  Eye,
  X,
  ArrowLeft,
  AlertTriangle,
  RefreshCw,
  IndianRupee,
  TrendingUp,
  ShieldCheck,
  Sparkles,
  Bell,
  History,
  ShoppingCart,
  Zap,
  Gift,
  Headphones,
  Activity
} from "lucide-react";
import { apiRequest, formatINR, getToken } from "../api";
import { getSocket } from "../socket";
import Spinner from "./Spinner";
import {
  AdminFlashSalesPanel,
  AdminGiftCardsPanel,
  AdminLiveSupportPanel,
  AdminSystemHealthPanel
} from "./AdminExtras";

const ORDER_STATUSES = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];
const CATEGORIES = ["Men", "Women", "Kids", "Footwear", "Accessories"];
const IMAGE_PRESETS = [
  "/images/men-blazer.jpg",
  "/images/men-blazer-2.jpg",
  "/images/men-shirt.jpg",
  "/images/men-leather-jacket.jpg",
  "/images/men-denim-shirt.jpg",
  "/images/women-floral-dress.jpg",
  "/images/women-summer-dress.jpg",
  "/images/women-editorial.jpg",
  "/images/women-dress-alt.jpg",
  "/images/kids-girl-1.jpg",
  "/images/kids-1.jpg",
  "/images/kids-5.jpg",
  "/images/foot-white-3.jpg",
  "/images/foot-boots.jpg",
  "/images/foot-heels.jpg",
  "/images/acc-handbag.jpg",
  "/images/acc-watch.jpg",
  "/images/acc-necklace-2.jpg"
];

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "products", label: "Products", icon: Package },
  { id: "customers", label: "Customers", icon: Users },
  { id: "reviews", label: "Reviews", icon: MessageSquare },
  { id: "newsletter", label: "Subscribers", icon: Mail },
  { id: "promos", label: "Promo Codes", icon: Tag },
  { id: "carts", label: "Abandoned Carts", icon: ShoppingCart },
  { id: "audit", label: "Audit Log", icon: History },
  { id: "flash", label: "Flash Drops", icon: Zap },
  { id: "giftcards", label: "Gift Cards", icon: Gift },
  { id: "support", label: "Live Support", icon: Headphones },
  { id: "health", label: "System Health", icon: Activity }
];

function downloadCSV(filename, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const emptyProductForm = {
  name: "",
  category: "Men",
  price: "",
  originalPrice: "",
  color: "Champagne Gold",
  colorHex: "#a67c46",
  image: "/images/men-blazer.jpg",
  stock: "20",
  badge: "New",
  isNew: true,
  isOffer: false,
  description: ""
};

export default function AdminDashboard({ user, onBackHome, onCatalogChanged, showToast }) {
  const [section, setSection] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [promos, setPromos] = useState([]);
  const [copilot, setCopilot] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [revSummary, setRevSummary] = useState(null);
  const [dateRange, setDateRange] = useState("all");
  const [auditLogs, setAuditLogs] = useState([]);
  const [abandonedCarts, setAbandonedCarts] = useState([]);
  const [onlineShoppers, setOnlineShoppers] = useState(1);

  // Filters
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");
  const [prodSearch, setProdSearch] = useState("");
  const [prodCatFilter, setProdCatFilter] = useState("All");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Modals
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState(null);
  const [prodForm, setProdForm] = useState(emptyProductForm);
  const [promoForm, setPromoForm] = useState({ code: "", discountPercent: 15, label: "Festive Privilege" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, o, p, u, r, n, pr, cp, al, rs, au, ac] = await Promise.all([
        apiRequest(`/api/admin/stats?days=${dateRange}`),
        apiRequest("/api/admin/orders"),
        apiRequest("/api/products"),
        apiRequest("/api/admin/users"),
        apiRequest("/api/admin/reviews"),
        apiRequest("/api/admin/newsletter"),
        apiRequest("/api/admin/promos"),
        apiRequest("/api/admin/ai-copilot").catch(() => null),
        apiRequest("/api/admin/alerts").catch(() => ({ alerts: [] })),
        apiRequest("/api/ai/reviews/summary").catch(() => null),
        apiRequest("/api/admin/audit-logs").catch(() => ({ logs: [] })),
        apiRequest("/api/admin/abandoned-carts").catch(() => ({ carts: [] }))
      ]);
      setStats(s);
      setOrders(o.orders || []);
      setProducts(p.products || []);
      setCustomers(u.users || []);
      setReviews(r.reviews || []);
      setSubscribers(n.subscribers || []);
      setPromos(pr.promos || []);
      setCopilot(cp);
      setAlerts(al?.alerts || []);
      setRevSummary(rs);
      setAuditLogs(au?.logs || []);
      setAbandonedCarts(ac?.carts || []);
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast, dateRange]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time Socket.IO admin stream: live orders, returns, alerts, reviews, audit log & presence
  useEffect(() => {
    const socket = getSocket();

    const onOrderCreated = (d) => {
      if (d?.order) {
        setOrders((prev) => (prev.some((o) => o.orderCode === d.orderCode) ? prev : [d.order, ...prev]));
      }
      showToast(`New order received: #${d.orderCode} (${formatINR(d.total)})`);
      loadAll();
    };
    const onOrderUpdated = (d) => {
      if (d?.order) {
        setOrders((prev) => prev.map((o) => (o.orderCode === d.orderCode ? d.order : o)));
      }
    };
    const onReturnReq = (d) => {
      showToast(d?.message || "New return/exchange request!");
      loadAll();
    };
    const onAlertsTriggered = (d) => {
      showToast(d?.message || "Customer alert triggered!");
      loadAll();
    };
    const onAudit = (d) => {
      if (d?.log) {
        setAuditLogs((prev) => (prev.some((l) => l.id === d.log.id) ? prev : [d.log, ...prev]));
      }
    };
    const onReview = (d) => {
      if (d?.review) {
        setReviews((prev) => (prev.some((r) => r.id === d.review.id) ? prev : [d.review, ...prev]));
      }
    };
    const onPresence = (d) => {
      if (typeof d?.online === "number") setOnlineShoppers(d.online);
    };

    socket.on("order:created", onOrderCreated);
    socket.on("order:updated", onOrderUpdated);
    socket.on("admin:return_requested", onReturnReq);
    socket.on("admin:alerts_triggered", onAlertsTriggered);
    socket.on("admin:audit_logged", onAudit);
    socket.on("admin:review_created", onReview);
    socket.on("presence:count", onPresence);

    return () => {
      socket.off("order:created", onOrderCreated);
      socket.off("order:updated", onOrderUpdated);
      socket.off("admin:return_requested", onReturnReq);
      socket.off("admin:alerts_triggered", onAlertsTriggered);
      socket.off("admin:audit_logged", onAudit);
      socket.off("admin:review_created", onReview);
      socket.off("presence:count", onPresence);
    };
  }, [loadAll, showToast]);

  const launchSuggestedCampaign = async () => {
    if (!copilot?.suggestedCampaign) return;
    try {
      await apiRequest("/api/admin/promos", {
        method: "POST",
        body: copilot.suggestedCampaign
      });
      showToast(`Campaign ${copilot.suggestedCampaign.code} launched live!`);
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  // Order actions (instant local state update + background stats refresh)
  const updateOrderStatus = async (orderId, status) => {
    const prevOrders = orders;
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    if (selectedOrder && selectedOrder.id === orderId) {
      setSelectedOrder((prev) => ({ ...prev, status }));
    }
    try {
      const res = await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        body: { status }
      });
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder(res.order);
        }
      }
      showToast(`Order marked as ${status}`);
      loadAll();
    } catch (err) {
      setOrders(prevOrders);
      showToast(err.message);
    }
  };

  const handleReturnDecision = async (orderId, decision) => {
    try {
      await apiRequest(`/api/admin/orders/${orderId}/return`, {
        method: "PATCH",
        body: { decision }
      });
      showToast(`Return/Exchange ${decision}`);
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const sendCartReminder = async (userId, email) => {
    try {
      const res = await apiRequest("/api/admin/abandoned-carts/remind", {
        method: "POST",
        body: { userId }
      });
      showToast(res.message || `Reminder sent to ${email}`);
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const deleteOrder = async (orderId, code) => {
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, { method: "DELETE" });
      showToast(`Order #${code} removed`);
      setSelectedOrder(null);
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  // Product actions
  const openAddProduct = () => {
    setEditingProdId(null);
    setProdForm(emptyProductForm);
    setProdModalOpen(true);
  };

  const openEditProduct = (p) => {
    setEditingProdId(p.id);
    setProdForm({
      name: p.name,
      category: p.category,
      price: String(p.price),
      originalPrice: p.originalPrice ? String(p.originalPrice) : "",
      color: p.color || "Classic",
      colorHex: p.colorHex || "#161412",
      image: p.image || "/images/men-blazer.jpg",
      stock: String(p.stock ?? 20),
      badge: p.badge || "",
      isNew: Boolean(p.isNew),
      isOffer: Boolean(p.isOffer),
      description: p.description || ""
    });
    setProdModalOpen(true);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    const body = {
      ...prodForm,
      price: Number(prodForm.price),
      originalPrice: prodForm.originalPrice ? Number(prodForm.originalPrice) : null,
      stock: Number(prodForm.stock)
    };
    try {
      if (editingProdId) {
        await apiRequest(`/api/admin/products/${editingProdId}`, { method: "PUT", body });
        showToast(`Updated "${prodForm.name}"`);
      } else {
        await apiRequest("/api/admin/products", { method: "POST", body });
        showToast(`Added "${prodForm.name}" to catalog`);
      }
      setProdModalOpen(false);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      showToast(err.message);
    }
  };

  const quickAdjustStock = async (p, delta) => {
    const next = Math.max(0, (p.stock || 0) + delta);
    try {
      await apiRequest(`/api/admin/products/${p.id}`, { method: "PUT", body: { stock: next } });
      showToast(`${p.name}: stock ${next}`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      showToast(err.message);
    }
  };

  const deleteProduct = async (id, name) => {
    try {
      await apiRequest(`/api/admin/products/${id}`, { method: "DELETE" });
      showToast(`Deleted "${name}"`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      showToast(err.message);
    }
  };

  // Users / Reviews / Newsletter / Promos actions
  const toggleUserRole = async (u) => {
    const next = u.role === "admin" ? "customer" : "admin";
    try {
      await apiRequest(`/api/admin/users/${u.id}/role`, { method: "PATCH", body: { role: next } });
      showToast(`${u.name} is now ${next}`);
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const deleteReview = async (id) => {
    try {
      await apiRequest(`/api/admin/reviews/${id}`, { method: "DELETE" });
      showToast("Review removed");
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      showToast(err.message);
    }
  };

  const deleteSubscriber = async (id) => {
    try {
      await apiRequest(`/api/admin/newsletter/${id}`, { method: "DELETE" });
      showToast("Subscriber removed");
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const createPromo = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/api/admin/promos", {
        method: "POST",
        body: { ...promoForm, discountPercent: Number(promoForm.discountPercent) }
      });
      showToast(`Promo ${promoForm.code.toUpperCase()} created!`);
      setPromoForm({ code: "", discountPercent: 15, label: "Festive Privilege" });
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const togglePromo = async (pr) => {
    try {
      await apiRequest(`/api/admin/promos/${pr.id}`, { method: "PATCH", body: { active: !pr.active } });
      showToast(`${pr.code} ${!pr.active ? "activated" : "paused"}`);
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  const deletePromo = async (id, code) => {
    try {
      await apiRequest(`/api/admin/promos/${id}`, { method: "DELETE" });
      showToast(`Promo ${code} deleted`);
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };

  // Filtered datasets
  const filteredOrders = orders.filter((o) => {
    const stOk = orderStatusFilter === "All" || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const qOk =
      !q ||
      o.orderCode.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q) ||
      o.shippingCity.toLowerCase().includes(q);
    return stOk && qOk;
  });

  const filteredProducts = products.filter((p) => {
    const cOk = prodCatFilter === "All" || p.category === prodCatFilter;
    const lOk = !lowStockOnly || (p.stock || 0) <= 26;
    const q = prodSearch.trim().toLowerCase();
    const qOk = !q || p.name.toLowerCase().includes(q) || p.color.toLowerCase().includes(q);
    return cOk && lOk && qOk;
  });

  const maxCatRev = Math.max(1, ...Object.values(stats?.catRevenue || { a: 1 }));
  const totalOrdersForBar = Math.max(1, stats?.ordersCount || 1);

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="admin-shell"
    >
      {/* Left Studio Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-brand-box">
          <div className="admin-shield">
            <ShieldCheck size={18} />
          </div>
          <div>
            <strong>Admin Studio</strong>
            <span>Store Operations</span>
          </div>
        </div>

        <nav className="admin-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const badge =
              item.id === "orders"
                ? orders.length
                : item.id === "products"
                ? products.length
                : item.id === "reviews"
                ? reviews.length
                : item.id === "newsletter"
                ? subscribers.length
                : item.id === "promos"
                ? promos.length
                : item.id === "carts"
                ? abandonedCarts.length
                : item.id === "audit"
                ? auditLogs.length
                : null;
            return (
              <button
                key={item.id}
                className={`admin-nav-btn ${active ? "active" : ""}`}
                onClick={() => setSection(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {badge !== null && <em className="admin-nav-badge">{badge}</em>}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-foot">
          <button className="btn btn-outline btn-sm btn-block" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Store
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="admin-main">
        <div className="admin-topbar">
          <div>
            <p className="eyebrow" style={{ marginBottom: "0.2rem" }}>
              Operations Console &bull; {user?.name || "Studio Admin"}
            </p>
            <h1 className="admin-page-title">
              {NAV_ITEMS.find((n) => n.id === section)?.label}
            </h1>
          </div>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button className="btn btn-outline btn-sm" onClick={loadAll} title="Refresh store data">
              <RefreshCw size={14} className={loading ? "spin" : ""} /> Sync
            </button>
            <button className="btn btn-primary btn-sm" onClick={openAddProduct}>
              <Plus size={14} /> Add Product
            </button>
          </div>
        </div>

        {/* ========== OVERVIEW ========== */}
        {section === "overview" && !stats && loading && (
          <div className="admin-panel af-loading-panel">
            <Spinner size={30} />
            <span>Loading studio analytics &amp; AI insights...</span>
          </div>
        )}
        {section === "overview" && stats && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div style={{ display: "flex", gap: "0.4rem", marginBottom: "1rem", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginRight: "0.3rem" }}>Date Range:</span>
              {[
                { id: "7", label: "7 Days" },
                { id: "30", label: "30 Days" },
                { id: "90", label: "90 Days" },
                { id: "all", label: "All Time" }
              ].map((rng) => (
                <button
                  key={rng.id}
                  type="button"
                  className={`filter-tab ${dateRange === rng.id ? "active" : ""}`}
                  onClick={() => setDateRange(rng.id)}
                >
                  {rng.label}
                </button>
              ))}
            </div>

            {orders.some((o) => o.returnRequest?.status === "Pending") && (
              <div className="admin-panel" style={{ marginBottom: "1rem", borderColor: "rgba(165, 106, 18, 0.35)" }}>
                <div className="admin-panel-head" style={{ marginBottom: "0.6rem" }}>
                  <h3>Pending Return / Exchange Requests</h3>
                  <span className="sentiment-chip Mixed">Action Needed</span>
                </div>
                <div className="mini-list">
                  {orders
                    .filter((o) => o.returnRequest?.status === "Pending")
                    .map((o) => (
                      <div key={o.id} className="mini-list-row" style={{ cursor: "default" }}>
                        <div>
                          <strong>#{o.orderCode} &middot; {o.returnRequest.type.toUpperCase()}</strong>
                          <div className="td-sub">{o.customerName} &mdash; {o.returnRequest.reason}</div>
                        </div>
                        <div style={{ display: "flex", gap: "0.45rem" }}>
                          <button className="btn btn-primary btn-sm" onClick={() => handleReturnDecision(o.id, "Approved")}>
                            Approve
                          </button>
                          <button className="btn-danger-outline" onClick={() => handleReturnDecision(o.id, "Rejected")}>
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {copilot && (
              <div className="admin-panel ai-copilot-panel" style={{ marginBottom: "1.2rem" }}>
                <div className="admin-panel-head" style={{ marginBottom: "0.7rem" }}>
                  <h3 style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <Sparkles size={16} color="var(--accent)" /> AI Business Copilot
                  </h3>
                  <span className="ai-pill">
                    {copilot.aiMode === "gemini" ? "Gemini Live" : "Smart Analyst"}
                  </span>
                </div>
                <p className="copilot-summary">{copilot.executiveSummary}</p>
                <div className="copilot-insights-grid">
                  {(copilot.insights || []).map((ins, i) => (
                    <div key={i} className={`copilot-insight-card ${ins.tone}`}>
                      <strong>{ins.title}</strong>
                      <p>{ins.detail}</p>
                    </div>
                  ))}
                </div>
                <div className="copilot-cta-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                    <Bell size={14} color="var(--accent)" />
                    <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      {onlineShoppers} live online now
                      {" · "}
                      {alerts.filter((a) => !a.notified).length} active price/stock alert(s)
                      {" · "}
                      {alerts.filter((a) => a.notified).length} triggered
                    </span>
                  </div>
                  {copilot.suggestedCampaign && (
                    <button className="btn btn-primary btn-sm" onClick={launchSuggestedCampaign}>
                      <Sparkles size={13} /> Launch {copilot.suggestedCampaign.code} ({copilot.suggestedCampaign.discountPercent}% Off)
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="admin-kpi-grid">
              <div className="kpi-card highlight">
                <div className="kpi-top">
                  <span className="kpi-label">Gross Revenue</span>
                  <IndianRupee size={16} color="var(--accent)" />
                </div>
                <p className="kpi-value">{formatINR(stats.revenue)}</p>
                <p className="kpi-foot">Across confirmed store orders</p>
              </div>
              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Avg. Order Value</span>
                  <TrendingUp size={16} color="var(--success)" />
                </div>
                <p className="kpi-value">{formatINR(stats.avgOrderValue)}</p>
                <p className="kpi-foot">{stats.ordersCount} total orders</p>
              </div>
              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Active Catalog</span>
                  <Package size={16} color="var(--info)" />
                </div>
                <p className="kpi-value">{stats.productsCount}</p>
                <p className="kpi-foot">Across 5 departments</p>
              </div>
              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Community</span>
                  <Users size={16} color="var(--accent)" />
                </div>
                <p className="kpi-value">{stats.usersCount + stats.newsletterCount}</p>
                <p className="kpi-foot">
                  {stats.usersCount} users &middot; {stats.newsletterCount} subscribers
                </p>
              </div>
            </div>

            <div className="admin-analytics-grid">
              {/* Department Revenue Bars */}
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <h3>Revenue by Department</h3>
                  <span>Live Store</span>
                </div>
                <div className="bar-chart">
                  {CATEGORIES.map((cat) => {
                    const val = stats.catRevenue?.[cat] || 0;
                    const pct = Math.max(val > 0 ? 12 : 3, Math.round((val / maxCatRev) * 100));
                    return (
                      <div key={cat} className="bar-row">
                        <span className="bar-label">{cat}</span>
                        <div className="bar-track">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                            className="bar-fill"
                          />
                        </div>
                        <strong className="bar-val">{formatINR(val)}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Order Status Funnel */}
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <h3>Order Fulfillment Funnel</h3>
                  <span>{stats.ordersCount} total</span>
                </div>
                <div className="bar-chart">
                  {ORDER_STATUSES.map((st) => {
                    const cnt = stats.byStatus?.[st] || 0;
                    const pct = Math.round((cnt / totalOrdersForBar) * 100);
                    return (
                      <div key={st} className="bar-row">
                        <span className={`status-chip ${st}`} style={{ justifyContent: "center" }}>
                          {st}
                        </span>
                        <div className="bar-track">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(cnt > 0 ? 12 : 0, pct)}%` }}
                            transition={{ duration: 0.65 }}
                            className={`bar-fill status-${st.toLowerCase()}`}
                          />
                        </div>
                        <strong className="bar-val">{cnt}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="admin-analytics-grid" style={{ marginTop: "1.2rem" }}>
              {/* Recent Orders */}
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <h3>Recent Orders</h3>
                  <button className="btn-text" onClick={() => setSection("orders")}>
                    View all &rarr;
                  </button>
                </div>
                <div className="mini-list">
                  {(stats.recentOrders || []).map((o) => (
                    <div key={o.id} className="mini-list-row" onClick={() => setSelectedOrder(o)}>
                      <div>
                        <strong>#{o.orderCode}</strong>
                        <span>
                          {o.customerName} &middot; {o.shippingCity}
                        </span>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <strong>{formatINR(o.total)}</strong>
                        <div>
                          <span className={`status-chip ${o.status}`}>{o.status}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Low Stock Watchlist */}
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <h3>
                    <AlertTriangle size={15} color="var(--warning)" style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Low Stock Watchlist
                  </h3>
                  <button
                    className="btn-text"
                    onClick={() => {
                      setLowStockOnly(true);
                      setSection("products");
                    }}
                  >
                    Restock &rarr;
                  </button>
                </div>
                <div className="mini-list">
                  {(stats.lowStock || []).map((p) => (
                    <div key={p.id} className="mini-list-row">
                      <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                        <img src={p.image} alt={p.name} className="mini-thumb" />
                        <div>
                          <strong>{p.name}</strong>
                          <span>{p.category}</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span className="stock-warn">{p.stock} left</span>
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ padding: "0.3rem 0.65rem" }}
                          onClick={() => quickAdjustStock(p, 10)}
                        >
                          +10
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ========== ORDERS ========== */}
        {section === "orders" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="admin-toolbar">
              <div className="inline-search">
                <Search size={15} />
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search ID, name, city..."
                />
              </div>
              <div className="filter-tabs">
                {["All", ...ORDER_STATUSES].map((st) => (
                  <button
                    key={st}
                    className={`filter-tab ${orderStatusFilter === st ? "active" : ""}`}
                    onClick={() => setOrderStatusFilter(st)}
                    style={{ padding: "0.42rem 0.85rem", fontSize: "0.7rem" }}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button
                className="btn btn-outline btn-sm"
                onClick={() =>
                  downloadCSV("aayush-orders.csv", [
                    ["Order ID", "Customer", "Email", "City", "Payment", "Promo", "Total", "Status"],
                    ...filteredOrders.map((o) => [
                      o.orderCode,
                      o.customerName,
                      o.customerEmail,
                      o.shippingCity,
                      o.paymentMethod,
                      o.promoCode || "",
                      o.total,
                      o.status
                    ])
                  ])
                }
              >
                <Download size={14} /> Export CSV
              </button>
            </div>

            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Promo</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>#{o.orderCode}</strong>
                        <div className="td-sub">
                          {String(o.paymentMethod || "").toUpperCase()}
                          {o.paymentStatus &&
                          o.paymentStatus.toUpperCase() !== String(o.paymentMethod || "").toUpperCase()
                            ? ` · ${o.paymentStatus}`
                            : ""}
                        </div>
                      </td>
                      <td>
                        {o.customerName}
                        <div className="td-sub">{o.shippingCity}</div>
                      </td>
                      <td>{o.items.reduce((s, i) => s + i.quantity, 0)} pcs</td>
                      <td>{o.promoCode ? <span className="badge-pill sale">{o.promoCode}</span> : "—"}</td>
                      <td><strong>{formatINR(o.total)}</strong></td>
                      <td>
                        <select
                          className="status-select"
                          value={o.status}
                          onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-btn" title="View details" onClick={() => setSelectedOrder(o)}>
                            <Eye size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Delete demo order"
                            style={{ color: "var(--danger)" }}
                            onClick={() => deleteOrder(o.id, o.orderCode)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* ========== PRODUCTS ========== */}
        {section === "products" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="admin-toolbar">
              <div className="inline-search">
                <Search size={15} />
                <input
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search product or finish..."
                />
              </div>
              <select
                className="sort-select"
                value={prodCatFilter}
                onChange={(e) => setProdCatFilter(e.target.value)}
              >
                {["All", ...CATEGORIES].map((c) => (
                  <option key={c} value={c}>{c === "All" ? "All Departments" : c}</option>
                ))}
              </select>
              <button
                className={`filter-tab ${lowStockOnly ? "active" : ""}`}
                onClick={() => setLowStockOnly((v) => !v)}
                style={{ padding: "0.45rem 0.9rem", fontSize: "0.72rem" }}
              >
                Low Stock Only
              </button>
            </div>

            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Dept</th>
                    <th>Price</th>
                    <th>Stock Control</th>
                    <th>Tags</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="admin-prod-cell">
                          <img src={p.image} alt={p.name} />
                          <div>
                            <strong>{p.name}</strong>
                            <div className="td-sub">{p.color}</div>
                          </div>
                        </div>
                      </td>
                      <td>{p.category}</td>
                      <td>
                        <strong>{formatINR(p.price)}</strong>
                        {p.originalPrice && <div className="td-sub" style={{ textDecoration: "line-through" }}>{formatINR(p.originalPrice)}</div>}
                      </td>
                      <td>
                        <div className="qty-stepper">
                          <button onClick={() => quickAdjustStock(p, -5)} title="-5">−</button>
                          <span>{p.stock}</span>
                          <button onClick={() => quickAdjustStock(p, 5)} title="+5">+</button>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                          {p.isNew && <span className="badge-pill new">New</span>}
                          {p.isOffer && <span className="badge-pill sale">Offer</span>}
                        </div>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-btn" title="Edit product" onClick={() => openEditProduct(p)}>
                            <Pencil size={15} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Delete product"
                            style={{ color: "var(--danger)" }}
                            onClick={() => deleteProduct(p.id, p.name)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* ========== CUSTOMERS ========== */}
        {section === "customers" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Email</th>
                    <th>Orders</th>
                    <th>Total Spend</th>
                    <th>Joined</th>
                    <th>Role</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong></td>
                      <td>{u.email}</td>
                      <td>{u.orders}</td>
                      <td><strong>{formatINR(u.spent)}</strong></td>
                      <td className="td-sub">{u.createdAt}</td>
                      <td>
                        <button
                          className={`status-chip ${u.role === "admin" ? "Shipped" : "Placed"}`}
                          onClick={() => toggleUserRole(u)}
                          title="Toggle customer/admin role"
                        >
                          {u.role.toUpperCase()}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* ========== REVIEWS ========== */}
        {section === "reviews" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {revSummary && revSummary.totalReviews > 0 && (
              <div className="admin-panel" style={{ marginBottom: "1rem" }}>
                <div className="admin-panel-head" style={{ marginBottom: "0.45rem" }}>
                  <h3 style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <Sparkles size={15} color="var(--accent)" /> AI Sentiment Overview
                  </h3>
                  <span className={`sentiment-chip ${revSummary.sentiment}`}>
                    {revSummary.sentiment} &middot; {revSummary.positivePercent}% Positive
                  </span>
                </div>
                <p style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>{revSummary.summary}</p>
              </div>
            )}
            <div className="reviews-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {reviews.map((r) => (
                <div key={r.id} className="review-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="review-stars">{"★".repeat(r.rating)}</span>
                    <button className="btn-danger-outline" onClick={() => deleteReview(r.id)}>
                      Delete
                    </button>
                  </div>
                  <p className="review-quote" style={{ fontSize: "1.08rem" }}>&ldquo;{r.quote}&rdquo;</p>
                  <div className="review-author">
                    <strong>{r.name} &mdash; {r.city}</strong>
                    <span>{r.product_name}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ========== ABANDONED CARTS ========== */}
        {section === "carts" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {abandonedCarts.length === 0 ? (
              <div className="admin-panel" style={{ textAlign: "center", padding: "2.5rem" }}>
                <p style={{ color: "var(--text-muted)" }}>No abandoned carts right now.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Items</th>
                      <th>Cart Value</th>
                      <th>Last Updated</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {abandonedCarts.map((c) => (
                      <tr key={c.userId}>
                        <td>
                          <strong>{c.name}</strong>
                          <div className="td-sub">{c.email}</div>
                        </td>
                        <td>{c.itemCount} piece(s)</td>
                        <td><strong>{formatINR(c.totalValue)}</strong></td>
                        <td className="td-sub">{c.updatedAt}</td>
                        <td>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => sendCartReminder(c.userId, c.email)}
                          >
                            {c.reminderSentAt ? "Resend Reminder" : "Send Reminder Email"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}

        {/* ========== AUDIT LOG ========== */}
        {section === "audit" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="admin-toolbar" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-outline btn-sm"
                onClick={() =>
                  downloadCSV("aayush-audit-log.csv", [
                    ["Timestamp", "Admin", "Action", "Target", "Details"],
                    ...auditLogs.map((l) => [l.createdAt, l.adminEmail, l.action, l.target, l.details])
                  ])
                }
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Admin</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>
                        No admin actions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="td-sub">{l.createdAt}</td>
                        <td>{l.adminEmail}</td>
                        <td><span className="ai-mini-badge">{l.action}</span></td>
                        <td><strong>{l.target}</strong></td>
                        <td className="td-sub">{l.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* ========== SUBSCRIBERS ========== */}
        {section === "newsletter" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="admin-toolbar" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-outline btn-sm"
                onClick={() =>
                  downloadCSV("aayush-subscribers.csv", [
                    ["Email", "Joined At"],
                    ...subscribers.map((s) => [s.email, s.createdAt])
                  ])
                }
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Email Address</th>
                    <th>Subscribed At</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {subscribers.length === 0 ? (
                    <tr><td colSpan={3} style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>No subscribers yet. Test subscribing on the homepage newsletter!</td></tr>
                  ) : (
                    subscribers.map((s) => (
                      <tr key={s.id}>
                        <td><strong>{s.email}</strong></td>
                        <td className="td-sub">{s.createdAt}</td>
                        <td>
                          <button className="btn-danger-outline" onClick={() => deleteSubscriber(s.id)}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* ========== PROMO CODES ========== */}
        {section === "promos" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <form onSubmit={createPromo} className="admin-panel" style={{ marginBottom: "1.4rem" }}>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", marginBottom: "0.9rem" }}>
                Create Promo Code
              </h3>
              <div className="promo-create-grid">
                <div className="form-field">
                  <label>Code</label>
                  <input required value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })} placeholder="FESTIVE25" />
                </div>
                <div className="form-field">
                  <label>Discount %</label>
                  <input required type="number" min="1" max="80" value={promoForm.discountPercent} onChange={(e) => setPromoForm({ ...promoForm, discountPercent: e.target.value })} />
                </div>
                <div className="form-field">
                  <label>Campaign Label</label>
                  <input value={promoForm.label} onChange={(e) => setPromoForm({ ...promoForm, label: e.target.value })} placeholder="Festive Privilege" />
                </div>
                <button className="btn btn-primary" type="submit">Create</button>
              </div>
            </form>

            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Discount</th>
                    <th>Label</th>
                    <th>Uses</th>
                    <th>Total Discounted</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {promos.map((pr) => (
                    <tr key={pr.id}>
                      <td><strong style={{ letterSpacing: "0.1em" }}>{pr.code}</strong></td>
                      <td>{pr.discountPercent}% off</td>
                      <td>{pr.label}</td>
                      <td>{pr.uses}</td>
                      <td>{formatINR(pr.totalDiscount)}</td>
                      <td>
                        <button
                          className={`status-chip ${pr.active ? "Delivered" : "Cancelled"}`}
                          onClick={() => togglePromo(pr)}
                        >
                          {pr.active ? "ACTIVE" : "PAUSED"}
                        </button>
                      </td>
                      <td>
                        <button className="btn-danger-outline" onClick={() => deletePromo(pr.id, pr.code)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </div>

      {/* Order Detail Modal */}
      <AnimatePresence>
        {selectedOrder && (
          <>
            <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedOrder(null)} />
            <div className="modal-center-wrap">
              <motion.div className="modal modal-md modal-pad" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}>
                <button className="icon-btn modal-close" onClick={() => setSelectedOrder(null)}><X size={18} /></button>
                <p className="eyebrow">Order Details</p>
                <h2 className="modal-title">#{selectedOrder.orderCode}</h2>
                <div className="order-meta-box">
                  <div><strong>Customer:</strong> {selectedOrder.customerName} ({selectedOrder.customerEmail})</div>
                  <div><strong>Phone:</strong> {selectedOrder.customerPhone}</div>
                  <div><strong>Address:</strong> {selectedOrder.shippingAddress}, {selectedOrder.shippingCity}</div>
                  <div>
                    <strong>Payment:</strong> {selectedOrder.paymentMethod.toUpperCase()}
                    {selectedOrder.paymentChannel ? ` (${selectedOrder.paymentChannel.toUpperCase()})` : ""}
                    {selectedOrder.paymentStatus ? ` · ${selectedOrder.paymentStatus}` : ""}
                  </div>
                  {selectedOrder.razorpayOrderId && (
                    <div><strong>Razorpay Order:</strong> <code>{selectedOrder.razorpayOrderId}</code></div>
                  )}
                  {selectedOrder.razorpayPaymentId && (
                    <div><strong>Payment ID:</strong> <code>{selectedOrder.razorpayPaymentId}</code></div>
                  )}
                </div>
                <div className="order-items-mini" style={{ margin: "1rem 0" }}>
                  {selectedOrder.items.map((it, i) => (
                    <div key={i} className="order-item-pill">
                      <img src={it.image} alt={it.name} />
                      <div>
                        <strong>{it.name}</strong>
                        <div className="td-sub">{it.size} × {it.quantity} · {formatINR(it.unitPrice)}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="checkout-summary">
                  <div className="total-row"><span>Subtotal</span><span>{formatINR(selectedOrder.subtotal)}</span></div>
                  {selectedOrder.discount > 0 && <div className="total-row discount-row"><span>Promo ({selectedOrder.promoCode})</span><span>-{formatINR(selectedOrder.discount)}</span></div>}
                  <div className="total-row"><span>Shipping</span><span>{selectedOrder.shippingFee === 0 ? "Free" : formatINR(selectedOrder.shippingFee)}</span></div>
                  <div className="total-row grand-total"><span>Total</span><span>{formatINR(selectedOrder.total)}</span></div>
                </div>
                <div style={{ display: "flex", gap: "0.7rem", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
                  <select className="status-select" value={selectedOrder.status} onChange={(e) => updateOrderStatus(selectedOrder.id, e.target.value)}>
                    {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <button className="btn-danger-outline" onClick={() => deleteOrder(selectedOrder.id, selectedOrder.orderCode)}>
                    Delete Order
                  </button>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Add / Edit Product Modal */}
      {section === "flash" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <AdminFlashSalesPanel showToast={showToast} />
        </motion.div>
      )}
      {section === "giftcards" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <AdminGiftCardsPanel showToast={showToast} />
        </motion.div>
      )}
      {section === "support" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <AdminLiveSupportPanel adminUser={user} showToast={showToast} />
        </motion.div>
      )}
      {section === "health" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <AdminSystemHealthPanel />
        </motion.div>
      )}

      <AnimatePresence>
        {prodModalOpen && (
          <>
            <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setProdModalOpen(false)} />
            <div className="modal-center-wrap">
              <motion.div className="modal modal-md modal-pad" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}>
                <button className="icon-btn modal-close" onClick={() => setProdModalOpen(false)}><X size={18} /></button>
                <p className="eyebrow">Inventory Manager</p>
                <h2 className="modal-title">{editingProdId ? "Edit Product" : "Add New Product"}</h2>
                <form onSubmit={saveProduct}>
                  <div className="form-grid">
                    <div className="form-field">
                      <label>Name</label>
                      <input required value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Category</label>
                      <select value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div className="form-field">
                      <label>Price (₹)</label>
                      <input required type="number" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Original Price (optional)</label>
                      <input type="number" value={prodForm.originalPrice} onChange={(e) => setProdForm({ ...prodForm, originalPrice: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Stock</label>
                      <input type="number" value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Color / Finish</label>
                      <input value={prodForm.color} onChange={(e) => setProdForm({ ...prodForm, color: e.target.value })} />
                    </div>
                    <div className="form-field full">
                      <label>Photo Preset</label>
                      <select value={prodForm.image} onChange={(e) => setProdForm({ ...prodForm, image: e.target.value })}>
                        {IMAGE_PRESETS.map((img) => <option key={img} value={img}>{img.replace("/images/", "")}</option>)}
                      </select>
                    </div>
                    <div className="form-field full">
                      <label>Description</label>
                      <textarea rows="2" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "1.2rem", margin: "0.9rem 0 1.2rem", fontSize: "0.84rem" }}>
                    <label style={{ display: "inline-flex", gap: "0.45rem", alignItems: "center" }}>
                      <input type="checkbox" checked={prodForm.isNew} onChange={(e) => setProdForm({ ...prodForm, isNew: e.target.checked })} /> Mark as New Arrival
                    </label>
                    <label style={{ display: "inline-flex", gap: "0.45rem", alignItems: "center" }}>
                      <input type="checkbox" checked={prodForm.isOffer} onChange={(e) => setProdForm({ ...prodForm, isOffer: e.target.checked })} /> Mark as Offer
                    </label>
                  </div>
                  <button className="btn btn-primary btn-block" type="submit">
                    {editingProdId ? "Save Changes" : "Publish Product"}
                  </button>
                </form>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
