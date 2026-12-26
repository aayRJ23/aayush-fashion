// Aayush Fashion — Interactive Storefront Logic
(() => {
  "use strict";

  const STORAGE_KEYS = {
    cart: "aayush_fashion_cart_v1",
    wishlist: "aayush_fashion_wishlist_v1",
    theme: "aayush_fashion_theme_v1",
    promo: "aayush_fashion_promo_v1"
  };

  const FREE_SHIPPING_THRESHOLD = 2999;
  const SHIPPING_FEE = 149;
  const PROMO_CODES = {
    AAYUSH20: 0.2,
    WELCOME10: 0.1
  };

  // Safe localStorage helpers
  const loadJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const saveJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / privacy mode errors
    }
  };

  // App State
  const state = {
    category: "All",
    search: "",
    sort: "featured",
    cart: loadJSON(STORAGE_KEYS.cart, []),
    wishlist: loadJSON(STORAGE_KEYS.wishlist, []),
    promoCode: loadJSON(STORAGE_KEYS.promo, ""),
    heroIndex: 0,
    heroTimer: null,
    heroPaused: false,
    activeProduct: null,
    selectedSize: ""
  };

  const formatINR = (num) =>
    "₹" + Number(num || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

  const getProductById = (id) => PRODUCTS.find((p) => p.id === id);

  // Toast notifications (max 2 stacked to keep UI clean)
  const showToast = (msg) => {
    const stack = document.getElementById("toastContainer");
    if (!stack) return;
    while (stack.children.length >= 2) {
      stack.firstElementChild.remove();
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(10px)";
      el.style.transition = "all 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 2400);
  };

  const bumpBadge = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
    setTimeout(() => el.classList.remove("bump"), 280);
  };

  // =============================================================
  // THEME (DARK MODE)
  // =============================================================
  const initTheme = () => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    const preferred = saved === "dark" || saved === "light" ? saved : "light";
    document.documentElement.setAttribute("data-theme", preferred);

    const btn = document.getElementById("themeToggleBtn");
    btn.addEventListener("click", () => {
      const next =
        document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem(STORAGE_KEYS.theme, next);
      } catch {
        // noop
      }
      showToast(next === "dark" ? "Dark editorial mode enabled" : "Light alabaster mode enabled");
    });
  };

  // =============================================================
  // SCROLL REVEAL OBSERVER
  // =============================================================
  let revealObserver = null;
  const initReveal = () => {
    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
      return;
    }
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );
    document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));
  };

  const observeNewReveals = (container) => {
    if (!revealObserver || !container) return;
    container.querySelectorAll(".reveal:not(.visible)").forEach((el, idx) => {
      el.style.transitionDelay = `${Math.min(idx * 45, 280)}ms`;
      revealObserver.observe(el);
    });
  };

  // =============================================================
  // HERO SLIDER
  // =============================================================
  const HERO_INTERVAL = 5500;

  const renderHero = () => {
    const slidesEl = document.getElementById("heroSlides");
    const dotsEl = document.getElementById("heroDots");

    slidesEl.innerHTML = STORE_HERO_SLIDES.map((slide, idx) => {
      const primaryAttr = slide.ctaFilter
        ? `data-cat-jump="${slide.ctaFilter}"`
        : `href="${slide.ctaTarget}"`;
      const primaryTag = slide.ctaFilter ? "button" : "a";

      const secondaryAttr = slide.secondaryFilter
        ? `data-cat-jump="${slide.secondaryFilter}"`
        : `href="${slide.secondaryTarget}"`;
      const secondaryTag = slide.secondaryFilter ? "button" : "a";

      return `
        <article class="hero-slide ${idx === 0 ? "active" : ""}" data-slide="${idx}">
          <img src="${slide.image}" alt="${slide.eyebrow}" style="object-position: ${slide.position};" />
          <div class="hero-overlay">
            <div class="container">
              <div class="hero-content">
                <p class="eyebrow">${slide.eyebrow}</p>
                <h1 class="hero-title">${slide.title}</h1>
                <p class="hero-sub">${slide.subtitle}</p>
                <div class="hero-cta">
                  <${primaryTag} class="btn btn-light" ${primaryAttr}>${slide.ctaText}</${primaryTag}>
                  <${secondaryTag} class="btn btn-ghost-light" ${secondaryAttr}>${slide.secondaryText}</${secondaryTag}>
                </div>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("");

    dotsEl.innerHTML = STORE_HERO_SLIDES.map(
      (_, idx) =>
        `<button class="hero-dot ${idx === 0 ? "active" : ""}" role="tab" aria-selected="${
          idx === 0
        }" aria-label="Go to slide ${idx + 1}" data-dot="${idx}"></button>`
    ).join("");

    const restartProgress = () => {
      const bar = document.getElementById("heroProgressBar");
      if (!bar) return;
      bar.style.transition = "none";
      bar.style.width = "0%";
      void bar.offsetWidth;
      if (!state.heroPaused) {
        bar.style.transition = `width ${HERO_INTERVAL}ms linear`;
        bar.style.width = "100%";
      }
    };

    const goToSlide = (nextIdx) => {
      const total = STORE_HERO_SLIDES.length;
      state.heroIndex = (nextIdx + total) % total;
      slidesEl.querySelectorAll(".hero-slide").forEach((el, i) => {
        el.classList.toggle("active", i === state.heroIndex);
      });
      dotsEl.querySelectorAll(".hero-dot").forEach((el, i) => {
        const active = i === state.heroIndex;
        el.classList.toggle("active", active);
        el.setAttribute("aria-selected", String(active));
      });
      restartProgress();
    };

    const startAutoplay = () => {
      clearInterval(state.heroTimer);
      restartProgress();
      state.heroTimer = setInterval(() => {
        if (!state.heroPaused) goToSlide(state.heroIndex + 1);
      }, HERO_INTERVAL);
    };

    document.getElementById("heroPrevBtn").addEventListener("click", () => {
      goToSlide(state.heroIndex - 1);
      startAutoplay();
    });
    document.getElementById("heroNextBtn").addEventListener("click", () => {
      goToSlide(state.heroIndex + 1);
      startAutoplay();
    });
    dotsEl.addEventListener("click", (e) => {
      const dot = e.target.closest("[data-dot]");
      if (!dot) return;
      goToSlide(Number(dot.dataset.dot));
      startAutoplay();
    });

    const heroEl = document.getElementById("heroSlider");
    heroEl.addEventListener("mouseenter", () => {
      state.heroPaused = true;
      const bar = document.getElementById("heroProgressBar");
      if (bar) {
        const w = getComputedStyle(bar).width;
        bar.style.transition = "none";
        bar.style.width = w;
      }
    });
    heroEl.addEventListener("mouseleave", () => {
      state.heroPaused = false;
      startAutoplay();
    });

    // Basic touch swipe for mobile
    let touchStartX = 0;
    heroEl.addEventListener(
      "touchstart",
      (e) => {
        touchStartX = e.changedTouches[0].screenX;
      },
      { passive: true }
    );
    heroEl.addEventListener(
      "touchend",
      (e) => {
        const diff = e.changedTouches[0].screenX - touchStartX;
        if (Math.abs(diff) > 50) {
          goToSlide(diff < 0 ? state.heroIndex + 1 : state.heroIndex - 1);
          startAutoplay();
        }
      },
      { passive: true }
    );

    startAutoplay();
  };

  // =============================================================
  // RENDER HELPERS
  // =============================================================
  const renderProductCard = (p) => {
    const wishlisted = state.wishlist.includes(p.id);
    const discountPct = p.originalPrice
      ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)
      : 0;

    return `
      <article class="product-card reveal" data-product-id="${p.id}">
        <div class="product-media">
          <img src="${p.image}" alt="${p.name}" style="object-position: ${
      p.imgPos || "center center"
    };" data-action="quickview" data-id="${p.id}" />
          <div class="product-badges">
            ${p.isNew ? `<span class="badge-pill new">New</span>` : ""}
            ${discountPct > 0 ? `<span class="badge-pill sale">-${discountPct}%</span>` : ""}
            ${!p.isNew && discountPct === 0 && p.badge ? `<span class="badge-pill">${p.badge}</span>` : ""}
          </div>
          <button class="wishlist-toggle ${wishlisted ? "active" : ""}" data-action="wishlist" data-id="${
      p.id
    }" aria-label="${wishlisted ? "Remove from wishlist" : "Add to wishlist"}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
          <div class="card-hover-actions">
            <button class="quick-add-btn" data-action="add" data-id="${p.id}" type="button">Add to Bag</button>
            <button class="quick-view-btn" data-action="quickview" data-id="${
              p.id
            }" type="button" aria-label="Quick view ${p.name}" title="Quick view">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>
        </div>
        <div class="product-info">
          <div class="product-meta">
            <span class="product-cat">${p.category}</span>
            <span class="product-rating"><span class="star-glyph">&#9733;</span>${p.rating.toFixed(1)}</span>
          </div>
          <h3 class="product-name" data-action="quickview" data-id="${p.id}">${p.name}</h3>
          <div class="product-price-row">
            <span class="price-current">${formatINR(p.price)}</span>
            ${p.originalPrice ? `<span class="price-original">${formatINR(p.originalPrice)}</span>` : ""}
            ${discountPct > 0 ? `<span class="price-off">${discountPct}% off</span>` : ""}
          </div>
          <button class="mobile-add-btn" data-action="add" data-id="${p.id}" type="button">Add to Bag</button>
        </div>
      </article>
    `;
  };

  const renderCategories = () => {
    const grid = document.getElementById("categoriesGrid");
    grid.innerHTML = STORE_CATEGORIES.map((cat) => {
      const count = PRODUCTS.filter((p) => p.category === cat.name).length;
      return `
        <button class="category-card reveal" type="button" data-cat-jump="${cat.name}">
          <img src="${cat.image}" alt="${cat.name} collection" style="object-position: ${cat.position};" />
          <div class="category-overlay">
            <h3 class="category-name">${cat.name}</h3>
            <p class="category-tagline">${cat.tagline}</p>
            <span class="category-count">${count} Pieces &rarr;</span>
          </div>
        </button>
      `;
    }).join("");
  };

  const renderNewArrivals = () => {
    const grid = document.getElementById("newArrivalsGrid");
    const items = PRODUCTS.filter((p) => p.isNew).slice(0, 8);
    grid.innerHTML = items.map(renderProductCard).join("");
    observeNewReveals(grid);
  };

  const renderOffers = () => {
    const grid = document.getElementById("offersGrid");
    const items = PRODUCTS.filter((p) => p.isOffer).slice(0, 8);
    grid.innerHTML = items.map(renderProductCard).join("");
    observeNewReveals(grid);
  };

  const renderReviews = () => {
    const grid = document.getElementById("reviewsGrid");
    grid.innerHTML = CUSTOMER_REVIEWS.map(
      (r) => `
      <article class="review-card reveal">
        <div class="review-stars" aria-label="${r.rating} out of 5 stars">${"&#9733;".repeat(r.rating)}</div>
        <p class="review-quote">&ldquo;${r.quote}&rdquo;</p>
        <div class="review-author">
          <strong>${r.name} &mdash; ${r.city}</strong>
          <span>Verified Buyer &middot; ${r.product}</span>
        </div>
      </article>
    `
    ).join("");
  };

  const getFilteredProducts = () => {
    const q = state.search.trim().toLowerCase();
    let list = PRODUCTS.filter((p) => {
      const catOk = state.category === "All" || p.category === state.category;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catOk && searchOk;
    });

    switch (state.sort) {
      case "price-asc":
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case "rating-desc":
        list = [...list].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
        break;
      default:
        break;
    }
    return list;
  };

  const renderCatalog = () => {
    const grid = document.getElementById("catalogGrid");
    const countEl = document.getElementById("catalogCount");
    const emptyEl = document.getElementById("emptyState");
    const bar = document.getElementById("activeFilterBar");
    const barText = document.getElementById("activeFilterText");

    const filtered = getFilteredProducts();
    countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "Piece" : "Pieces"}`;

    const hasFilter = state.category !== "All" || state.search.trim() !== "";
    bar.hidden = !hasFilter;
    if (hasFilter) {
      const parts = [];
      if (state.category !== "All") parts.push(`Category: ${state.category}`);
      if (state.search.trim()) parts.push(`Search: "${state.search.trim()}"`);
      barText.textContent = `Showing ${filtered.length} result${filtered.length === 1 ? "" : "s"} — ${parts.join(" · ")}`;
    }

    if (filtered.length === 0) {
      grid.innerHTML = "";
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
      grid.innerHTML = filtered.map(renderProductCard).join("");
      observeNewReveals(grid);
    }

    document.querySelectorAll("#filterTabs .filter-tab").forEach((tab) => {
      const active = tab.dataset.category === state.category;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
  };

  const syncWishlistIcons = () => {
    document.querySelectorAll("[data-action='wishlist']").forEach((btn) => {
      const active = state.wishlist.includes(btn.dataset.id);
      btn.classList.toggle("active", active);
      btn.setAttribute(
        "aria-label",
        active ? "Remove from wishlist" : "Add to wishlist"
      );
    });
  };

  // =============================================================
  // CART & WISHLIST LOGIC
  // =============================================================
  const calcTotals = () => {
    const subtotal = state.cart.reduce((sum, item) => {
      const p = getProductById(item.id);
      return sum + (p ? p.price * item.qty : 0);
    }, 0);
    const rate = PROMO_CODES[state.promoCode] || 0;
    const discount = Math.round(subtotal * rate);
    const afterDiscount = Math.max(0, subtotal - discount);
    const shipping =
      subtotal === 0 || afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = afterDiscount + shipping;
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    return { subtotal, discount, rate, afterDiscount, shipping, total, count };
  };

  const addToCart = (id, size, qty = 1) => {
    const product = getProductById(id);
    if (!product) return;
    const chosenSize = size || product.sizes[0] || "One Size";
    const existing = state.cart.find((item) => item.id === id && item.size === chosenSize);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({ id, size: chosenSize, qty });
    }
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartUI();
    bumpBadge("cartCount");
    showToast(`Added "${product.name}" (${chosenSize}) to bag`);
  };

  const updateCartQty = (id, size, delta) => {
    const idx = state.cart.findIndex((i) => i.id === id && i.size === size);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartUI();
  };

  const removeFromCart = (id, size) => {
    state.cart = state.cart.filter((i) => !(i.id === id && i.size === size));
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartUI();
  };

  const toggleWishlist = (id) => {
    const product = getProductById(id);
    if (!product) return;
    const exists = state.wishlist.includes(id);
    if (exists) {
      state.wishlist = state.wishlist.filter((x) => x !== id);
      showToast(`Removed from wishlist`);
    } else {
      state.wishlist.push(id);
      showToast(`Saved "${product.name}" to wishlist`);
    }
    saveJSON(STORAGE_KEYS.wishlist, state.wishlist);
    updateWishlistUI();
    syncWishlistIcons();
    bumpBadge("wishlistCount");
  };

  const updateCartUI = () => {
    const { subtotal, discount, rate, afterDiscount, shipping, total, count } = calcTotals();
    document.getElementById("cartCount").textContent = count;
    document.getElementById("cartDrawerCount").textContent = `${count} ${
      count === 1 ? "item" : "items"
    }`;

    const meterText = document.getElementById("shippingText");
    const meterFill = document.getElementById("shippingBarFill");
    if (afterDiscount >= FREE_SHIPPING_THRESHOLD) {
      meterText.innerHTML = "<strong>Unlocked!</strong> You qualify for complimentary express shipping.";
      meterFill.style.width = "100%";
    } else {
      const remain = FREE_SHIPPING_THRESHOLD - afterDiscount;
      meterText.textContent = `Add ${formatINR(remain)} more for complimentary express shipping`;
      meterFill.style.width = `${Math.min(100, (afterDiscount / FREE_SHIPPING_THRESHOLD) * 100)}%`;
    }

    const container = document.getElementById("cartItemsContainer");
    const footer = document.getElementById("cartFooter");

    if (state.cart.length === 0) {
      container.innerHTML = `
        <div class="drawer-empty">
          <strong>Your bag is empty</strong>
          <p>Discover tailored silhouettes, dresses, footwear &amp; accessories.</p>
        </div>
      `;
      footer.hidden = true;
      return;
    }

    footer.hidden = false;
    container.innerHTML = state.cart
      .map((item) => {
        const p = getProductById(item.id);
        if (!p) return "";
        return `
        <div class="drawer-item">
          <img src="${p.image}" alt="${p.name}" style="object-position: ${p.imgPos || "center center"};" />
          <div class="drawer-item-info">
            <h4 class="drawer-item-title">${p.name}</h4>
            <p class="drawer-item-meta">${p.category} &middot; Size: ${item.size}</p>
            <button class="item-remove-btn" data-cart-remove="${p.id}" data-size="${item.size}" type="button">Remove</button>
            <div class="drawer-item-bottom">
              <div class="qty-stepper">
                <button type="button" data-cart-qty="${p.id}" data-size="${item.size}" data-delta="-1" aria-label="Decrease quantity">&minus;</button>
                <span>${item.qty}</span>
                <button type="button" data-cart-qty="${p.id}" data-size="${item.size}" data-delta="1" aria-label="Increase quantity">+</button>
              </div>
              <span class="drawer-item-price">${formatINR(p.price * item.qty)}</span>
            </div>
          </div>
        </div>
      `;
      })
      .join("");

    document.getElementById("cartSubtotal").textContent = formatINR(subtotal);
    const discountRow = document.getElementById("discountRow");
    discountRow.hidden = discount <= 0;
    if (discount > 0) {
      discountRow.querySelector("span:first-child").textContent = `Promo (${state.promoCode}, ${Math.round(
        rate * 100
      )}%)`;
      document.getElementById("cartDiscount").textContent = `-${formatINR(discount)}`;
    }
    document.getElementById("cartShipping").textContent = shipping === 0 ? "Free" : formatINR(shipping);
    document.getElementById("cartTotal").textContent = formatINR(total);
  };

  const updateWishlistUI = () => {
    const count = state.wishlist.length;
    document.getElementById("wishlistCount").textContent = count;
    document.getElementById("wishlistDrawerCount").textContent = `${count} ${
      count === 1 ? "item" : "items"
    }`;

    const container = document.getElementById("wishlistItemsContainer");
    if (count === 0) {
      container.innerHTML = `
        <div class="drawer-empty">
          <strong>Nothing saved yet</strong>
          <p>Tap the heart icon on any piece to curate your personal wishlist.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = state.wishlist
      .map((id) => {
        const p = getProductById(id);
        if (!p) return "";
        return `
        <div class="drawer-item">
          <img src="${p.image}" alt="${p.name}" style="object-position: ${p.imgPos || "center center"};" />
          <div class="drawer-item-info">
            <h4 class="drawer-item-title">${p.name}</h4>
            <p class="drawer-item-meta">${p.category} &middot; ${formatINR(p.price)}</p>
            <div class="wishlist-actions-row">
              <button class="btn btn-primary btn-sm" type="button" data-wish-move="${p.id}">Move to Bag</button>
              <button class="item-remove-btn" type="button" data-wish-remove="${p.id}" style="margin:0;">Remove</button>
            </div>
          </div>
        </div>
      `;
      })
      .join("");
  };

  // =============================================================
  // OVERLAYS (DRAWERS & MODALS)
  // =============================================================
  const backdrop = document.getElementById("backdrop");
  const allOverlays = () => [
    document.getElementById("cartDrawer"),
    document.getElementById("wishlistDrawer"),
    document.getElementById("mobileNavDrawer"),
    document.getElementById("quickViewModal"),
    document.getElementById("checkoutModal")
  ];

  const closeAllOverlays = () => {
    allOverlays().forEach((el) => {
      el.classList.remove("open");
      el.setAttribute("aria-hidden", "true");
    });
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
  };

  const openOverlay = (el) => {
    closeAllOverlays();
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
  };

  // =============================================================
  // PRODUCT QUICK VIEW
  // =============================================================
  const openQuickView = (id) => {
    const p = getProductById(id);
    if (!p) return;
    state.activeProduct = p;
    state.selectedSize = p.sizes[0] || "One Size";

    const wishlisted = state.wishlist.includes(p.id);
    const discountPct = p.originalPrice
      ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)
      : 0;

    const qvContent = document.getElementById("qvContent");
    qvContent.innerHTML = `
      <div class="qv-media">
        <img src="${p.image}" alt="${p.name}" style="object-position: ${p.imgPos || "center center"};" />
      </div>
      <div class="qv-body">
        <p class="eyebrow">${p.category}</p>
        <h2 id="qvTitle" class="qv-title">${p.name}</h2>
        <div class="qv-rating-row">
          <span class="star-glyph">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
          <span><strong>${p.rating.toFixed(1)}</strong> (${p.reviews} reviews)</span>
        </div>
        <div class="qv-price-row">
          <span class="price-current">${formatINR(p.price)}</span>
          ${p.originalPrice ? `<span class="price-original">${formatINR(p.originalPrice)}</span>` : ""}
          ${discountPct > 0 ? `<span class="badge-pill sale">Save ${discountPct}%</span>` : ""}
        </div>
        <p class="qv-desc">${p.description}</p>
        <div class="qv-color">
          <span class="color-swatch" style="background:${p.colorHex};"></span>
          <span>Finish: <strong>${p.color}</strong></span>
        </div>
        <div>
          <p class="field-label">Select Size</p>
          <div class="size-pills" id="qvSizePills">
            ${p.sizes
              .map(
                (sz, idx) =>
                  `<button type="button" class="size-pill ${idx === 0 ? "active" : ""}" data-size="${sz}">${sz}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="qv-actions">
          <button type="button" class="btn btn-primary" id="qvAddBtn">Add to Bag &mdash; ${formatINR(p.price)}</button>
          <button type="button" class="qv-wish-btn ${wishlisted ? "active" : ""}" data-action="wishlist" data-id="${p.id}" aria-label="Toggle wishlist">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
        </div>
      </div>
    `;

    qvContent.querySelector("#qvSizePills").addEventListener("click", (e) => {
      const btn = e.target.closest(".size-pill");
      if (!btn) return;
      state.selectedSize = btn.dataset.size;
      qvContent.querySelectorAll(".size-pill").forEach((b) => b.classList.toggle("active", b === btn));
    });

    qvContent.querySelector("#qvAddBtn").addEventListener("click", () => {
      addToCart(p.id, state.selectedSize, 1);
      openOverlay(document.getElementById("cartDrawer"));
    });

    openOverlay(document.getElementById("quickViewModal"));
  };

  // =============================================================
  // DEMO CHECKOUT
  // =============================================================
  const openCheckout = () => {
    if (state.cart.length === 0) {
      showToast("Your shopping bag is empty");
      return;
    }
    const { subtotal, discount, shipping, total, count } = calcTotals();
    document.getElementById("checkoutContent").hidden = false;
    document.getElementById("checkoutSuccess").hidden = true;
    document.getElementById("checkoutError").hidden = true;
    document.getElementById("checkoutSummary").innerHTML = `
      <div class="total-row"><span>Items (${count})</span><span>${formatINR(subtotal)}</span></div>
      ${discount > 0 ? `<div class="total-row discount-row"><span>Promo (${state.promoCode})</span><span>-${formatINR(discount)}</span></div>` : ""}
      <div class="total-row"><span>Shipping</span><span>${shipping === 0 ? "Free" : formatINR(shipping)}</span></div>
      <div class="total-row grand-total"><span>Demo Payable Total</span><span>${formatINR(total)}</span></div>
    `;
    openOverlay(document.getElementById("checkoutModal"));
  };

  // =============================================================
  // EVENT WIRING
  // =============================================================
  const bindEvents = () => {
    // Scroll header shadow + Back to top
    const header = document.getElementById("siteHeader");
    const backTop = document.getElementById("backToTopBtn");
    window.addEventListener(
      "scroll",
      () => {
        const y = window.scrollY;
        header.classList.toggle("scrolled", y > 24);
        backTop.classList.toggle("show", y > 520);
      },
      { passive: true }
    );
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

    // Search dropdown
    const searchDrop = document.getElementById("searchDropdown");
    const globalInput = document.getElementById("globalSearchInput");
    const inlineInput = document.getElementById("catalogSearchInput");

    const syncSearch = (val) => {
      state.search = val;
      if (globalInput.value !== val) globalInput.value = val;
      if (inlineInput.value !== val) inlineInput.value = val;
      renderCatalog();
    };

    document.getElementById("searchToggleBtn").addEventListener("click", () => {
      const open = searchDrop.classList.toggle("open");
      searchDrop.setAttribute("aria-hidden", String(!open));
      if (open) setTimeout(() => globalInput.focus(), 120);
    });
    document.getElementById("searchCloseBtn").addEventListener("click", () => {
      searchDrop.classList.remove("open");
      searchDrop.setAttribute("aria-hidden", "true");
    });
    document.getElementById("searchClearBtn").addEventListener("click", () => {
      syncSearch("");
      globalInput.focus();
    });
    globalInput.addEventListener("input", (e) => {
      syncSearch(e.target.value);
    });
    globalInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        searchDrop.classList.remove("open");
        document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
      }
    });
    inlineInput.addEventListener("input", (e) => syncSearch(e.target.value));

    // Category filter tabs & sort
    document.getElementById("filterTabs").addEventListener("click", (e) => {
      const tab = e.target.closest(".filter-tab");
      if (!tab) return;
      state.category = tab.dataset.category;
      renderCatalog();
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });

    const resetAllFilters = () => {
      state.category = "All";
      state.sort = "featured";
      document.getElementById("sortSelect").value = "featured";
      syncSearch("");
    };
    document.getElementById("resetFiltersBtn").addEventListener("click", resetAllFilters);
    document.getElementById("emptyResetBtn").addEventListener("click", resetAllFilters);
    document.getElementById("viewAllNewBtn").addEventListener("click", () => {
      resetAllFilters();
      document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
    });

    // Global delegated clicks (cards, category jumps, wishlist/cart actions)
    document.addEventListener("click", (e) => {
      const jump = e.target.closest("[data-cat-jump]");
      if (jump) {
        e.preventDefault();
        state.category = jump.dataset.catJump;
        closeAllOverlays();
        renderCatalog();
        document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
        return;
      }

      const wishBtn = e.target.closest("[data-action='wishlist']");
      if (wishBtn) {
        e.stopPropagation();
        toggleWishlist(wishBtn.dataset.id);
        return;
      }

      const addBtn = e.target.closest("[data-action='add']");
      if (addBtn) {
        e.stopPropagation();
        const p = getProductById(addBtn.dataset.id);
        if (p) addToCart(p.id, p.sizes[0], 1);
        return;
      }

      const qvBtn = e.target.closest("[data-action='quickview']");
      if (qvBtn) {
        e.stopPropagation();
        openQuickView(qvBtn.dataset.id);
        return;
      }

      const qtyBtn = e.target.closest("[data-cart-qty]");
      if (qtyBtn) {
        updateCartQty(qtyBtn.dataset.cartQty, qtyBtn.dataset.size, Number(qtyBtn.dataset.delta));
        return;
      }

      const remBtn = e.target.closest("[data-cart-remove]");
      if (remBtn) {
        removeFromCart(remBtn.dataset.cartRemove, remBtn.dataset.size);
        return;
      }

      const wishMove = e.target.closest("[data-wish-move]");
      if (wishMove) {
        const id = wishMove.dataset.wishMove;
        const p = getProductById(id);
        if (p) {
          addToCart(id, p.sizes[0], 1);
          state.wishlist = state.wishlist.filter((x) => x !== id);
          saveJSON(STORAGE_KEYS.wishlist, state.wishlist);
          updateWishlistUI();
          syncWishlistIcons();
        }
        return;
      }

      const wishRem = e.target.closest("[data-wish-remove]");
      if (wishRem) {
        toggleWishlist(wishRem.dataset.wishRemove);
      }
    });

    // Drawers & Modals triggers
    document.getElementById("cartOpenBtn").addEventListener("click", () => {
      openOverlay(document.getElementById("cartDrawer"));
    });
    document.getElementById("cartCloseBtn").addEventListener("click", closeAllOverlays);

    document.getElementById("wishlistOpenBtn").addEventListener("click", () => {
      openOverlay(document.getElementById("wishlistDrawer"));
    });
    document.getElementById("wishlistCloseBtn").addEventListener("click", closeAllOverlays);

    document.getElementById("mobileMenuBtn").addEventListener("click", () => {
      openOverlay(document.getElementById("mobileNavDrawer"));
    });
    document.getElementById("mobileNavCloseBtn").addEventListener("click", closeAllOverlays);
    document.querySelectorAll(".mobile-nav-links a").forEach((link) => {
      link.addEventListener("click", closeAllOverlays);
    });

    document.getElementById("qvCloseBtn").addEventListener("click", closeAllOverlays);
    document.getElementById("checkoutCloseBtn").addEventListener("click", closeAllOverlays);
    document.getElementById("checkoutBtn").addEventListener("click", openCheckout);
    document.getElementById("continueShoppingBtn").addEventListener("click", closeAllOverlays);
    backdrop.addEventListener("click", closeAllOverlays);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllOverlays();
    });

    // Promo code apply inside cart
    const promoInput = document.getElementById("promoInput");
    const promoFeedback = document.getElementById("promoFeedback");
    if (state.promoCode) promoInput.value = state.promoCode;
    document.getElementById("applyPromoBtn").addEventListener("click", () => {
      const code = promoInput.value.trim().toUpperCase();
      if (!code) {
        state.promoCode = "";
        saveJSON(STORAGE_KEYS.promo, "");
        promoFeedback.textContent = "Promo code cleared.";
        promoFeedback.className = "promo-feedback";
        updateCartUI();
        return;
      }
      if (PROMO_CODES[code]) {
        state.promoCode = code;
        saveJSON(STORAGE_KEYS.promo, code);
        promoFeedback.textContent = `${code} applied — ${Math.round(PROMO_CODES[code] * 100)}% off your demo bag!`;
        promoFeedback.className = "promo-feedback ok";
        updateCartUI();
        showToast(`Promo code ${code} applied`);
      } else {
        promoFeedback.textContent = "Invalid code. Try AAYUSH20 or WELCOME10.";
        promoFeedback.className = "promo-feedback err";
      }
    });

    // Copy promo code from Offers banner
    document.getElementById("copyPromoBtn").addEventListener("click", async (e) => {
      const code = e.currentTarget.dataset.code;
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        // Fallback ignore
      }
      promoInput.value = code;
      state.promoCode = code;
      saveJSON(STORAGE_KEYS.promo, code);
      updateCartUI();
      showToast(`Code ${code} copied & applied to your demo bag`);
    });

    // Checkout payment tabs & submit
    document.getElementById("payTabs").addEventListener("click", (e) => {
      const tab = e.target.closest(".pay-tab");
      if (!tab) return;
      document.querySelectorAll(".pay-tab").forEach((t) => t.classList.toggle("active", t === tab));
      const m = tab.dataset.method;
      document.getElementById("payPanelCard").hidden = m !== "card";
      document.getElementById("payPanelUpi").hidden = m !== "upi";
      document.getElementById("payPanelCod").hidden = m !== "cod";
    });

    document.getElementById("checkoutForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const errEl = document.getElementById("checkoutError");
      const name = document.getElementById("coName").value.trim();
      const email = document.getElementById("coEmail").value.trim();
      const phone = document.getElementById("coPhone").value.trim();
      const city = document.getElementById("coCity").value.trim();
      const address = document.getElementById("coAddress").value.trim();

      if (!name || !email || !email.includes("@") || !phone || !city || !address) {
        errEl.textContent = "Please fill in all shipping fields with a valid email address.";
        errEl.hidden = false;
        return;
      }
      errEl.hidden = true;

      const btn = document.getElementById("placeOrderBtn");
      btn.disabled = true;
      btn.textContent = "Simulating Payment...";

      setTimeout(() => {
        const orderId = "#AF-" + Math.floor(100000 + Math.random() * 900000);
        document.getElementById("confirmedOrderId").textContent = orderId;
        state.cart = [];
        state.promoCode = "";
        saveJSON(STORAGE_KEYS.cart, []);
        saveJSON(STORAGE_KEYS.promo, "");
        promoInput.value = "";
        promoFeedback.textContent = "";
        updateCartUI();

        document.getElementById("checkoutContent").hidden = true;
        document.getElementById("checkoutSuccess").hidden = false;
        btn.disabled = false;
        btn.textContent = "Place Demo Order";
        showToast(`Demo order ${orderId} confirmed`);
      }, 650);
    });

    // Newsletter subscription
    document.getElementById("newsletterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("newsletterEmail").value.trim();
      const msg = document.getElementById("newsletterMsg");
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        msg.textContent = "Please enter a valid email address.";
        msg.className = "newsletter-note err";
        return;
      }
      msg.textContent = "Welcome to Aayush Fashion! Use demo code WELCOME10 for 10% off.";
      msg.className = "newsletter-note ok";
      e.target.reset();
      showToast("Subscribed to the Aayush Journal");
    });
  };

  // =============================================================
  // INIT
  // =============================================================
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initReveal();
    renderHero();
    renderCategories();
    renderNewArrivals();
    renderCatalog();
    renderOffers();
    renderReviews();
    updateCartUI();
    updateWishlistUI();
    bindEvents();
    // Observe elements added synchronously during init
    document.querySelectorAll(".reveal").forEach((el) => {
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add("visible");
    });
  });
})();
