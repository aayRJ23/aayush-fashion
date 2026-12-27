// Unified AI Service — Gemini API (Function Calling + Vision) with deterministic local fallback engine

const GEMINI_API_KEY = () => String(process.env.GEMINI_API_KEY || "").trim();
const GEMINI_MODEL = () => String(process.env.GEMINI_MODEL || "gemini-3.5-flash").trim();
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash"
];

const SYNONYM_MAP = {
  shaadi: ["wedding", "festive", "royal", "silk", "blazer", "gold", "ethnic", "dress", "heel"],
  wedding: ["shaadi", "festive", "blazer", "silk", "dress", "heels", "gold", "luxury", "formal"],
  party: ["evening", "blazer", "black", "gold", "heels", "dress", "leather", "jacket", "statement"],
  office: ["formal", "blazer", "shirt", "tailored", "classic", "watch", "loafer", "trouser", "minimal"],
  formal: ["office", "blazer", "shirt", "tailored", "classic", "oxford", "watch", "leather"],
  casual: ["denim", "tee", "sneaker", "everyday", "cotton", "relaxed", "summer", "hoodie"],
  summer: ["linen", "floral", "cotton", "light", "breezy", "white", "dress", "shirt", "sandal"],
  winter: ["jacket", "leather", "blazer", "coat", "boot", "warm", "dark", "layer"],
  gym: ["sneaker", "runner", "white", "sport", "casual"],
  college: ["denim", "sneaker", "casual", "hoodie", "tee", "watch", "backpack"],
  date: ["floral", "black", "blazer", "heels", "perfume", "necklace", "watch", "dress"],
  gift: ["watch", "necklace", "handbag", "accessory", "gold", "premium", "leather"],
  black: ["obsidian", "noir", "midnight", "charcoal", "onyx", "dark"],
  white: ["ivory", "alabaster", "cream", "pearl", "snow", "minimal"],
  gold: ["champagne", "brass", "amber", "warm", "metallic"],
  brown: ["cognac", "tan", "camel", "espresso", "leather", "mocha"],
  blue: ["navy", "indigo", "cobalt", "denim", "slate", "sky"],
  shoes: ["footwear", "sneaker", "boot", "heel", "loafer"],
  shoe: ["footwear", "sneaker", "boot", "heel", "loafer"],
  joota: ["footwear", "sneaker", "boot", "heel", "loafer"],
  kapde: ["men", "women", "shirt", "dress", "blazer", "jacket"],
  bag: ["handbag", "tote", "satchel", "accessories"],
  jewellery: ["necklace", "gold", "accessories", "jewelry"],
  kids: ["kid", "child", "boy", "girl", "junior"]
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "show", "me", "give", "want", "need", "find", "looking",
  "bhai", "mujhe", "kuch", "batao", "dikhao", "hai", "ka", "ki", "ke", "mein", "under",
  "below", "less", "than", "rs", "inr", "please", "best", "top", "good", "nice", "some",
  "a", "an", "in", "on", "to", "of", "is", "are", "this", "that", "can", "you"
]);

