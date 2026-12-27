import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Heart,
  ShoppingBag,
  User,
  Package,
  ShieldCheck,
  LogOut
} from "lucide-react";
import NotificationCenter from "./NotificationCenter";

export default function Navbar({
  view,
  onNavigate,
  onJumpCategory,
  search,
  onSearchChange,
  theme,
  onToggleTheme,
  wishlistCount,
  cartCount,
  onOpenWishlist,
  onOpenCart,
  user,
  onOpenAuth,
  onLogout,
  notifications = [],
  unreadNotifCount = 0,
  notifPulseKey = 0,
  socketConnected = false,
  onOpenGuestNotifications,
  onMarkNotifRead,
  onMarkAllNotifRead,
  onDismissNotif,
  onClearNotifs,
  onSelectNotification,
  showToast
}) {
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const jumpSection = (sectionId) => {
    setMobileOpen(false);
    if (view !== "home") {
      onNavigate("home");
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
      }, 120);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <div className="announcement-bar" role="region" aria-label="Promotions">
        <div className="announcement-track">
          <span>Complete Any 3+ Category Look &amp; Save 10% Automatically</span>
          <span className="dot">&bull;</span>
          <span>Free Express Shipping Over &#8377;2,999</span>
          <span className="dot">&bull;</span>
          <span>
            Use <strong>AAYUSH20</strong> for 20% Off Your Bag
          </span>
          <span className="dot">&bull;</span>
          <span>14-Day Easy Returns &amp; Exchanges</span>
          <span className="dot">&bull;</span>
          <span>Complete Any 3+ Category Look &amp; Save 10% Automatically</span>
          <span className="dot">&bull;</span>
          <span>Free Express Shipping Over &#8377;2,999</span>
          <span className="dot">&bull;</span>
          <span>
            Use <strong>AAYUSH20</strong> for 20% Off Your Bag
          </span>
          <span className="dot">&bull;</span>
          <span>14-Day Easy Returns &amp; Exchanges</span>
        </div>
      </div>

      <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
        <div className="container nav-inner">
          <button
            className="icon-btn mobile-menu-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          <button
            className="brand-logo"
            onClick={() => {
              onNavigate("home");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            aria-label="Aayush Fashion home"
          >
            <span className="brand-mark">Aayush</span>
            <span className="brand-sub">FASHION</span>
          </button>

          <nav className="main-nav" aria-label="Primary">
            <button className={`nav-link ${view === "home" ? "active" : ""}`} onClick={() => jumpSection("categories")}>
              Categories
            </button>
            <button className="nav-link" onClick={() => jumpSection("catalog")}>
              Shop All
            </button>
            <button className="nav-link" onClick={() => jumpSection("offers")}>
              Offers
            </button>
            <button
              className={`nav-link ${view === "orders" ? "active" : ""}`}
              onClick={() => onNavigate("orders")}
            >
              Orders
            </button>
            {user?.role === "admin" && (
              <button
                className={`nav-link admin-pill ${view === "admin" ? "active" : ""}`}
                onClick={() => onNavigate("admin")}
              >
                Admin Studio
              </button>
            )}
          </nav>

          <div className="nav-actions">
            <button
              className="icon-btn"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              title="Search"
            >
              <Search size={19} />
            </button>

            <button
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              title="Toggle theme"
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <button
              className="icon-btn badge-btn"
              onClick={onOpenWishlist}
              aria-label="Wishlist"
              title="Wishlist"
            >
              <Heart size={19} />
              <motion.span
                key={wishlistCount}
                initial={{ scale: 0.6 }}
                animate={{ scale: 1 }}
                className="nav-badge"
              >
                {wishlistCount}
              </motion.span>
            </button>

            <NotificationCenter
              user={user}
              notifications={notifications}
              unreadCount={unreadNotifCount}
              pulseKey={notifPulseKey}
              connected={socketConnected}
              onOpenGuest={onOpenGuestNotifications}
              onMarkRead={onMarkNotifRead}
              onMarkAllRead={onMarkAllNotifRead}
              onDismiss={onDismissNotif}
              onClearAll={onClearNotifs}
              onSelectNotification={onSelectNotification}
              showToast={showToast}
            />

            <button
              className="icon-btn badge-btn"
              onClick={onOpenCart}
              aria-label="Shopping Bag"
              title="Bag"
            >
              <ShoppingBag size={19} />
              <motion.span
                key={cartCount}
                initial={{ scale: 0.6 }}
                animate={{ scale: 1 }}
                className="nav-badge"
              >
                {cartCount}
              </motion.span>
            </button>

            {user ? (
              <div className="user-menu-wrap">
                <button
                  className="user-pill-btn"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  aria-expanded={userMenuOpen}
                >
                  <span className="user-avatar-sm">{user.name[0].toUpperCase()}</span>
                  <span className="user-name-hide">{user.name.split(" ")[0]}</span>
                </button>
                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.18 }}
                      className="user-dropdown"
                      onMouseLeave={() => setUserMenuOpen(false)}
                    >
                      <div className="user-dropdown-head">
                        <strong>{user.name}</strong>
                        <span>
                          {user.email} &middot; {user.role.toUpperCase()}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          onNavigate("profile");
                        }}
                      >
                        <User size={15} /> My Profile
                      </button>
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          onNavigate("orders");
                        }}
                      >
                        <Package size={15} /> My Orders
                      </button>
                      {user.role === "admin" && (
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            onNavigate("admin");
                          }}
                        >
                          <ShieldCheck size={15} /> Admin Studio
                        </button>
                      )}
                      <button
                        className="danger"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout();
                        }}
                      >
                        <LogOut size={15} /> Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <button
                className="icon-btn"
                onClick={onOpenAuth}
                aria-label="Sign in"
                title="Sign In / Register"
              >
                <User size={19} />
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 68, opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="search-dropdown"
            >
              <div className="container search-dropdown-inner">
                <Search size={18} style={{ color: "var(--text-subtle)" }} />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => {
                    onSearchChange(e.target.value);
                    if (view !== "home") onNavigate("home");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setSearchOpen(false);
                      jumpSection("catalog");
                    }
                  }}
                  placeholder="Search blazers, silk dresses, leather boots, watches..."
                />
                {search && (
                  <button className="btn-text" onClick={() => onSearchChange("")}>
                    Clear
                  </button>
                )}
                <button className="icon-btn" onClick={() => setSearchOpen(false)} aria-label="Close search">
                  <X size={18} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              className="mobile-nav-drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
            >
              <div className="drawer-header" style={{ padding: "0 0 1rem" }}>
                <span className="brand-logo">
                  <span className="brand-mark">Aayush</span>
                  <span className="brand-sub">FASHION</span>
                </span>
                <button className="icon-btn" onClick={() => setMobileOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <nav className="mobile-nav-links">
                <button onClick={() => jumpSection("categories")}>Categories</button>
                <button onClick={() => jumpSection("catalog")}>Shop All</button>
                <button onClick={() => jumpSection("offers")}>Seasonal Offers</button>
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate("orders");
                  }}
                >
                  My Orders &amp; Track
                </button>
                {user?.role === "admin" && (
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate("admin");
                    }}
                  >
                    Admin Studio
                  </button>
                )}
                {!user && (
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth();
                    }}
                  >
                    Sign In / Register
                  </button>
                )}
              </nav>
              <div>
                <p className="field-label">Departments</p>
                <div className="mobile-cat-chips">
                  {["Men", "Women", "Kids", "Footwear", "Accessories"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setMobileOpen(false);
                        onJumpCategory(cat);
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
