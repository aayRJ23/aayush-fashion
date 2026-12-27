import React, { useState, useEffect, useCallback, Suspense, lazy } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Truck,
  RefreshCw,
  ShieldCheck,
  Database,
  Search,
  Copy,
  ChevronUp,
  Camera,
  Sparkles,
  Mic,
  MicOff,
  CheckCircle2,
  ThumbsUp,
  ImagePlus
} from "lucide-react";
import { apiRequest, getToken, setToken } from "./api";
import { refreshSocketAuth } from "./socket";
import Navbar from "./components/Navbar";
import HeroSlider from "./components/HeroSlider";
import ProductCard from "./components/ProductCard";
import FlashSaleBanner from "./components/FlashSaleBanner";
import LiveSupportModal from "./components/LiveSupportModal";
import Spinner from "./components/Spinner";
import useVoiceInput from "./hooks/useVoiceInput";
import { VisualSearchModal, CompareTray, CompareModal } from "./components/AIFeatures";
import {
  CartDrawer,
  WishlistDrawer,
  QuickViewModal,
  AuthModal,
  CheckoutModal
} from "./components/DrawersAndModals";

// Code-split heavy route & widget bundles for faster initial page load
const Chatbot = lazy(() => import("./components/Chatbot"));
const OrdersView = lazy(() => import("./components/OrdersView"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const ProfileView = lazy(() => import("./components/ProfileView"));
const LegalPage = lazy(() => import("./components/LegalPage"));
const LookView = lazy(() => import("./components/LookView"));

const CATS = ["All", "Men", "Women", "Kids", "Footwear", "Accessories"];

const readStore = (k, fb) => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : fb;
  } catch {
    return fb;
  }
};