function extractBudget(text) {
  const clean = String(text || "").toLowerCase().replace(/,/g, "");
  const match = clean.match(/(?:under|below|within|budget|max|upto|up to|less than|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(k)?/i)
    || clean.match(/(?:₹|rs\.?)\s*(\d+(?:\.\d+)?)\s*(k)?\s*(?:ke\s*andar|under|tak|max)/i)
    || clean.match(/(\d+(?:\.\d+)?)\s*(k)?\s*(?:ke\s*andar|tak|budget)/i);
  if (!match) return null;
  let val = Number(match[1]);
  if (match[2] === "k" || val < 100) {
    if (match[2] === "k") val *= 1000;
  }
  return val >= 200 ? Math.round(val) : null;
}

function detectCategoryIntent(text) {
  const q = String(text || "").toLowerCase();
  if (/\b(women|woman|girl|ladki|dress|floral|heels|handbag|ladies)\b/.test(q)) return "Women";
  if (/\b(kid|kids|child|children|bacch|boy|junior)\b/.test(q)) return "Kids";
  if (/\b(shoe|shoes|sneaker|sneakers|boot|boots|heel|heels|footwear|joota|loafer)\b/.test(q)) return "Footwear";
  if (/\b(watch|necklace|bag|handbag|sunglass|belt|accessor|jewel|chain)\b/.test(q)) return "Accessories";
  if (/\b(men|man|mens|ladka|blazer|jacket|shirt|denim|him)\b/.test(q)) return "Men";
  return null;
}

function tokenizeQuery(text) {
  const raw = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const expanded = new Set(raw);
  for (const tok of raw) {
    const syns = SYNONYM_MAP[tok];
    if (syns) syns.forEach((s) => expanded.add(s));
  }
  return { raw, expanded: Array.from(expanded) };
}

function semanticSearchProducts(products, query, options = {}) {
  const budget = options.maxPrice ?? extractBudget(query);
  const categoryHint = options.category || detectCategoryIntent(query);
  const { raw, expanded } = tokenizeQuery(query);

  const scored = (products || []).map((p) => {
    const haystack = [
      p.name,
      p.category,
      p.color,
      p.badge || "",
      p.description || "",
      p.isNew ? "new arrival latest trending" : "",
      p.isOffer ? "offer sale discount deal markdown" : ""
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    const matchedTerms = [];

    for (const tok of raw) {
      if (haystack.includes(tok)) {
        score += 5;
        matchedTerms.push(tok);
      }
      if (p.name.toLowerCase().includes(tok)) score += 4;
      if (p.color.toLowerCase().includes(tok)) score += 3;
    }
    for (const syn of expanded) {
      if (!raw.includes(syn) && haystack.includes(syn)) {
        score += 2.2;
        if (matchedTerms.length < 4) matchedTerms.push(syn);
      }
    }
    if (categoryHint && p.category === categoryHint) score += 4;
    if (budget !== null) {
      if (p.price <= budget) score += 3.5;
      else score -= 6;
    }
    if (/\b(offer|sale|discount|deal|cheap|sasta)\b/i.test(query) && p.isOffer) score += 5;
    if (/\b(new|latest|trending|fresh)\b/i.test(query) && p.isNew) score += 4;

    // Tiny quality tie-breaker
    score += Number(p.rating || 4.5) * 0.35;

    return { product: p, score: Number(score.toFixed(2)), matchedTerms: [...new Set(matchedTerms)] };
  });

  const maxScore = Math.max(1, ...scored.map((s) => s.score));
  const filtered = scored
    .filter((s) => (expanded.length === 0 && budget === null ? true : s.score > 2.0))
    .filter((s) => (budget !== null ? s.product.price <= budget * 1.15 : true))
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit || 12)
    .map((s) => ({
      ...s.product,
      matchScore: Math.min(99, Math.max(45, Math.round((s.score / maxScore) * 98))),
      matchedTerms: s.matchedTerms
    }));

  return {
    query,
    inferredBudget: budget,
    inferredCategory: categoryHint,
    expandedTerms: expanded.slice(0, 10),
    results: filtered
  };
}

// =============================================================
// AI OUTFIT BUILDER ("COMPLETE THE LOOK")
// =============================================================
function buildOutfitFromCatalog(anchor, catalog, budget = null) {
  if (!anchor) return null;
  const others = (catalog || []).filter((p) => p.id !== anchor.id && (p.stock ?? 1) > 0);
  const targetCategories =
    anchor.category === "Footwear"
      ? [anchor.name.toLowerCase().includes("heel") ? "Women" : "Men", "Accessories"]
      : anchor.category === "Accessories"
      ? ["Men", "Footwear"]
      : ["Footwear", "Accessories"];

  const anchorColor = String(anchor.color || "").toLowerCase();
  const isNeutral = (c) => /black|white|ivory|obsidian|gold|champagne|cognac|tan|navy|beige|brown|grey|silver/.test(c);

  const pickBest = (cat) => {
    const pool = others.filter((p) => p.category === cat);
    if (!pool.length) return null;
    const ranked = pool
      .map((p) => {
        const pc = String(p.color || "").toLowerCase();
        let score = Number(p.rating || 4.5);
        if (pc === anchorColor) score += 2.5;
        else if (isNeutral(pc)) score += 2.0;
        if (p.isOffer) score += 0.7;
        if (budget && p.price <= budget * 0.45) score += 1.8;
        return { p, score };
      })
      .sort((a, b) => b.score - a.score);
    return ranked[0].p;
  };

  const picks = [anchor];
  for (const cat of targetCategories) {
    const picked = pickBest(cat);
    if (picked) picks.push(picked);
  }
  if (picks.length < 3) {
    for (const p of others) {
      if (!picks.some((x) => x.id === p.id)) {
        picks.push(p);
        if (picks.length === 3) break;
      }
    }
  }

  const originalTotal = picks.reduce((s, p) => s + p.price, 0);
  const bundleDiscountPercent = picks.length >= 3 ? 10 : 5;
  const bundleSavings = Math.round((originalTotal * bundleDiscountPercent) / 100);
  const bundleTotal = originalTotal - bundleSavings;

  return {
    anchorId: anchor.id,
    title: `${anchor.color || "Signature"} Complete Edit`,
    stylingNote: `Balanced around the ${anchor.name} with complementary ${picks
      .slice(1)
      .map((p) => p.category.toLowerCase())
      .join(" & ")} tones for effortless editorial polish.`,
    items: picks,
    originalTotal,
    bundleDiscountPercent,
    bundleSavings,
    bundleTotal
  };
}

// =============================================================
// AI SMART SIZE RECOMMENDER
// =============================================================
function recommendSize({ heightCm, weightKg, fit = "regular", category = "Men" }) {
  if (category === "Footwear") {
    const uk = Math.min(12, Math.max(5, Math.round(heightCm * 0.049 + (weightKg > 80 ? 0.5 : 0))));
    const label = `UK ${uk}`;
    return {
      recommendedSize: label,
      confidence: 88,
      bmi: Number((weightKg / Math.pow(heightCm / 100, 2)).toFixed(1)),
      explanation: `Based on ${heightCm} cm height profile, ${label} gives the most balanced toe-box room for everyday wear.`
    };
  }

  const bmi = weightKg / Math.pow(heightCm / 100, 2);
  let score = (weightKg - 45) / 10 + (heightCm - 155) / 18;
  if (fit === "slim") score -= 0.35;
  if (fit === "relaxed") score += 0.45;
  if (fit === "oversized") score += 0.9;

  const isKids = category === "Kids";
  const ladder = isKids ? ["4-5Y", "6-7Y", "8-9Y", "10-12Y"] : ["XS", "S", "M", "L", "XL", "XXL"];
  let idx;
  if (isKids) {
    idx = heightCm < 120 ? 0 : heightCm < 130 ? 1 : heightCm < 142 ? 2 : 3;
  } else {
    if (score < 1.2) idx = 0;
    else if (score < 2.3) idx = 1;
    else if (score < 3.4) idx = 2;
    else if (score < 4.5) idx = 3;
    else if (score < 5.6) idx = 4;
    else idx = 5;
  }

  const recommendedSize = ladder[Math.min(ladder.length - 1, Math.max(0, idx))];
  const confidence = Math.min(96, Math.max(78, Math.round(92 - Math.abs(bmi - 22.5) * 0.8)));

  return {
    recommendedSize,
    confidence,
    bmi: Number(bmi.toFixed(1)),
    fit,
    explanation: `For ${heightCm} cm, ${weightKg} kg with a ${fit} preference, ${recommendedSize} offers the cleanest shoulder drape and chest ease.`
  };
}

// =============================================================
// AI REVIEW SUMMARIZER & SENTIMENT
// =============================================================
const POSITIVE_WORDS = [
  "love", "loved", "great", "amazing", "awesome", "perfect", "premium", "soft", "clean",
  "fast", "luxurious", "luxury", "best", "comfortable", "tailored", "smooth", "worth",
  "stunning", "elegant", "superb", "happy", "recommended", "excellent", "crisp", "good",
  "rich", "flawless", "chic", "fit"
];
const CAUTION_WORDS = [
  "bad", "poor", "tight", "loose", "small", "big", "late", "delay", "expensive", "pricey",
  "thin", "return", "damaged", "fade", "faded", "worst", "disappoint", "slow", "rough", "issue"
];

function analyzeReviewSentiment(reviews = [], productName = null) {
  if (!reviews.length) {
    return {
      totalReviews: 0,
      averageRating: 0,
      sentiment: "Neutral",
      positivePercent: 0,
      summary: productName
        ? `No verified reviews yet for ${productName}. Be the first to share your fit & fabric impression!`
        : "No reviews recorded yet.",
      highlights: [],
      cautions: [],
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    };
  }

  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let ratingSum = 0;
  let posCount = 0;
  const posHits = new Map();
  const conHits = new Map();

  for (const r of reviews) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
    dist[stars] = (dist[stars] || 0) + 1;
    ratingSum += stars;
    const text = String(r.quote || "").toLowerCase();
    let score = stars >= 4 ? 1 : stars <= 2 ? -1 : 0;

    for (const w of POSITIVE_WORDS) {
      if (text.includes(w)) {
        score += 0.4;
        posHits.set(w, (posHits.get(w) || 0) + 1);
      }
    }
    for (const w of CAUTION_WORDS) {
      if (text.includes(w)) {
        score -= 0.5;
        conHits.set(w, (conHits.get(w) || 0) + 1);
      }
    }
    if (score >= 0.4) posCount += 1;
  }

  const avg = Number((ratingSum / reviews.length).toFixed(2));
  const positivePercent = Math.round((posCount / reviews.length) * 100);
  const sentiment = positivePercent >= 75 ? "Positive" : positivePercent >= 45 ? "Mixed" : "Caution";
  const highlights = [...posHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w);
  const cautions = [...conHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);

  const highlightText = highlights.length ? highlights.slice(0, 3).join(", ") : "quality & finish";
  const summary =
    sentiment === "Positive"
      ? `Customers consistently praise ${highlightText} (${avg}/5 avg across ${reviews.length} reviews).`
      : sentiment === "Mixed"
      ? `Reviewers appreciate ${highlightText}, though some noted ${cautions[0] || "sizing nuance"} (${avg}/5 avg).`
      : `Watch points raised around ${cautions.join(", ") || "fit & expectations"} (${avg}/5 avg).`;

  return {
    totalReviews: reviews.length,
    averageRating: avg,
    sentiment,
    positivePercent,
    summary,
    highlights,
    cautions,
    distribution: dist
  };
}

