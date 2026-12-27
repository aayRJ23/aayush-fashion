// Lightweight in-memory LRU cache with TTL, prefix invalidation & API latency metrics

class LRUCache {
  constructor(maxEntries = 120) {
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key, value, ttlMs = 60_000) {
    if (this.store.has(key)) this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: ttlMs > 0 ? Date.now() + ttlMs : 0
    });
  }

  invalidatePrefix(prefix = "") {
    for (const key of this.store.keys()) {
      if (!prefix || key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear() {
    this.store.clear();
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRatioPercent: total ? Math.round((this.hits / total) * 1000) / 10 : 0
    };
  }
}

const appCache = new LRUCache(160);

// Ring buffer for API request latency observability
const latencySamples = [];
const MAX_SAMPLES = 200;

function recordApiLatency(ms, method, path, status) {
  latencySamples.push({ ms, method, path, status, at: Date.now() });
  if (latencySamples.length > MAX_SAMPLES) latencySamples.shift();
}

function getLatencyStats() {
  if (!latencySamples.length) {
    return { sampleCount: 0, avgMs: 0, p95Ms: 0, errorRatePercent: 0 };
  }
  const sorted = latencySamples.map((s) => s.ms).sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  const errors = latencySamples.filter((s) => s.status >= 500).length;
  return {
    sampleCount: latencySamples.length,
    avgMs: Math.round((sum / sorted.length) * 10) / 10,
    p95Ms: Math.round(sorted[p95Idx] * 10) / 10,
    errorRatePercent: Math.round((errors / latencySamples.length) * 1000) / 10
  };
}

// Realistic Indian pincode delivery ETA estimator
const METRO_PREFIXES = {
  "11": { zone: "Delhi NCR", days: 2 },
  "12": { zone: "Haryana / NCR", days: 2 },
  "20": { zone: "Noida / UP NCR", days: 2 },
  "40": { zone: "Mumbai Metro", days: 2 },
  "41": { zone: "Pune Metro", days: 3 },
  "50": { zone: "Hyderabad Metro", days: 3 },
  "56": { zone: "Bengaluru Metro", days: 3 },
  "60": { zone: "Chennai Metro", days: 3 },
  "70": { zone: "Kolkata Metro", days: 3 },
  "38": { zone: "Ahmedabad Metro", days: 3 },
  "30": { zone: "Jaipur Region", days: 4 },
  "22": { zone: "Lucknow Region", days: 4 },
  "80": { zone: "Patna Region", days: 4 }
};

function addDays(base, days) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function estimatePincodeETA(pincode) {
  const clean = String(pincode || "").replace(/\D/g, "");
  if (!/^[1-9]\d{5}$/.test(clean)) {
    return { error: "Please enter a valid 6-digit Indian pincode." };
  }
  const prefix2 = clean.slice(0, 2);
  const first = clean[0];
  let zone = "Standard India";
  let days = 5;
  let codAvailable = true;
  let courier = "BlueDart Air Express";

  if (METRO_PREFIXES[prefix2]) {
    zone = METRO_PREFIXES[prefix2].zone;
    days = METRO_PREFIXES[prefix2].days;
    courier = "Aayush Priority Express";
  } else if (["1", "2", "3", "4", "5", "6"].includes(first)) {
    zone = "Tier-1 / Tier-2 City";
    days = 4;
    courier = "Delhivery Air";
  } else if (first === "7" || first === "8") {
    zone = "East / North-East Region";
    days = 6;
    courier = "BlueDart Surface & Air";
    codAvailable = prefix2 !== "79";
  } else {
    zone = "Priority Postal Network";
    days = 6;
    courier = "India Post Speed";
    codAvailable = false;
  }

  const start = addDays(new Date(), days);
  const end = addDays(new Date(), days + 1);
  const fmt = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return {
    pincode: clean,
    serviceable: true,
    zone,
    daysMin: days,
    daysMax: days + 1,
    etaRange: `${fmt(start)} – ${fmt(end)}`,
    codAvailable,
    expressAvailable: days <= 3,
    courier
  };
}

module.exports = {
  LRUCache,
  appCache,
  recordApiLatency,
  getLatencyStats,
  estimatePincodeETA
};