export default function App() {
  const [view, setView] = useState(() => {
    const p = window.location.pathname;
    if (p === "/privacy") return "privacy";
    if (p === "/terms") return "terms";
    if (p.startsWith("/look/")) return "look";
    return "home";
  });
  const [sharedLookCode, setSharedLookCode] = useState(() => {
    const p = window.location.pathname;
    return p.startsWith("/look/") ? p.slice(6).split("/")[0].toUpperCase() : "";
  });
  const [flashSale, setFlashSale] = useState(null);
  const [liveSupportOpen, setLiveSupportOpen] = useState(false);
  const [revPhoto, setRevPhoto] = useState(null);
  const [reviewRatingFilter, setReviewRatingFilter] = useState(0);
  const [theme, setTheme] = useState(() => localStorage.getItem("aayush_theme_v2") || "light");
  const [user, setUser] = useState(null);

  const [heroSlides, setHeroSlides] = useState([]);
  const [categories, setCategories] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [selectedCat, setSelectedCat] = useState("All");
  const [search, setSearch] = useState("");
  const [semanticMode, setSemanticMode] = useState(false);
  const [semanticMeta, setSemanticMeta] = useState(null);
  const [sort, setSort] = useState("featured");

  const [cart, setCart] = useState(() => readStore("aayush_cart_v2", []));
  const [wishlist, setWishlist] = useState(() => readStore("aayush_wishlist_v2", []));
  const [compareItems, setCompareItems] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [visualOpen, setVisualOpen] = useState(false);
  const [recentIds, setRecentIds] = useState(() => readStore("aayush_recent_v2", []));
  const [recs, setRecs] = useState({ recentlyViewed: [], forYou: [] });
  const [globalRevSummary, setGlobalRevSummary] = useState(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifPulseKey, setNotifPulseKey] = useState(0);
  const [promoCode, setPromoCode] = useState(() => localStorage.getItem("aayush_promo_v2") || "");
  const [promoRate, setPromoRate] = useState(0);

  const [cartOpen, setCartOpen] = useState(false);
  const [wishOpen, setWishOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [quickProduct, setQuickProduct] = useState(null);
  const [showTop, setShowTop] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Newsletter & Review form state
  const [nlEmail, setNlEmail] = useState("");
  const [nlMsg, setNlMsg] = useState({ text: "Private previews, seasonal edits, and exclusive member offers.", cls: "" });
  const [revQuote, setRevQuote] = useState("");
  const [revCity, setRevCity] = useState("Mumbai");
  const [revRating, setRevRating] = useState(5);

  const showToast = useCallback((text) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-1), { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const playNotifChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [880, 1318.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        gain.gain.setValueAtTime(0.0001, now + i * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.035, now + i * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.36);
      });
      setTimeout(() => ctx.close().catch(() => {}), 700);
    } catch {
      // silently ignore autoplay blocks
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!getToken()) {
      setNotifications([]);
      setUnreadNotifCount(0);
      return;
    }
    try {
      const d = await apiRequest("/api/notifications");
      setNotifications(d.notifications || []);
      setUnreadNotifCount(d.unreadCount || 0);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    if (user) fetchNotifications();
    else {
      setNotifications([]);
      setUnreadNotifCount(0);
    }
  }, [user?.id, fetchNotifications]);

  const handleMarkNotifRead = useCallback(async (id) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.read) {
        setUnreadNotifCount((c) => Math.max(0, c - 1));
      }
      return prev.map((n) => (n.id === id ? { ...n, read: true } : n));
    });
    apiRequest(`/api/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
  }, []);

  const handleMarkAllNotifRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadNotifCount(0);
    apiRequest("/api/notifications/read-all", { method: "POST" }).catch(() => {});
  }, []);

  const handleDismissNotif = useCallback(async (id) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.read) {
        setUnreadNotifCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id);
    });
    apiRequest(`/api/notifications/${id}`, { method: "DELETE" }).catch(() => {});
  }, []);

  const handleClearNotifs = useCallback(async () => {
    setNotifications([]);
    setUnreadNotifCount(0);
    apiRequest("/api/notifications", { method: "DELETE" }).catch(() => {});
    showToast("Notifications cleared");
  }, [showToast]);

  const { listening: voiceSearching, toggleVoice: toggleVoiceSearch } = useVoiceInput({
    onResult: (transcript) => {
      setSemanticMode(true);
      setSearch(transcript);
      showToast(`Searching for "${transcript}"`);
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    },
    onUnsupported: (msg) => showToast(msg)
  });

  // Sync wishlist from Cloud MongoDB when signed in
  useEffect(() => {
    if (!user) return;
    apiRequest("/api/wishlist")
      .then((d) => {
        if (Array.isArray(d.items)) setWishlist(d.items);
      })
      .catch(() => {});
  }, [user?.id]);

  // Debounced abandoned-cart cloud sync for signed-in users
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      apiRequest("/api/cart/sync", { method: "POST", body: { items: cart } }).catch(() => {});
    }, 900);
    return () => clearTimeout(t);
  }, [cart, user?.id]);

  // Reload filtered reviews when rating pill changes
  useEffect(() => {
    const qs = reviewRatingFilter > 0 ? `?rating=${reviewRatingFilter}` : "";
    apiRequest(`/api/reviews${qs}`)
      .then((d) => setReviews(d.reviews || []))
      .catch(() => {});
  }, [reviewRatingFilter]);

  // Theme sync
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("aayush_theme_v2", theme);
    } catch {}
  }, [theme]);

  // Persist cart/wishlist/promo
  useEffect(() => {
    try {
      localStorage.setItem("aayush_cart_v2", JSON.stringify(cart));
    } catch {}
  }, [cart]);
  useEffect(() => {
    try {
      localStorage.setItem("aayush_wishlist_v2", JSON.stringify(wishlist));
    } catch {}
  }, [wishlist]);
  useEffect(() => {
    try {
      localStorage.setItem("aayush_promo_v2", promoCode);
    } catch {}
  }, [promoCode]);
  useEffect(() => {
    try {
      localStorage.setItem("aayush_recent_v2", JSON.stringify(recentIds));
    } catch {}
  }, [recentIds]);

  // Back to top listener
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Initial load from Express + MongoDB Atlas
  const loadStorefront = useCallback(async () => {
    const [sf, prods, revs, rs] = await Promise.all([
      apiRequest("/api/storefront"),
      apiRequest("/api/products"),
      apiRequest("/api/reviews"),
      apiRequest("/api/ai/reviews/summary").catch(() => null)
    ]);
    setHeroSlides(sf.heroSlides || []);
    setCategories(sf.categories || []);
    setFlashSale(sf.flashSale || null);
    setAllProducts(prods.products || []);
    setReviews(revs.reviews || []);
    setGlobalRevSummary(rs);
  }, []);

  useEffect(() => {
    if (!allProducts.length) return;
    const qs = new URLSearchParams();
    if (recentIds.length) qs.set("recent", recentIds.join(","));
    if (user?.styleProfile?.favoriteCategory) {
      qs.set("categories", user.styleProfile.favoriteCategory);
    }
    apiRequest(`/api/products/recommendations?${qs.toString()}`)
      .then((d) => setRecs(d))
      .catch(() => {});
  }, [recentIds, allProducts.length, user?.styleProfile?.favoriteCategory]);

  useEffect(() => {
    loadStorefront().catch((err) => showToast(err.message));
    if (getToken()) {
      apiRequest("/api/auth/me")
        .then((d) => setUser(d.user))
        .catch(() => setToken(""));
    }
  }, [loadStorefront, showToast]);

  // Live filtered catalog query (supports Semantic AI search mode)
  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      if (semanticMode && search.trim()) {
        const d = await apiRequest(`/api/search/semantic?q=${encodeURIComponent(search.trim())}`);
        setCatalog(d.results || []);
        setSemanticMeta(d);
      } else {
        setSemanticMeta(null);
        const qs = new URLSearchParams();
        if (selectedCat !== "All") qs.set("category", selectedCat);
        if (search.trim()) qs.set("search", search.trim());
        if (sort !== "featured") qs.set("sort", sort);
        const d = await apiRequest(`/api/products?${qs.toString()}`);
        setCatalog(d.products || []);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoadingCatalog(false);
    }
  }, [selectedCat, search, sort, semanticMode, showToast]);

  useEffect(() => {
    const timer = setTimeout(fetchCatalog, 160);
    return () => clearTimeout(timer);
  }, [fetchCatalog]);

  // Real-time Socket.IO connection across storefront, stock, reviews, wishlist, rewards & notifications
  useEffect(() => {
    const socket = refreshSocketAuth();
    setSocketConnected(Boolean(socket.connected));

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onPresence = (data) => setOnlineCount(data?.online || 0);
    const onStock = ({ items = [] }) => {
      if (!items.length) return;
      const map = new Map(items.map((x) => [x.id, x]));
      const patchItem = (p) => {
        const hit = map.get(p.id);
        if (!hit) return p;
        return { ...p, stock: hit.stock, ...(hit.sizeStock ? { sizeStock: hit.sizeStock } : {}) };
      };
      setAllProducts((list) => list.map(patchItem));
      setCatalog((list) => list.map(patchItem));
      setQuickProduct((prev) => (prev ? patchItem(prev) : prev));
    };
    const onFlashSale = ({ sale }) => setFlashSale(sale || null);
    const onReviewHelpful = ({ reviewId, helpfulCount, helpfulVotes }) => {
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount, helpfulVotes } : r))
      );
    };
    const onCatalog = () => {
      loadStorefront().catch(() => {});
      fetchCatalog().catch(() => {});
    };
    const onReview = ({ review }) => {
      if (!review) return;
      setReviews((prev) => (prev.some((r) => r.id === review.id) ? prev : [review, ...prev]));
    };
    const onWishlist = ({ items }) => {
      if (Array.isArray(items)) setWishlist(items);
    };
    const onRewards = ({ rewardsPoints, rewardsHistory }) => {
      setUser((prev) =>
        prev
          ? { ...prev, rewardsPoints, rewardsHistory: rewardsHistory || prev.rewardsHistory }
          : prev
      );
    };
    const onNotificationNew = ({ notification }) => {
      if (!notification) return;
      if (getToken()) {
        setNotifications((prev) =>
          prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev].slice(0, 40)
        );
        setUnreadNotifCount((c) => c + 1);
        setNotifPulseKey((k) => k + 1);
        playNotifChime();
      }
      showToast(`${notification.title} — ${notification.message}`);
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        window.Notification.permission === "granted" &&
        document.hidden
      ) {
        try {
          new window.Notification(notification.title, {
            body: notification.message,
            icon: "/icons/icon-192.png"
          });
        } catch {}
      }
    };
    const onNotificationRead = ({ id }) => {
      if (!id) return;
      setNotifications((prev) => {
        const target = prev.find((n) => n.id === id);
        if (target && !target.read) setUnreadNotifCount((c) => Math.max(0, c - 1));
        return prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      });
    };
    const onNotificationReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadNotifCount(0);
    };
    const onNotificationDismissed = ({ id }) => {
      if (!id) return;
      setNotifications((prev) => {
        const target = prev.find((n) => n.id === id);
        if (target && !target.read) setUnreadNotifCount((c) => Math.max(0, c - 1));
        return prev.filter((n) => n.id !== id);
      });
    };
    const onNotificationCleared = () => {
      setNotifications([]);
      setUnreadNotifCount(0);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("presence:count", onPresence);
    socket.on("catalog:stock_updated", onStock);
    socket.on("catalog:changed", onCatalog);
    socket.on("review:created", onReview);
    socket.on("review:helpful", onReviewHelpful);
    socket.on("flash_sale:updated", onFlashSale);
    socket.on("wishlist:updated", onWishlist);
    socket.on("rewards:updated", onRewards);
    socket.on("notification:new", onNotificationNew);
    socket.on("notification:read", onNotificationRead);
    socket.on("notification:read_all", onNotificationReadAll);
    socket.on("notification:dismissed", onNotificationDismissed);
    socket.on("notification:cleared", onNotificationCleared);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("presence:count", onPresence);
      socket.off("catalog:stock_updated", onStock);
      socket.off("catalog:changed", onCatalog);
      socket.off("review:created", onReview);
      socket.off("review:helpful", onReviewHelpful);
      socket.off("flash_sale:updated", onFlashSale);
      socket.off("wishlist:updated", onWishlist);
      socket.off("rewards:updated", onRewards);
      socket.off("notification:new", onNotificationNew);
      socket.off("notification:read", onNotificationRead);
      socket.off("notification:read_all", onNotificationReadAll);
      socket.off("notification:dismissed", onNotificationDismissed);
      socket.off("notification:cleared", onNotificationCleared);
    };
  }, [user?.id, loadStorefront, fetchCatalog, playNotifChime, showToast]);

  const navigateView = useCallback((nextView) => {
    setView(nextView);
    const targetPath = nextView === "privacy" ? "/privacy" : nextView === "terms" ? "/terms" : "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const jumpCategory = (cat) => {
    setSelectedCat(cat);
    if (view !== "home") {
      navigateView("home");
      setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 120);
    } else {
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const getCardCartQty = (product) =>
    user
      ? cart
          .filter((i) => i.product.id === product.id)
          .reduce((s, i) => s + i.qty, 0)
      : 0;

  const requireSignedIn = (message) => {
    if (!user) {
      showToast(message || "Please sign in to continue.");
      setAuthOpen(true);
      return false;
    }
    return true;
  };

  const addToCart = (product, size, qty = 1) => {
    if (!requireSignedIn("Please sign in to add items to your bag.")) return;
    const sz = size || product.sizes?.[0] || "One Size";
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id && i.size === sz);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id && i.size === sz ? { ...i, qty: i.qty + qty } : i
        );
      }
      return [...prev, { product, size: sz, qty }];
    });
    showToast(`Added "${product.name}" (${sz}) to bag`);
  };

  const updateCartQty = (id, size, delta) => {
    if (!requireSignedIn("Please sign in to manage your shopping bag.")) return;
    setCart((prev) => {
      // If product exists with a different size (e.g. added from Quick View), update first matching entry
      const exactIdx = prev.findIndex((i) => i.product.id === id && i.size === size);
      const targetIdx = exactIdx !== -1 ? exactIdx : prev.findIndex((i) => i.product.id === id);
      if (targetIdx === -1) return prev;
      return prev
        .map((i, idx) => (idx === targetIdx ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0);
    });
  };

  const removeFromCart = (id, size) => {
    if (!requireSignedIn("Please sign in to manage your shopping bag.")) return;
    setCart((prev) => prev.filter((i) => !(i.product.id === id && i.size === size)));
  };

  const toggleWishlist = async (product) => {
    if (!user) {
      showToast("Please sign in to save pieces to your Cloud Wishlist.");
      setAuthOpen(true);
      return;
    }
    try {
      const res = await apiRequest("/api/wishlist/toggle", {
        method: "POST",
        body: { productId: product.id }
      });
      setWishlist(res.items || []);
      showToast(res.saved ? `Saved "${product.name}" to your cloud wishlist` : "Removed from wishlist");
    } catch (err) {
      showToast(err.message);
    }
  };

  const toggleCompare = (product) => {
    setCompareItems((prev) => {
      const exists = prev.some((x) => x.id === product.id);
      if (exists) return prev.filter((x) => x.id !== product.id);
      if (prev.length >= 3) {
        showToast("You can compare up to 3 pieces at a time");
        return prev;
      }
      showToast(`Added "${product.name}" to compare`);
      return [...prev, product];
    });
  };

  const openQuickView = (product) => {
    setQuickProduct(product);
    if (product?.id) {
      setRecentIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8));
    }
  };

  const addBundleToCart = (productIds = []) => {
    if (!requireSignedIn("Please sign in to add a complete look to your bag.")) return;
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    let added = 0;
    for (const id of productIds) {
      const prod = byId.get(id);
      if (prod) {
        addToCart(prod, prod.sizes?.[0] || "One Size", 1);
        added += 1;
      }
    }
    if (added > 0) {
      showToast(`Added ${added} matching outfit pieces to your bag!`);
      setCartOpen(true);
    }
  };

  const handleApplyPromo = (code, rate) => {
    setPromoCode(code);
    if (rate !== undefined) setPromoRate(rate);
    else if (code === "AAYUSH20") setPromoRate(0.2);
    else if (code === "WELCOME10") setPromoRate(0.1);
    else setPromoRate(0);
    if (code) showToast(`Promo code ${code} applied!`);
  };

  const handleCopyPromo = async () => {
    try {
      await navigator.clipboard.writeText("AAYUSH20");
    } catch {}
    handleApplyPromo("AAYUSH20");
  };

  const submitNewsletter = async (e) => {
    e.preventDefault();
    try {
      const data = await apiRequest("/api/newsletter", {
        method: "POST",
        body: { email: nlEmail }
      });
      setNlMsg({ text: data.message, cls: "ok" });
      setNlEmail("");
      showToast("Welcome to The Aayush Journal!");
    } catch (err) {
      setNlMsg({ text: err.message, cls: "err" });
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      showToast("Please sign in first to share a client review.");
      setAuthOpen(true);
      return;
    }
    try {
      const data = await apiRequest("/api/reviews", {
        method: "POST",
        body: {
          city: revCity,
          rating: revRating,
          quote: revQuote,
          productName: "Verified Collection",
          photoData: revPhoto || undefined
        }
      });
      setReviews((prev) => (prev.some((r) => r.id === data.review.id) ? prev : [data.review, ...prev]));
      setRevQuote("");
      setRevPhoto(null);
      showToast(data.review.verifiedPurchase ? "Verified Buyer review published!" : "Thank you for sharing your review!");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleReviewPhoto = (file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("Please pick an image under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setRevPhoto(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const toggleReviewHelpful = async (reviewId) => {
    if (!requireSignedIn("Please sign in to mark reviews helpful.")) return;
    try {
      const res = await apiRequest(`/api/reviews/${reviewId}/helpful`, { method: "POST" });
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, helpfulCount: res.helpfulCount, helpfulVotes: res.helpfulVotes }
            : r
        )
      );
    } catch (err) {
      showToast(err.message);
    }
  };

  const cartCount = user ? cart.reduce((s, i) => s + i.qty, 0) : 0;
  const newArrivals = allProducts.filter((p) => p.isNew).slice(0, 8);
  const offers = allProducts.filter((p) => p.isOffer).slice(0, 8);

  return (
    <>
      <Navbar
        view={view}
        onNavigate={navigateView}
        onJumpCategory={jumpCategory}
        search={search}
        onSearchChange={setSearch}
        theme={theme}
        onToggleTheme={() => {
          const next = theme === "dark" ? "light" : "dark";
          setTheme(next);
          showToast(next === "dark" ? "Dark editorial mode" : "Light alabaster mode");
        }}
        wishlistCount={user ? wishlist.length : 0}
        cartCount={cartCount}
        onOpenWishlist={() => {
          if (!requireSignedIn("Please sign in to view your Cloud Wishlist.")) return;
          setWishOpen(true);
        }}
        onOpenCart={() => {
          if (!requireSignedIn("Please sign in to view your Shopping Bag.")) return;
          setCartOpen(true);
        }}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => {
          setToken("");
          setUser(null);
          setCart([]);
          setWishlist([]);
          setNotifications([]);
          setUnreadNotifCount(0);
          try {
            localStorage.removeItem("aayush_cart_v2");
            localStorage.removeItem("aayush_wishlist_v2");
          } catch {}
          if (view === "admin" || view === "profile") setView("home");
          showToast("Signed out cleanly");
        }}
        notifications={notifications}
        unreadNotifCount={unreadNotifCount}
        notifPulseKey={notifPulseKey}
        socketConnected={socketConnected}
        onOpenGuestNotifications={() => {
          showToast("Sign in to view your real-time notifications & order alerts.");
          setAuthOpen(true);
        }}
        onMarkNotifRead={handleMarkNotifRead}
        onMarkAllNotifRead={handleMarkAllNotifRead}
        onDismissNotif={handleDismissNotif}
        onClearNotifs={handleClearNotifs}
        onSelectNotification={(n) => {
          if (n.type === "cart") {
            setCartOpen(true);
            return;
          }
          if (n.meta?.promoCode) {
            handleApplyPromo(n.meta.promoCode);
          }
          if (n.linkView === "orders") {
            navigateView("orders");
          } else if (n.linkView === "admin" && user?.role === "admin") {
            navigateView("admin");
          } else if (n.linkView === "profile") {
            navigateView("profile");
          } else if (n.linkView === "offers") {
            navigateView("home");
            setTimeout(() => document.getElementById("offers")?.scrollIntoView({ behavior: "smooth" }), 140);
          } else if (n.linkView === "reviews") {
            navigateView("home");
            setTimeout(() => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" }), 140);
          } else if (n.linkView === "catalog") {
            navigateView("home");
            if (n.meta?.productId) {
              const found = allProducts.find((p) => p.id === n.meta.productId);
              if (found) openQuickView(found);
            }
            setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 140);
          } else {
            navigateView("home");
          }
        }}
        showToast={showToast}
      />

      <FlashSaleBanner
        sale={flashSale}
        onShopNow={() => {
          navigateView("home");
          setTimeout(() => scrollTo("offers"), 140);
        }}
      />

      <main>
        <Suspense fallback={<div className="container af-loading-panel"><Spinner size={28} /><span>Loading...</span></div>}>
        {view === "look" && sharedLookCode ? (
          <LookView
            shareCode={sharedLookCode}
            onBackHome={() => {
              setSharedLookCode("");
              navigateView("home");
            }}
            onAddBundle={addBundleToCart}
            onQuickView={openQuickView}
            showToast={showToast}
          />
        ) : view === "privacy" || view === "terms" ? (
          <LegalPage type={view} onBackHome={() => navigateView("home")} />
        ) : view === "profile" ? (
          <ProfileView
            user={user}
            wishlistCount={wishlist.length}
            onUserUpdated={(updated) => setUser(updated)}
            onOpenOrders={() => setView("orders")}
            onOpenAuth={() => setAuthOpen(true)}
            onLogout={() => {
              setToken("");
              setUser(null);
              setView("home");
              showToast("Signed out cleanly");
            }}
            onBackHome={() => setView("home")}
            showToast={showToast}
          />
        ) : view === "orders" ? (
          <OrdersView
            user={user}
            onOpenAuth={() => setAuthOpen(true)}
            onBackHome={() => setView("home")}
            showToast={showToast}
          />
        ) : view === "admin" && user?.role === "admin" ? (
          <AdminDashboard
            user={user}
            onBackHome={() => setView("home")}
            onCatalogChanged={() => {
              loadStorefront();
              fetchCatalog();
            }}
            showToast={showToast}
          />
        ) : (
          <>
            <HeroSlider
              slides={heroSlides}
              onJumpCategory={jumpCategory}
              onScrollTo={scrollTo}
            />

            {/* Brand Promises */}
            <section className="promises-strip">
              <div className="container promises-grid">
                <div className="promise-item">
                  <Truck size={23} />
                  <div>
                    <strong>Express Delivery</strong>
                    <span>Free shipping over &#8377;2,999</span>
                  </div>
                </div>
                <div className="promise-item">
                  <RefreshCw size={22} />
                  <div>
                    <strong>14-Day Exchange</strong>
                    <span>Complimentary easy returns</span>
                  </div>
                </div>
                <div className="promise-item">
                  <Database size={22} />
                  <div>
                    <strong>Curated Luxury Quality</strong>
                    <span>Handpicked fabrics &amp; atelier finish</span>
                  </div>
                </div>
                <div className="promise-item">
                  <ShieldCheck size={23} />
                  <div>
                    <strong>100% Secure Checkout</strong>
                    <span>UPI, Cards, Netbanking &amp; COD</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Categories */}
            <section className="section" id="categories">
              <div className="container">
                <div className="section-header">
                  <div>
                    <p className="eyebrow">Curated Departments</p>
                    <h2 className="section-title">Shop by Category</h2>
                  </div>
                  <p className="section-subtitle">
                    Five signature edits crafted for effortless day-to-evening dressing.
                  </p>
                </div>
                <div className="categories-grid">
                  {categories.map((cat, idx) => (
                    <motion.button
                      key={cat.name}
                      className="category-card"
                      initial={{ opacity: 0, y: 24 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.5, delay: idx * 0.06 }}
                      whileHover={{ y: -5 }}
                      onClick={() => jumpCategory(cat.name)}
                    >
                      <img src={cat.image} alt={cat.name} style={{ objectPosition: cat.position }} />
                      <div className="category-overlay">
                        <h3 className="category-name">{cat.name}</h3>
                        <p className="category-tagline">{cat.tagline}</p>
                        <span className="category-count">{cat.count} Pieces &rarr;</span>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            </section>

            {/* New Arrivals */}
            <section className="section section-alt" id="new-arrivals">
              <div className="container">
                <div className="section-header">
                  <div>
                    <p className="eyebrow">Just Landed</p>
                    <h2 className="section-title">New Arrivals</h2>
                  </div>
                  <button className="btn btn-outline" onClick={() => jumpCategory("All")}>
                    Shop Full Catalog
                  </button>
                </div>
                <div className="products-grid">
                  {newArrivals.map((p, i) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      index={i}
                      wishlisted={user ? wishlist.some((w) => w.id === p.id) : false}
                      compared={compareItems.some((c) => c.id === p.id)}
                      cartQty={getCardCartQty(p)}
                      onToggleCompare={toggleCompare}
                      onToggleWishlist={toggleWishlist}
                      onAddToCart={addToCart}
                      onUpdateCartQty={updateCartQty}
                      onQuickView={openQuickView}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* Full Live-Filtered Catalog */}
            <section className="section" id="catalog">
              <div className="container">
                <div className="section-header">
                  <div>
                    <p className="eyebrow">Signature Collection</p>
                    <h2 className="section-title">Explore All Pieces</h2>
                  </div>
                  <span className="catalog-count">
                    {catalog.length} {catalog.length === 1 ? "Piece" : "Pieces"}
                  </span>
                </div>

                <div className="catalog-toolbar">
                  <div className="filter-tabs" role="tablist">
                    {CATS.map((cat) => (
                      <button
                        key={cat}
                        role="tab"
                        aria-selected={selectedCat === cat}
                        className={`filter-tab ${selectedCat === cat ? "active" : ""}`}
                        onClick={() => setSelectedCat(cat)}
                      >
                        {selectedCat === cat && (
                          <motion.span
                            layoutId="activeFilterPill"
                            className="filter-pill-bg"
                            transition={{ type: "spring", stiffness: 360, damping: 28 }}
                          />
                        )}
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="toolbar-right">
                    <div className="inline-search">
                      <Search size={15} />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={voiceSearching ? "Listening..." : semanticMode ? "Try: shaadi outfit under 5000..." : "Filter by name..."}
                      />
                      <button
                        type="button"
                        className={`voice-inline-btn ${voiceSearching ? "listening" : ""}`}
                        onClick={toggleVoiceSearch}
                        title={voiceSearching ? "Stop voice search" : "Voice search"}
                        aria-label="Voice search"
                      >
                        {voiceSearching ? <MicOff size={14} /> : <Mic size={14} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${semanticMode ? "btn-primary" : "btn-outline"}`}
                      onClick={() => {
                        setSemanticMode((v) => !v);
                        showToast(!semanticMode ? "AI Semantic Search ON" : "Standard filter mode");
                      }}
                      title="Toggle AI Semantic Search"
                    >
                      <Sparkles size={14} /> AI Search
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setVisualOpen(true)}
                      title="Shop by Photo (Visual Search)"
                    >
                      <Camera size={14} /> Photo
                    </button>
                    <select
                      className="sort-select"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      aria-label="Sort products"
                    >
                      <option value="featured">Sort: Featured</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                      <option value="rating-desc">Top Rated</option>
                    </select>
                  </div>
                </div>

                {semanticMeta && search.trim() && (
                  <div className="ai-insight-banner" style={{ marginBottom: "1rem" }}>
                    <div>
                      <strong>Semantic Intent Match</strong>
                      <p>
                        Found {catalog.length} ranked item(s)
                        {semanticMeta.inferredCategory ? ` · Dept: ${semanticMeta.inferredCategory}` : ""}
                        {semanticMeta.inferredBudget ? ` · Budget ≤ ₹${semanticMeta.inferredBudget.toLocaleString("en-IN")}` : ""}
                      </p>
                    </div>
                    <span className="ai-pill">AI Ranked</span>
                  </div>
                )}

                {loadingCatalog ? (
                  <div className="products-grid">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="skeleton-card">
                        <div className="skeleton-media shimmer" />
                        <div className="skeleton-lines">
                          <div className="shimmer" style={{ height: 12, width: "45%" }} />
                          <div className="shimmer" style={{ height: 20, width: "85%" }} />
                          <div className="shimmer" style={{ height: 14, width: "40%" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : catalog.length === 0 ? (
                  <div className="track-box" style={{ textAlign: "center", padding: "3.5rem 1rem" }}>
                    <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.8rem" }}>
                      No pieces matched your search
                    </h3>
                    <button
                      className="btn btn-primary"
                      style={{ marginTop: "1rem" }}
                      onClick={() => {
                        setSelectedCat("All");
                        setSearch("");
                        setSort("featured");
                      }}
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <motion.div layout className="products-grid">
                    {catalog.map((p, i) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        index={i}
                        wishlisted={user ? wishlist.some((w) => w.id === p.id) : false}
                        compared={compareItems.some((c) => c.id === p.id)}
                        cartQty={getCardCartQty(p)}
                        onToggleCompare={toggleCompare}
                        onToggleWishlist={toggleWishlist}
                        onAddToCart={addToCart}
                        onUpdateCartQty={updateCartQty}
                        onQuickView={openQuickView}
                      />
                    ))}
                  </motion.div>
                )}
              </div>
            </section>

            {/* Offers Banner & Sale Pieces */}
            <section className="section" id="offers">
              <div className="container">
                <div className="offer-banner">
                  <img
                    src="/images/offer-banner.jpg"
                    alt="Aayush Fashion seasonal offers"
                    className="offer-banner-img"
                  />
                  <div className="offer-banner-overlay">
                    <p className="eyebrow light">Limited Season Privilege</p>
                    <h2 className="offer-title">
                      Save Up to 25% on
                      <br />
                      <em>Curated Essentials</em>
                    </h2>
                    <p className="offer-desc">
                      Tap the promo code below to enjoy an extra 20% off your bag, or pair 3+ categories for automatic 10% savings.
                    </p>
                    <div className="offer-actions">
                      <button className="promo-code-chip" onClick={handleCopyPromo}>
                        <span>AAYUSH20</span>
                        <Copy size={15} />
                      </button>
                      <button className="btn btn-light" onClick={() => scrollTo("offersGridWrap")}>
                        Browse Sale Edit
                      </button>
                    </div>
                  </div>
                </div>

                <div id="offersGridWrap" className="offers-grid-wrap">
                  <div className="section-header">
                    <div>
                      <p className="eyebrow">Seasonal Markdowns</p>
                      <h2 className="section-title">Exclusive Offers</h2>
                    </div>
                    <span className="catalog-count">Limited quantities</span>
                  </div>
                  <div className="products-grid">
                    {offers.map((p, i) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        index={i}
                        wishlisted={user ? wishlist.some((w) => w.id === p.id) : false}
                        compared={compareItems.some((c) => c.id === p.id)}
                        cartQty={getCardCartQty(p)}
                        onToggleCompare={toggleCompare}
                        onToggleWishlist={toggleWishlist}
                        onAddToCart={addToCart}
                        onUpdateCartQty={updateCartQty}
                        onQuickView={openQuickView}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Personalized "For You" & Recently Viewed */}
            {(recs.forYou?.length > 0 || recs.recentlyViewed?.length > 0) && (
              <section className="section section-alt" id="for-you">
                <div className="container">
                  {recs.recentlyViewed?.length > 0 && (
                    <div style={{ marginBottom: "2.4rem" }}>
                      <div className="section-header">
                        <div>
                          <p className="eyebrow">Pick Up Where You Left Off</p>
                          <h2 className="section-title">Recently Viewed</h2>
                        </div>
                      </div>
                      <div className="products-grid">
                        {recs.recentlyViewed.slice(0, 4).map((p, i) => (
                          <ProductCard
                            key={`rv-${p.id}`}
                            product={p}
                            index={i}
                            wishlisted={user ? wishlist.some((w) => w.id === p.id) : false}
                            compared={compareItems.some((c) => c.id === p.id)}
                            cartQty={getCardCartQty(p)}
                            onToggleCompare={toggleCompare}
                            onToggleWishlist={toggleWishlist}
                            onAddToCart={addToCart}
                            onUpdateCartQty={updateCartQty}
                            onQuickView={openQuickView}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {recs.forYou?.length > 0 && (
                    <div>
                      <div className="section-header">
                        <div>
                          <p className="eyebrow">Personalized Ranking</p>
                          <h2 className="section-title">Curated For You</h2>
                        </div>
                      </div>
                      <div className="products-grid">
                        {recs.forYou.map((p, i) => (
                          <ProductCard
                            key={`fy-${p.id}`}
                            product={p}
                            index={i}
                            wishlisted={user ? wishlist.some((w) => w.id === p.id) : false}
                            compared={compareItems.some((c) => c.id === p.id)}
                            cartQty={getCardCartQty(p)}
                            onToggleCompare={toggleCompare}
                            onToggleWishlist={toggleWishlist}
                            onAddToCart={addToCart}
                            onUpdateCartQty={updateCartQty}
                            onQuickView={openQuickView}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Customer Reviews + Submit Form */}
            <section className="section section-alt" id="reviews">
              <div className="container">
                <div className="section-header center">
                  <div>
                    <p className="eyebrow">Client Voices &bull; Verified Reviews</p>
                    <h2 className="section-title">Loved Across India</h2>
                    <p className="section-subtitle">
                      Real impressions from Aayush Fashion clients — sign in to share yours.
                    </p>
                    {globalRevSummary && globalRevSummary.totalReviews > 0 && (
                      <div className="ai-rev-summary global">
                        <Sparkles size={13} color="var(--accent)" />
                        <span>{globalRevSummary.summary}</span>
                        <span className={`sentiment-chip ${globalRevSummary.sentiment}`}>
                          {globalRevSummary.sentiment} &middot; {globalRevSummary.positivePercent}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="review-filter-pills">
                  {[0, 5, 4, 3, 2, 1].map((rt) => (
                    <button
                      key={rt}
                      type="button"
                      className={`filter-tab ${reviewRatingFilter === rt ? "active" : ""}`}
                      onClick={() => setReviewRatingFilter(rt)}
                    >
                      {rt === 0 ? "All Ratings" : `${rt}★`}
                    </button>
                  ))}
                </div>

                <div className="reviews-grid">
                  {reviews.slice(0, 8).map((r) => {
                    const voted = user && Array.isArray(r.helpfulVotes) && r.helpfulVotes.includes(user.id);
                    return (
                      <article key={r.id} className="review-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                          <div className="review-stars">{"★".repeat(r.rating)}</div>
                          {r.verifiedPurchase && (
                            <span className="verified-buyer-badge">
                              <CheckCircle2 size={11} /> Verified Buyer
                            </span>
                          )}
                        </div>
                        {r.photoData && (
                          <img src={r.photoData} alt={`Review by ${r.name}`} className="review-photo-thumb" loading="lazy" />
                        )}
                        <p className="review-quote">&ldquo;{r.quote}&rdquo;</p>
                        <div className="review-author">
                          <strong>
                            {r.name} &mdash; {r.city}
                          </strong>
                          <span>{r.product_name}</span>
                        </div>
                        <div className="review-helpful-row">
                          <button
                            type="button"
                            className={`review-helpful-btn ${voted ? "active" : ""}`}
                            onClick={() => toggleReviewHelpful(r.id)}
                          >
                            <ThumbsUp size={12} /> Helpful {r.helpfulCount > 0 ? `(${r.helpfulCount})` : ""}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <form className="review-form-box" onSubmit={submitReview}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.7rem", marginBottom: "0.9rem" }}>
                    <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.4rem" }}>
                      Share Your Review
                    </strong>
                    {!user && (
                      <button type="button" className="btn-text" onClick={() => setAuthOpen(true)}>
                        Sign in to post &rarr;
                      </button>
                    )}
                  </div>
                  <div className="form-grid">
                    <div className="form-field">
                      <label>City</label>
                      <input value={revCity} onChange={(e) => setRevCity(e.target.value)} />
                    </div>
                    <div className="form-field">
                      <label>Rating</label>
                      <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))}>
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Stars
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field full">
                      <label>Your Feedback</label>
                      <input
                        value={revQuote}
                        onChange={(e) => setRevQuote(e.target.value)}
                        placeholder="Write how your Aayush Fashion piece felt..."
                        required
                      />
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginTop: "0.9rem", flexWrap: "wrap" }}>
                    <button className="btn btn-primary btn-sm" type="submit">
                      {user ? "Submit Review" : "Sign In & Review"}
                    </button>
                    <label className="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
                      <ImagePlus size={14} /> {revPhoto ? "Photo Attached ✓" : "Add Photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: "none" }}
                        onChange={(e) => handleReviewPhoto(e.target.files?.[0])}
                      />
                    </label>
                    {revPhoto && (
                      <button type="button" className="btn-text" onClick={() => setRevPhoto(null)}>
                        Remove photo
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </section>

            {/* Newsletter */}
            <section className="section" id="newsletter">
              <div className="container">
                <div className="newsletter-card">
                  <div>
                    <p className="eyebrow">The Aayush Journal</p>
                    <h2 className="section-title">Join the Private List</h2>
                    <p className="section-subtitle">
                      Early access to seasonal drops and 10% off your first order with code{" "}
                      <strong>WELCOME10</strong>.
                    </p>
                  </div>
                  <form onSubmit={submitNewsletter}>
                    <div className="newsletter-input-wrap">
                      <input
                        type="email"
                        value={nlEmail}
                        onChange={(e) => setNlEmail(e.target.value)}
                        placeholder="Enter your email address"
                        required
                      />
                      <button className="btn btn-primary" type="submit">
                        Subscribe
                      </button>
                    </div>
                    <p className={`newsletter-note ${nlMsg.cls}`}>{nlMsg.text}</p>
                  </form>
                </div>
              </div>
            </section>
          </>
        )}
        </Suspense>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <div className="brand-logo">
              <span className="brand-mark">Aayush</span>
              <span className="brand-sub">FASHION</span>
            </div>
            <p className="footer-desc">
              Contemporary editorial fashion house offering tailored menswear, womenswear, kids essentials, footwear, and timeless accessories across India.
            </p>
          </div>
          <div>
            <h3 className="footer-heading">Departments</h3>
            <ul className="footer-links">
              {["Men", "Women", "Kids", "Footwear", "Accessories"].map((c) => (
                <li key={c}>
                  <button onClick={() => jumpCategory(c)}>{c}</button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="footer-heading">Account</h3>
            <ul className="footer-links">
              <li>
                <button onClick={() => setView("profile")}>My Profile</button>
              </li>
              <li>
                <button onClick={() => setView("orders")}>Order Tracking</button>
              </li>
              <li>
                <button onClick={() => setAuthOpen(true)}>Sign In / Register</button>
              </li>
              <li>
                <button
                  onClick={() => {
                    if (!requireSignedIn("Please sign in to view your Shopping Bag.")) return;
                    setCartOpen(true);
                  }}
                >
                  Shopping Bag
                </button>
              </li>
              <li>
                <button
                  onClick={() => {
                    if (!requireSignedIn("Please sign in to view your Cloud Wishlist.")) return;
                    setWishOpen(true);
                  }}
                >
                  Saved Wishlist
                </button>
              </li>
              <li>
                <button onClick={() => navigateView("privacy")}>Privacy Policy</button>
              </li>
              <li>
                <button onClick={() => navigateView("terms")}>Terms of Service</button>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="footer-heading">Demo Accounts</h3>
            <ul className="footer-links footer-contact">
              <li>Customer: demo@aayushfashion.com</li>
              <li>Pass: Demo@1234</li>
              <li style={{ marginTop: "0.4rem" }}>Admin: admin@aayushfashion.com</li>
              <li>Pass: Admin@1234</li>
            </ul>
          </div>
        </div>
        <div className="container footer-bottom">
          <p>&copy; 2026 Aayush Fashion. All rights reserved.</p>
          <p className="demo-pill">
            Complimentary Express Shipping Over &#8377;2,999 &bull; 14-Day Returns
            {onlineCount > 1 ? ` · ${onlineCount} shopping now` : ""}
          </p>
        </div>
      </footer>

      {/* Overlays */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        promoCode={promoCode}
        promoRateOverride={promoRate || undefined}
        flashSale={flashSale}
        onApplyPromo={handleApplyPromo}
        onCheckout={() => {
          if (!user) {
            setCartOpen(false);
            showToast("Please sign in to proceed to checkout & earn reward points.");
            setAuthOpen(true);
            return;
          }
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />
      <WishlistDrawer
        open={wishOpen}
        onClose={() => setWishOpen(false)}
        items={wishlist}
        onRemove={toggleWishlist}
        onMoveToCart={(p) => {
          addToCart(p, p.sizes?.[0], 1);
          setWishlist((prev) => prev.filter((x) => x.id !== p.id));
        }}
      />
      <QuickViewModal
        product={quickProduct}
        onClose={() => setQuickProduct(null)}
        wishlisted={quickProduct ? wishlist.some((w) => w.id === quickProduct.id) : false}
        onToggleWishlist={toggleWishlist}
        onAddToCart={(p, sz, qty) => {
          if (!requireSignedIn("Please sign in to add items to your bag.")) return;
          addToCart(p, sz, qty);
          setCartOpen(true);
        }}
        onAddBundle={addBundleToCart}
        user={user}
        onRequireAuth={requireSignedIn}
      />
      <VisualSearchModal
        open={visualOpen}
        onClose={() => setVisualOpen(false)}
        onQuickView={openQuickView}
        onAddToCart={(p, sz, qty) => {
          addToCart(p, sz, qty);
          setCartOpen(true);
        }}
      />
      <CompareTray
        items={compareItems}
        onOpen={() => setCompareOpen(true)}
        onRemove={(id) => setCompareItems((prev) => prev.filter((x) => x.id !== id))}
        onClear={() => setCompareItems([])}
      />
      <CompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        items={compareItems}
        onRemove={(id) => setCompareItems((prev) => prev.filter((x) => x.id !== id))}
        onAddToCart={(p, sz, qty) => {
          addToCart(p, sz, qty);
          setCompareOpen(false);
          setCartOpen(true);
        }}
      />
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={(u) => {
          setUser(u);
          showToast(`Welcome, ${u.name}!`);
        }}
      />
      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cart={cart}
        promoCode={promoCode}
        promoRateOverride={promoRate || undefined}
        flashSale={flashSale}
        user={user}
        onOrderCreated={() => {
          setCart([]);
          setPromoCode("");
          setPromoRate(0);
          loadStorefront();
          if (user) {
            apiRequest("/api/auth/me").then((d) => setUser(d.user)).catch(() => {});
          }
        }}
        onViewOrders={() => setView("orders")}
      />

      <AnimatePresence>
        {showTop && (
          <motion.button
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="back-to-top"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Back to top"
          >
            <ChevronUp size={20} />
          </motion.button>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <Chatbot
          onQuickView={openQuickView}
          onJumpCategory={jumpCategory}
          onApplyPromo={handleApplyPromo}
          onNavigate={(v) => setView(v)}
          onAddBundle={addBundleToCart}
          onOpenLiveSupport={() => setLiveSupportOpen(true)}
        />
      </Suspense>

      <LiveSupportModal
        open={liveSupportOpen}
        onClose={() => setLiveSupportOpen(false)}
        user={user}
      />

      <div className="toast-container" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              className="toast"
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