// =============================================================
// GEMINI REST HELPER (ZERO SDK DEPENDENCY)
// =============================================================
async function callGemini(payload, timeoutMs = 22_000) {
  const key = GEMINI_API_KEY();
  if (!key) return null;

  const modelChain = [...new Set([GEMINI_MODEL(), ...GEMINI_FALLBACK_MODELS])];
  const deadline = Date.now() + timeoutMs;

  for (const model of modelChain) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(remaining, 15_000));
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (res.ok) {
        return await res.json();
      }
      const errText = await res.text().catch(() => "");
      console.warn(
        `Gemini API (${model}) returned ${res.status}: ${errText.slice(0, 120).replaceAll(key, "[REDACTED]")}`
      );
      // Retry next model on transient capacity/rate/deprecation errors
      if ([404, 429, 500, 502, 503, 504].includes(res.status)) continue;
      return null;
    } catch (err) {
      console.warn(`Gemini API (${model}) failed:`, err?.message || "timeout");
      continue;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

// =============================================================
// 1. AI PERSONAL STYLIST WITH FUNCTION CALLING
// =============================================================
async function runStylistChat({ message, catalog, userContext = null, trackOrderFn, getPromosFn }) {
  const raw = String(message || "").trim();
  const q = raw.toLowerCase();

  // Format AI Fit & Wardrobe Memory context if user is signed in
  const memoryLine = userContext
    ? `Signed-in shopper memory: name=${userContext.name}, preferredFit=${userContext.fit || "regular"}, heightCm=${userContext.heightCm || "unknown"}, weightKg=${userContext.weightKg || "unknown"}, favoriteDept=${userContext.favoriteCategory || "any"}, pastPurchasedSizes=${(userContext.pastSizes || []).join(", ") || "none"}.`
    : "Shopper is browsing as a guest.";

  // Try Gemini Function Calling when API key is configured
  if (GEMINI_API_KEY()) {
    const tools = [
      {
        functionDeclarations: [
          {
            name: "search_products",
            description: "Search Aayush Fashion catalog by keywords, category, and optional max price in INR.",
            parameters: {
              type: "OBJECT",
              properties: {
                query: { type: "STRING", description: "Style, occasion, color or item keywords" },
                category: { type: "STRING", description: "Men, Women, Kids, Footwear, or Accessories" },
                maxPrice: { type: "NUMBER", description: "Maximum price in INR" }
              },
              required: ["query"]
            }
          },
          {
            name: "build_outfit",
            description: "Create a complete 3-piece outfit bundle around a style/occasion and optional total budget in INR.",
            parameters: {
              type: "OBJECT",
              properties: {
                occasion: { type: "STRING", description: "wedding, shaadi, party, office, casual, date, winter, summer" },
                category: { type: "STRING", description: "Men or Women" },
                budget: { type: "NUMBER", description: "Total budget in INR" }
              },
              required: ["occasion"]
            }
          },
          {
            name: "track_order",
            description: "Look up a real order status from MongoDB Atlas by order code like AF-854210.",
            parameters: {
              type: "OBJECT",
              properties: {
                orderCode: { type: "STRING", description: "Order ID like AF-854210" }
              },
              required: ["orderCode"]
            }
          },
          {
            name: "get_active_promos",
            description: "Fetch currently active promo codes from MongoDB Atlas.",
            parameters: { type: "OBJECT", properties: {} }
          }
        ]
      }
    ];

    const systemInstruction = {
      parts: [
        {
          text:
            `You are Aayush Stylist, a warm, concise luxury fashion concierge for Aayush Fashion (India, prices in ₹ INR). Reply naturally in Hinglish if user writes Hinglish, else crisp English. Use the provided tools for real catalog, outfits, promos, and order tracking. Never invent products or order statuses. Keep replies under 3 short sentences. ${memoryLine}`
        }
      ]
    };

    const contents = [{ role: "user", parts: [{ text: raw }] }];
    const first = await callGemini({ systemInstruction, contents, tools });
    const firstParts = first?.candidates?.[0]?.content?.parts || [];
    const fnCall = firstParts.find((p) => p.functionCall)?.functionCall;

    let collectedProducts = [];
    let collectedActions = [];
    let outfitBundle = null;

    if (fnCall) {
      let toolResult = {};
      const args = fnCall.args || {};
      if (fnCall.name === "search_products") {
        const res = semanticSearchProducts(catalog, args.query || raw, {
          category: args.category || null,
          maxPrice: args.maxPrice || null,
          limit: 4
        });
        collectedProducts = res.results;
        toolResult = {
          count: res.results.length,
          products: res.results.map((p) => ({ id: p.id, name: p.name, category: p.category, price: p.price, color: p.color }))
        };
      } else if (fnCall.name === "build_outfit") {
        const searchRes = semanticSearchProducts(catalog, args.occasion || raw, {
          category: args.category || "Men",
          limit: 3
        });
        const anchor = searchRes.results[0] || catalog[0];
        outfitBundle = buildOutfitFromCatalog(anchor, catalog, args.budget || null);
        if (outfitBundle) {
          collectedProducts = outfitBundle.items;
          collectedActions.push({
            label: `Add Full Look (₹${outfitBundle.bundleTotal.toLocaleString("en-IN")})`,
            type: "add_bundle",
            value: outfitBundle.items.map((p) => p.id)
          });
        }
        toolResult = outfitBundle
          ? {
              items: outfitBundle.items.map((p) => ({ name: p.name, price: p.price, category: p.category })),
              bundleTotal: outfitBundle.bundleTotal,
              savings: outfitBundle.bundleSavings
            }
          : { items: [] };
      } else if (fnCall.name === "track_order") {
        const found = await trackOrderFn(args.orderCode);
        toolResult = found ? { found: true, order: found } : { found: false };
        collectedActions.push({ label: "Open My Orders", type: "view", value: "orders" });
      } else if (fnCall.name === "get_active_promos") {
        const promos = await getPromosFn();
        toolResult = { promos };
        collectedActions = promos.slice(0, 3).map((pr) => ({
          label: `Apply ${pr.code}`,
          type: "promo",
          value: pr.code
        }));
      }

      const modelContent = first?.candidates?.[0]?.content || { role: "model", parts: [{ functionCall: fnCall }] };
      const second = await callGemini({
        systemInstruction,
        tools,
        contents: [
          ...contents,
          modelContent,
          { role: "user", parts: [{ functionResponse: { name: fnCall.name, response: toolResult } }] }
        ]
      });
      const finalText = second?.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text;
      if (finalText) {
        return {
          reply: finalText.trim(),
          products: collectedProducts,
          actions: collectedActions,
          outfit: outfitBundle,
          aiMode: "gemini",
          toolUsed: fnCall.name
        };
      }
    } else {
      const directText = firstParts.find((p) => p.text)?.text;
      if (directText) {
        return { reply: directText.trim(), products: [], actions: [], aiMode: "gemini" };
      }
    }
  }

  // Deterministic Smart Stylist Fallback (zero key required!)
  const orderMatch = raw.match(/#?AF-(\d{4,6})/i);
  if (orderMatch) {
    const code = `AF-${orderMatch[1]}`;
    const found = await trackOrderFn(code);
    if (found) {
      return {
        reply: `Order #${found.orderCode} found!\nStatus: ${found.status} · Payment: ${found.paymentStatus}\nTotal: ₹${found.total.toLocaleString("en-IN")} · City: ${found.shippingCity}`,
        actions: [{ label: "View My Orders", type: "view", value: "orders" }],
        aiMode: "smart-engine",
        toolUsed: "track_order"
      };
    }
    return {
      reply: `We couldn't find order #${code}. Please double-check your order ID (example: #AF-854210).`,
      actions: [{ label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" }],
      aiMode: "smart-engine",
      toolUsed: "track_order"
    };
  }

  if (/^(hi|hello|hey|namaste|hii+|yo|hola)\b/.test(q)) {
    return {
      reply:
        "Namaste! Main Aayush Stylist hoon. Try bolo: \"Shaadi ke liye black outfit under 5000\", \"Complete office look\", \"Best offers\", ya \"Track #AF-854210\"!",
      actions: [
        { label: "Build Party Outfit", type: "prompt", value: "Build a black party outfit under 8000" },
        { label: "Best Offers", type: "prompt", value: "Show best offers" },
        { label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" }
      ],
      aiMode: "smart-engine"
    };
  }

  if (/(offer|sale|discount|promo|coupon|code|deal|aayush20|welcome10)/.test(q)) {
    const promos = await getPromosFn();
    const deals = catalog.filter((p) => p.isOffer).slice(0, 3);
    const codeList = promos.length
      ? promos.map((pr) => `${pr.code} (${pr.discountPercent}% off)`).join(" & ")
      : "AAYUSH20 (20% off) & WELCOME10 (10% off)";
    return {
      reply: `Active seasonal privileges: ${codeList}. Plus enjoy automatic 10% off when you pair 3+ categories!`,
      products: deals,
      actions: (promos.length ? promos.slice(0, 3) : [{ code: "AAYUSH20" }, { code: "WELCOME10" }]).map((p) => ({
        label: `Apply ${p.code}`,
        type: "promo",
        value: p.code
      })),
      aiMode: "smart-engine",
      toolUsed: "get_active_promos"
    };
  }

  if (/(outfit|look|style|combo|match|shaadi|wedding|party|office|date|wear)/.test(q)) {
    const budget = extractBudget(raw);
    const cat = detectCategoryIntent(raw) || "Men";
    const searchRes = semanticSearchProducts(catalog, raw, { category: cat === "Footwear" || cat === "Accessories" ? null : cat, limit: 4 });
    const anchor = searchRes.results[0] || catalog[0];
    const outfit = buildOutfitFromCatalog(anchor, catalog, budget);
    if (outfit) {
      return {
        reply: `${outfit.title} ready hai! ${outfit.items.length} matching pieces — Total ₹${outfit.originalTotal.toLocaleString(
          "en-IN"
        )}, bundle estimate ₹${outfit.bundleTotal.toLocaleString("en-IN")} (${outfit.bundleDiscountPercent}% save).`,
        products: outfit.items,
        outfit,
        actions: [
          { label: "Add Full Look to Bag", type: "add_bundle", value: outfit.items.map((p) => p.id) },
          { label: "Apply AAYUSH20", type: "promo", value: "AAYUSH20" }
        ],
        aiMode: "smart-engine",
        toolUsed: "build_outfit"
      };
    }
  }

  if (/(size|fit|measurement|height|weight|last)/.test(q)) {
    if (userContext && (userContext.heightCm || userContext.weightKg || userContext.pastSizes?.length)) {
      const rec =
        userContext.heightCm && userContext.weightKg
          ? recommendSize({
              heightCm: userContext.heightCm,
              weightKg: userContext.weightKg,
              fit: userContext.fit || "regular",
              category: userContext.favoriteCategory || "Men"
            })
          : null;
      const pastTxt = userContext.pastSizes?.length
        ? ` Your past orders show size(s): ${userContext.pastSizes.slice(0, 3).join(", ")}.`
        : "";
      const recTxt = rec ? ` Based on your saved profile (${userContext.heightCm} cm, ${userContext.weightKg} kg, ${userContext.fit} fit), I recommend **${rec.recommendedSize}** (${rec.confidence}% match).` : "";
      return {
        reply: `From your Wardrobe Memory:${recTxt}${pastTxt} Open any product's Quick View to confirm!`,
        actions: [{ label: "Open My Profile", type: "view", value: "profile" }],
        aiMode: "smart-engine"
      };
    }
    return {
      reply: "Open any product's Quick View and tap 'Find My Size' — or save your height, weight & fit in My Profile so I remember it automatically!",
      actions: [{ label: "Browse Catalog", type: "category", value: "All" }],
      aiMode: "smart-engine"
    };
  }

  if (/(shipping|delivery|return|exchange|cod|razorpay|payment)/.test(q)) {
    return {
      reply: "Complimentary express shipping on orders over ₹2,999, 14-day easy returns, secure UPI/Card payments, and Cash on Delivery across India.",
      aiMode: "smart-engine"
    };
  }

  const sem = semanticSearchProducts(catalog, raw, { limit: 4 });
  if (sem.results.length) {
    const budgetText = sem.inferredBudget ? ` under ₹${sem.inferredBudget.toLocaleString("en-IN")}` : "";
    return {
      reply: `Here are the closest curated matches from our collection${budgetText}:`,
      products: sem.results,
      actions: sem.inferredCategory
        ? [{ label: `Explore ${sem.inferredCategory}`, type: "category", value: sem.inferredCategory }]
        : [],
      aiMode: "smart-engine",
      toolUsed: "search_products"
    };
  }

  return {
    reply: 'Try bolo: "Shaadi outfit under 5000", "Black blazer", "Offers", ya "Track #AF-854210"!',
    actions: [
      { label: "Offers", type: "prompt", value: "Show best offers" },
      { label: "Men's Edit", type: "category", value: "Men" },
      { label: "Women's Edit", type: "category", value: "Women" }
    ],
    aiMode: "smart-engine"
  };
}

// =============================================================
// 2. AI VISUAL SEARCH ("SHOP BY PHOTO")
// =============================================================
async function analyzeVisualSearch({ imageBase64, mimeType, filename, hint, catalog }) {
  const cleanBase64 = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  if (GEMINI_API_KEY() && cleanBase64) {
    const resp = await callGemini({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                'Analyze this fashion item image. Reply strictly as JSON with keys: {"category":"Men|Women|Kids|Footwear|Accessories","color":"string","keywords":["string"],"summary":"short 1-line style description"}.'
            },
            { inline_data: { mime_type: mimeType || "image/jpeg", data: cleanBase64 } }
          ]
        }
      ]
    });
    const text = resp?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    try {
      const jsonText = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(jsonText);
      const query = [parsed.category, parsed.color, ...(parsed.keywords || [])].join(" ");
      const sem = semanticSearchProducts(catalog, query, { category: parsed.category || null, limit: 6 });
      return {
        aiMode: "gemini-vision",
        detected: parsed,
        results: sem.results
      };
    } catch {
      // fall through to smart fallback
    }
  }

  // Fallback smart visual matcher using filename + user hint
  const clue = `${filename || ""} ${hint || ""}`
    .replace(/[._-]+/g, " ")
    .replace(/\b(jpg|jpeg|png|webp|img|image|photo|screenshot)\b/gi, "")
    .trim();
  const effectiveQuery = clue || "black blazer leather minimalist sneaker";
  const sem = semanticSearchProducts(catalog, effectiveQuery, { limit: 6 });
  return {
    aiMode: "smart-matcher",
    detected: {
      category: sem.inferredCategory || sem.results[0]?.category || "Curated",
      color: sem.results[0]?.color || "Signature",
      keywords: sem.expandedTerms.slice(0, 5),
      summary: clue
        ? `Curated matches inspired by "${clue}" across our latest collection.`
        : "Curated editorial picks matching your style upload."
    },
    results: sem.results
  };
}

// =============================================================
// 3. AI ADMIN BUSINESS COPILOT
// =============================================================
async function generateAdminCopilot({ stats, products, orders, reviews, promos }) {
  const lowStock = (products || []).filter((p) => (p.stock ?? 0) <= 15).sort((a, b) => a.stock - b.stock);
  const outOfStock = (products || []).filter((p) => (p.stock ?? 0) === 0);
  const catEntries = Object.entries(stats?.catRevenue || {}).sort((a, b) => b[1] - a[1]);
  const topCat = catEntries[0] || ["Men", 0];
  const slowCat = catEntries[catEntries.length - 1] || ["Accessories", 0];
  const sentiment = analyzeReviewSentiment(reviews || []);
  const pendingOrders = (orders || []).filter((o) => o.status === "Placed" || o.status === "Packed").length;

  const suggestedCode = `${String(slowCat[0] || "STYLE").replace(/[^a-z]/gi, "").toUpperCase()}15`;
  const existingCodes = new Set((promos || []).map((p) => p.code));
  const finalSuggestedCode = existingCodes.has(suggestedCode) ? `VIP${new Date().getDate()}OFF` : suggestedCode;

  const insights = [
    {
      title: "Top Revenue Driver",
      detail: `${topCat[0]} leads with ₹${Number(topCat[1] || 0).toLocaleString("en-IN")} in revenue. Keep hero banners & new drops focused here.`,
      tone: "positive"
    },
    {
      title: "Growth Opportunity",
      detail: `${slowCat[0]} has the lowest revenue right now (₹${Number(slowCat[1] || 0).toLocaleString("en-IN")}). Launching a targeted 15% promo can lift conversion.`,
      tone: "info"
    },
    {
      title: lowStock.length ? "Inventory Risk Watch" : "Healthy Stock Levels",
      detail: outOfStock.length
        ? `${outOfStock.length} item(s) sold out and ${lowStock.length} running low (≤15 units). Restock soon to prevent lost sales.`
        : lowStock.length
        ? `${lowStock.length} product(s) are at ≤15 units — prioritize restocking ${lowStock[0].name}.`
        : "All catalog items currently have healthy stock depth.",
      tone: lowStock.length ? "warning" : "positive"
    },
    {
      title: "Customer Sentiment",
      detail: `${sentiment.positivePercent}% positive across ${sentiment.totalReviews} reviews (${sentiment.averageRating}/5 avg). ${pendingOrders} order(s) awaiting dispatch.`,
      tone: sentiment.sentiment === "Positive" ? "positive" : "warning"
    }
  ];

  let executiveSummary = `${topCat[0]} is driving store performance while ${slowCat[0]} presents the clearest promo upside. ${sentiment.summary}`;
  let aiMode = "smart-copilot";

  if (GEMINI_API_KEY()) {
    const resp = await callGemini({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are an executive e-commerce analyst for Aayush Fashion. In 2 sharp sentences, summarize actionable priorities from: Revenue ₹${stats?.revenue}, Orders ${stats?.ordersCount}, Top category ${topCat[0]} (₹${topCat[1]}), Slowest category ${slowCat[0]} (₹${slowCat[1]}), Low stock count ${lowStock.length}, Sentiment ${sentiment.positivePercent}% positive.`
            }
          ]
        }
      ]
    });
    const text = resp?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) {
      executiveSummary = text.trim();
      aiMode = "gemini";
    }
  }

  return {
    aiMode,
    executiveSummary,
    insights,
    sentiment,
    lowStockItems: lowStock.slice(0, 5),
    suggestedCampaign: {
      code: finalSuggestedCode,
      discountPercent: 15,
      label: `Boost ${slowCat[0]} Edit`
    }
  };
}

module.exports = {
  extractBudget,
  detectCategoryIntent,
  semanticSearchProducts,
  buildOutfitFromCatalog,
  recommendSize,
  analyzeReviewSentiment,
  runStylistChat,
  analyzeVisualSearch,
  generateAdminCopilot
};
