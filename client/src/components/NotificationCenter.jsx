import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  BellRing,
  CheckCheck,
  Trash2,
  X,
  Package,
  Truck,
  RotateCcw,
  Tag,
  Sparkles,
  TrendingDown,
  Award,
  Star,
  ShieldAlert,
  ShoppingBag,
  Info
} from "lucide-react";

function formatRelativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function getTypeMeta(type) {
  switch (type) {
    case "order":
      return { Icon: Package, cls: "order" };
    case "status":
      return { Icon: Truck, cls: "status" };
    case "return":
      return { Icon: RotateCcw, cls: "return" };
    case "promo":
      return { Icon: Tag, cls: "promo" };
    case "drop":
      return { Icon: Sparkles, cls: "drop" };
    case "alert":
      return { Icon: TrendingDown, cls: "alert" };
    case "rewards":
      return { Icon: Award, cls: "rewards" };
    case "review":
      return { Icon: Star, cls: "review" };
    case "security":
      return { Icon: ShieldAlert, cls: "security" };
    case "cart":
      return { Icon: ShoppingBag, cls: "cart" };
    default:
      return { Icon: Info, cls: "system" };
  }
}

export default function NotificationCenter({
  user,
  notifications = [],
  unreadCount = 0,
  pulseKey = 0,
  connected = false,
  onOpenGuest,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onClearAll,
  onSelectNotification,
  showToast
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [pushPerm, setPushPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window ? window.Notification.permission : "unsupported"
  );
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const handleBellClick = () => {
    if (!user) {
      onOpenGuest?.();
      return;
    }
    setOpen((v) => !v);
  };

  const requestDesktopAlerts = async () => {
    if (!("Notification" in window)) return;
    try {
      const res = await window.Notification.requestPermission();
      setPushPerm(res);
      if (res === "granted") {
        showToast?.("Desktop real-time alerts enabled!");
      } else if (res === "denied") {
        showToast?.("Browser notifications are blocked in site settings.");
      }
    } catch {
      // ignore
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === "unread") return !n.read;
    if (filter === "orders") return ["order", "status", "return", "rewards"].includes(n.type);
    if (filter === "admin") return n.recipientRole === "admin";
    return true;
  });

  const tabs = [
    { id: "all", label: "All" },
    { id: "unread", label: unreadCount > 0 ? `Unread (${unreadCount})` : "Unread" },
    { id: "orders", label: "Orders" }
  ];
  if (user?.role === "admin") tabs.push({ id: "admin", label: "Admin" });

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        className="icon-btn badge-btn notif-bell-btn"
        onClick={handleBellClick}
        aria-label="Notifications"
        title={user ? `Notifications (${unreadCount} unread)` : "Sign in for real-time notifications"}
        aria-expanded={open}
      >
        <motion.span
          key={pulseKey}
          initial={pulseKey > 0 ? { rotate: -18, scale: 1.15 } : false}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 14 }}
          style={{ display: "inline-flex" }}
        >
          {unreadCount > 0 ? <BellRing size={19} /> : <Bell size={19} />}
        </motion.span>
        {user && unreadCount > 0 && (
          <motion.span
            key={`nb-${unreadCount}`}
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            className="nav-badge notif-badge"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </motion.span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="notif-panel"
            role="dialog"
            aria-label="Notification Center"
          >
            <div className="notif-head">
              <div className="notif-head-title">
                <strong>Notifications</strong>
                <span className={`notif-live-dot ${connected ? "online" : ""}`} title={connected ? "Real-time connected" : "Reconnecting"}>
                  {connected ? "Live" : "Sync"}
                </span>
              </div>
              <div className="notif-head-actions">
                {unreadCount > 0 && (
                  <button type="button" className="notif-icon-act" onClick={onMarkAllRead} title="Mark all as read">
                    <CheckCheck size={14} /> Read all
                  </button>
                )}
                {notifications.length > 0 && (
                  <button type="button" className="notif-icon-act danger" onClick={onClearAll} title="Clear all notifications">
                    <Trash2 size={14} />
                  </button>
                )}
                <button type="button" className="notif-icon-act" onClick={() => setOpen(false)} aria-label="Close notifications">
                  <X size={15} />
                </button>
              </div>
            </div>

            {pushPerm === "default" && (
              <div className="notif-push-bar">
                <span>Get instant alerts even when this tab is in the background</span>
                <button type="button" className="btn btn-outline btn-xs" onClick={requestDesktopAlerts}>
                  Enable
                </button>
              </div>
            )}

            <div className="notif-tabs">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`notif-tab ${filter === t.id ? "active" : ""}`}
                  onClick={() => setFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="notif-list">
              {filtered.length === 0 ? (
                <div className="notif-empty">
                  <Bell size={26} />
                  <strong>You&rsquo;re all caught up</strong>
                  <span>Order updates, offers, stock alerts &amp; rewards appear here instantly.</span>
                </div>
              ) : (
                filtered.map((n) => {
                  const { Icon, cls } = getTypeMeta(n.type);
                  return (
                    <div
                      key={n.id}
                      className={`notif-item ${n.read ? "read" : "unread"}`}
                      onClick={() => {
                        if (!n.read) onMarkRead?.(n.id);
                        setOpen(false);
                        onSelectNotification?.(n);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (!n.read) onMarkRead?.(n.id);
                          setOpen(false);
                          onSelectNotification?.(n);
                        }
                      }}
                    >
                      <div className={`notif-type-icon ${cls}`}>
                        <Icon size={15} />
                      </div>
                      <div className="notif-body">
                        <div className="notif-title-row">
                          <strong>{n.title}</strong>
                          {!n.read && <span className="notif-unread-dot" aria-label="Unread" />}
                        </div>
                        <p>{n.message}</p>
                        <div className="notif-meta-row">
                          <span>{formatRelativeTime(n.createdAt)}</span>
                          {n.recipientRole === "admin" && <span className="notif-role-tag">Admin</span>}
                          {n.recipientRole === "all" && <span className="notif-role-tag global">Atelier</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="notif-dismiss-btn"
                        aria-label="Dismiss notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismiss?.(n.id);
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
