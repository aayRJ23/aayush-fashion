// Aayush Fashion — Animated Demo Stylist Chatbot
(() => {
  "use strict";

  const widget = document.getElementById("chatbotWidget");
  const fab = document.getElementById("chatbotFab");
  const win = document.getElementById("chatbotWindow");
  const teaser = document.getElementById("chatbotTeaser");
  const messagesEl = document.getElementById("chatbotMessages");
  const form = document.getElementById("chatbotForm");
  const input = document.getElementById("chatbotInput");
  const chipsEl = document.getElementById("chatbotChips");
  const closeBtn = document.getElementById("chatbotCloseBtn");
  const clearBtn = document.getElementById("chatbotClearBtn");

  if (!widget || !fab || !win || !messagesEl) return;

  let isOpen = false;
  let hasGreeted = false;
  let teaserTimer = null;

  const formatPrice = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

  const getTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const escapeHTML = (str) =>
    String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));

  const scrollToBottom = () => {
    messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" });
  };

  const appendMessage = (sender, html, extras = "") => {
    const row = document.createElement("div");
    row.className = `chat-msg ${sender}`;
    row.innerHTML = `
      <div class="chat-bubble">${html}${extras}</div>
      <span class="chat-time">${getTime()}</span>
    `;
    messagesEl.appendChild(row);
    scrollToBottom();
  };

  const showTyping = () => {
    removeTyping();
    const typing = document.createElement("div");
    typing.className = "chat-msg bot typing-row";
    typing.id = "chatTypingRow";
    typing.innerHTML = `
      <div class="chat-bubble typing-bubble" aria-label="Typing">
        <span></span><span></span><span></span>
      </div>
    `;
    messagesEl.appendChild(typing);
    scrollToBottom();
  };

  const removeTyping = () => {
    const el = document.getElementById("chatTypingRow");
    if (el) el.remove();
  };

  const buildMiniProducts = (list) => {
    if (!list || !list.length) return "";
    return `
      <div class="chat-products">
        ${list
          .map(
            (p) => `
          <button class="chat-product-card" type="button" data-chat-quickview="${p.id}">
            <img src="${p.image}" alt="${escapeHTML(p.name)}" style="object-position:${p.imgPos || "center center"};" />
            <div class="chat-product-meta">
              <strong>${escapeHTML(p.name)}</strong>
              <span>${formatPrice(p.price)} &middot; &#9733; ${p.rating.toFixed(1)}</span>
            </div>
            <span class="chat-product-arrow">&rsaquo;</span>
          </button>
        `
          )
          .join("")}
      </div>
    `;
  };

  const buildCategoryPick = (catName, intro) => {
    const items = (typeof PRODUCTS !== "undefined" ? PRODUCTS : [])
      .filter((p) => p.category === catName)
      .slice(0, 3);
    const extras =
      buildMiniProducts(items) +
      `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-cat="${catName}">Browse All ${catName}</button></div>`;
    return { html: intro, extras };
  };

  const getBotReply = (rawText) => {
    const q = rawText.toLowerCase().trim();

    // Greetings
    if (/^(hi|hello|hey|namaste|hii+|yo|hola|good\s*(morning|afternoon|evening))\b/.test(q)) {
      return {
        html: "Namaste! Welcome to <strong>Aayush Fashion</strong>. Main aapka demo stylist hoon — outfit ideas, offers, size guide, ya shopping bag mein kuch help chahiye?",
        extras: `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-prompt="Show best offers">View Offers</button><button type="button" class="chat-action-btn secondary" data-chat-prompt="Women dresses">Trending Picks</button></div>`
      };
    }

    // Offers / promo code
    if (/(offer|sale|discount|promo|coupon|code|deal|sasta|aayush20|welcome10)/.test(q)) {
      return {
        html: "Abhi <strong>2 demo promo codes</strong> live hain:<br>&bull; <strong>AAYUSH20</strong> &mdash; 20% off your bag<br>&bull; <strong>WELCOME10</strong> &mdash; 10% off first demo order",
        extras: `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-promo="AAYUSH20">Apply AAYUSH20</button><button type="button" class="chat-action-btn secondary" data-chat-promo="WELCOME10">Apply WELCOME10</button></div>`
      };
    }

    // Men
    if (/\b(men|mens|man|blazer|shirt|jacket|jeans|boys?\s*blazer|suit)\b/.test(q)) {
      return buildCategoryPick(
        "Men",
        "Men's collection ke yeh top-rated pieces zaroor dekho:"
      );
    }

    // Women
    if (/\b(women|womens|woman|lady|ladies|dress|gown|coat|poncho|girlfriend|wife)\b/.test(q)) {
      return buildCategoryPick(
        "Women",
        "Women's edit ke sabse loved pieces ye rahe:"
      );
    }

    // Kids
    if (/\b(kid|kids|child|children|baby|toddler|bacha|bacche|frock|romper)\b/.test(q)) {
      return buildCategoryPick(
        "Kids",
        "Kids' couture ke cute & soft picks dekho:"
      );
    }

    // Footwear
    if (/\b(shoe|shoes|sneaker|sneakers|boot|boots|heel|heels|footwear|runner|oxford|joota|joote)\b/.test(q)) {
      return buildCategoryPick(
        "Footwear",
        "Comfort + luxury crafting ke best footwear picks:"
      );
    }

    // Accessories
    if (/\b(bag|handbag|tote|watch|sunglass|sunglasses|belt|necklace|jewel|accessor)/.test(q)) {
      return buildCategoryPick(
        "Accessories",
        "Har outfit ko elevate karne wale curated accessories:"
      );
    }

    // Shipping / Delivery / Returns
    if (/(ship|shipping|deliver|delivery|return|exchange|refund|free)/.test(q)) {
      return {
        html: "<strong>Shipping &amp; Returns (Demo Policy):</strong><br>&bull; Orders over <strong>&#8377;2,999</strong> par <em>free express delivery</em><br>&bull; Standard shipping: &#8377;149<br>&bull; 14-day complimentary exchange &amp; returns"
      };
    }

    // Size guide
    if (/(size|fit|measurement|chart|medium|large|small|xl)/.test(q)) {
      return {
        html: "<strong>Quick Fit Guide:</strong><br>&bull; Apparel: XS (34\") &middot; S (36-38\") &middot; M (39-40\") &middot; L (41-42\") &middot; XL (43-45\")<br>&bull; Relaxed look ke liye ek size up choose karein. Quick View mein har item ke available sizes mil jayenge!"
      };
    }

    // Cart / Bag / Wishlist
    if (/(cart|bag|wishlist|saved|checkout|pay|payment|upi|card)/.test(q)) {
      const countEl = document.getElementById("cartCount");
      const wishEl = document.getElementById("wishlistCount");
      const c = countEl ? countEl.textContent : "0";
      const w = wishEl ? wishEl.textContent : "0";
      return {
        html: `Abhi aapke bag mein <strong>${c} item(s)</strong> aur wishlist mein <strong>${w} saved</strong> hain. Payment bilkul <strong>demo</strong> hai &mdash; koi real charge nahi hota.`,
        extras: `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-open="cartOpenBtn">Open Bag</button><button type="button" class="chat-action-btn secondary" data-chat-open="wishlistOpenBtn">View Wishlist</button></div>`
      };
    }

    // Track Order / Order ID
    if (/(track|order|status|#af|af-)/.test(q)) {
      const idMatch = rawText.match(/#?AF-\d{4,6}/i);
      const fakeId = idMatch ? idMatch[0].toUpperCase() : "#AF-854210";
      return {
        html: `<strong>Demo Tracking (${escapeHTML(fakeId)}):</strong><br>&#10003; Order Placed<br>&#10003; Quality Checked at Bandra Atelier<br>&#9679; Out for Dispatch <em>(Simulated status)</em><br><span class="chat-muted">Tip: Real tracking is disabled in demo mode.</span>`
      };
    }

    // Dark mode toggle via chat
    if (/(dark|light|theme|night)/.test(q)) {
      return {
        html: "Theme switch karna hai? Ek click mein dark ya light mode toggle karo:",
        extras: `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-open="themeToggleBtn">Toggle Theme</button></div>`
      };
    }

    // Thanks / bye
    if (/(thank|thanks|shukriya|dhanyawad|awesome|mast|nice|cool|bye)/.test(q)) {
      return {
        html: "Bahut shukriya! Kuch aur explore karna ho ya styling suggestion chahiye, main yahin hoon. Happy shopping at <strong>Aayush Fashion</strong>!"
      };
    }

    // Fallback search inside catalog
    if (typeof PRODUCTS !== "undefined") {
      const terms = q.split(/\s+/).filter((t) => t.length >= 3);
      const matches = PRODUCTS.filter((p) => {
        const hay = `${p.name} ${p.category} ${p.color} ${p.description}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      }).slice(0, 3);
      if (matches.length) {
        return {
          html: `Aapke search ke liye mujhe yeh stylish options mile:`,
          extras: buildMiniProducts(matches)
        };
      }
    }

    return {
      html: "Main demo stylist hoon — yeh poochh kar try karo:<br>&bull; <em>\"Show best offers\"</em><br>&bull; <em>\"Men / Women / Kids outfits\"</em><br>&bull; <em>\"Shipping &amp; returns\"</em> ya <em>\"Size guide\"</em>",
      extras: `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-prompt="Show best offers">Offers</button><button type="button" class="chat-action-btn secondary" data-chat-prompt="Women dresses">Women</button><button type="button" class="chat-action-btn secondary" data-chat-prompt="Footwear">Footwear</button></div>`
    };
  };

  const botRespond = (userText) => {
    appendMessage("user", escapeHTML(userText));
    showTyping();
    const delay = 520 + Math.min(userText.length * 10, 340);
    setTimeout(() => {
      removeTyping();
      const { html, extras } = getBotReply(userText);
      appendMessage("bot", html, extras || "");
    }, delay);
  };

  const seedGreeting = () => {
    if (hasGreeted) return;
    hasGreeted = true;
    messagesEl.innerHTML = "";
    appendMessage(
      "bot",
      "Hello! Main <strong>Aayush Stylist</strong> hoon (demo assistant). Aaj kya explore karna hai — <em>Men, Women, Kids, Footwear, ya Offers</em>?",
      `<div class="chat-inline-actions"><button type="button" class="chat-action-btn" data-chat-promo="AAYUSH20">Apply 20% Code</button><button type="button" class="chat-action-btn secondary" data-chat-prompt="New arrivals">New Arrivals</button></div>`
    );
  };

  const setOpen = (next) => {
    isOpen = next;
    widget.classList.toggle("open", isOpen);
    win.classList.toggle("open", isOpen);
    win.setAttribute("aria-hidden", String(!isOpen));
    fab.setAttribute("aria-expanded", String(isOpen));
    if (teaser) teaser.classList.remove("show");
    if (isOpen) {
      seedGreeting();
      setTimeout(() => input.focus(), 220);
    }
  };

  // Toggle handlers
  fab.addEventListener("click", () => setOpen(!isOpen));
  closeBtn.addEventListener("click", () => setOpen(false));
  if (teaser) teaser.addEventListener("click", () => setOpen(true));

  clearBtn.addEventListener("click", () => {
    hasGreeted = false;
    seedGreeting();
  });

  // Escape closes chatbot if open
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) setOpen(false);
  });

  // Message submit
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) return;
    input.value = "";
    if (!isOpen) setOpen(true);
    botRespond(val);
  });

  // Quick chips
  chipsEl.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-prompt]");
    if (!chip) return;
    botRespond(chip.dataset.prompt);
  });

  // Rich action buttons inside messages
  messagesEl.addEventListener("click", (e) => {
    const promptBtn = e.target.closest("[data-chat-prompt]");
    if (promptBtn) {
      botRespond(promptBtn.dataset.chatPrompt);
      return;
    }

    const qvBtn = e.target.closest("[data-chat-quickview]");
    if (qvBtn) {
      const id = qvBtn.dataset.chatQuickview;
      const cardTrigger = document.querySelector(`[data-action="quickview"][data-id="${id}"]`);
      if (cardTrigger) {
        setOpen(false);
        cardTrigger.click();
      }
      return;
    }

    const catBtn = e.target.closest("[data-chat-cat]");
    if (catBtn) {
      const cat = catBtn.dataset.chatCat;
      const tab = document.querySelector(`.filter-tab[data-category="${cat}"]`);
      setOpen(false);
      if (tab) {
        tab.click();
        document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
      }
      return;
    }

    const promoBtn = e.target.closest("[data-chat-promo]");
    if (promoBtn) {
      const code = promoBtn.dataset.chatPromo;
      const promoInput = document.getElementById("promoInput");
      const applyBtn = document.getElementById("applyPromoBtn");
      if (promoInput && applyBtn) {
        promoInput.value = code;
        applyBtn.click();
      }
      appendMessage(
        "bot",
        `Promo code <strong>${escapeHTML(code)}</strong> aapke demo bag mein apply kar diya hai! Checkout ke time discount dikh jayega.`
      );
      return;
    }

    const openBtn = e.target.closest("[data-chat-open]");
    if (openBtn) {
      const target = document.getElementById(openBtn.dataset.chatOpen);
      if (target) {
        if (openBtn.dataset.chatOpen !== "themeToggleBtn") setOpen(false);
        target.click();
      }
    }
  });

  // Gentle teaser popup after 2.8s (only if user hasn't opened chat yet)
  teaserTimer = setTimeout(() => {
    if (!isOpen && teaser) {
      teaser.classList.add("show");
      setTimeout(() => teaser.classList.remove("show"), 9000);
    }
  }, 2800);

  widget.addEventListener("mouseenter", () => {
    clearTimeout(teaserTimer);
  });
})();
