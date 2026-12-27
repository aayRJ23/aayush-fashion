# Aayush Fashion — Full-Stack Luxury Clothing Store, AI Stylist & Admin Studio

[![Live Demo](https://img.shields.io/badge/Live_Demo-aayush--fashion.onrender.com-a67c46?style=for-the-badge&logo=render&logoColor=white)](https://aayush-fashion.onrender.com)
[![GitHub Repo](https://img.shields.io/badge/GitHub-aayRJ23/aayush--fashion-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/aayRJ23/aayush-fashion)

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-12-0055FF?style=flat-square&logo=framer&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=flat-square&logo=socketdotio&logoColor=white)
![Gemini AI](https://img.shields.io/badge/Gemini_AI-3.5_Flash-8E75B2?style=flat-square&logo=googlegemini&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-a67c46?style=flat-square&logo=pwa&logoColor=white)

> **Aayush Fashion** is a production-deployed luxury fashion e-commerce platform featuring a **React 19 + Framer Motion** storefront (code-split PWA), **Socket.IO Real-Time Layer & Notification System** (bell center, desktop push alerts, soft chime, live rooms), **3-Way Authentication** (Password, **Brevo HTTPS Email OTP**, & **Google OAuth**) with **Active Session Tracking**, **Gemini AI Personal Stylist**, **Live Customer ↔ Admin Concierge Chat**, **Per-Size SKU Inventory**, **Flash Drops**, **Digital Gift Cards & Gift Wrap**, **Saved Looks (`/look/:code`)**, **Pincode ETA Checker**, **Branded Tax Invoice PDF + QR**, and a **13-Tab Executive Admin Studio with System Health & Observability**.

---

## 📸 Screenshots *(Light Mode — click any preview to zoom)*

<table>
  <tr>
    <td align="center" width="50%">
      <a href="assets/screenshots/home.jpg"><img src="assets/screenshots/home.jpg" width="430" alt="Aayush Fashion Storefront" /></a><br/>
      <sub><b>Storefront &amp; Animated Editorial Hero</b></sub>
    </td>
    <td align="center" width="50%">
      <a href="assets/screenshots/auth-modal.jpg"><img src="assets/screenshots/auth-modal.jpg" width="430" alt="Sign In Modal with Email OTP and Google Sign-In" /></a><br/>
      <sub><b>Unified Auth — Password, Email OTP &amp; Google Sign-In</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="assets/screenshots/chatbot.jpg"><img src="assets/screenshots/chatbot.jpg" width="430" alt="AI Personal Stylist Concierge" /></a><br/>
      <sub><b>AI Personal Stylist (Voice + Function Calling)</b></sub>
    </td>
    <td align="center" width="50%">
      <a href="assets/screenshots/profile.jpg"><img src="assets/screenshots/profile.jpg" width="430" alt="Account Profile with Rewards Wallet and Address Book" /></a><br/>
      <sub><b>Account Profile — Rewards Wallet, Addresses &amp; Fit Profile</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="assets/screenshots/admin-overview.jpg"><img src="assets/screenshots/admin-overview.jpg" width="430" alt="Admin Studio Overview with AI Business Copilot" /></a><br/>
      <sub><b>Admin Studio — AI Copilot, Date-Range Analytics &amp; Funnel</b></sub>
    </td>
    <td align="center" width="50%">
      <a href="assets/screenshots/admin-promos.jpg"><img src="assets/screenshots/admin-promos.jpg" width="430" alt="Admin Promo Codes Manager" /></a><br/>
      <sub><b>Promo Codes Manager (Light Mode)</b></sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="assets/screenshots/tablet-store.jpg"><img src="assets/screenshots/tablet-store.jpg" width="240" alt="Tablet Responsive Layout" /></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="assets/screenshots/mobile-store.jpg"><img src="assets/screenshots/mobile-store.jpg" width="150" alt="Mobile Responsive Layout" /></a>
  <br/>
  <sub><b>Responsive across iPad / Tablet &amp; Mobile (Installable Full-Screen PWA with custom AF icon)</b></sub>
</p>

---

## ✨ Complete Feature Suite

### ⚡ Real-Time Socket.IO & Notification System
- **Unified Real-Time Hub (`server/services/realtime.js`)** — Bidirectional Socket.IO with JWT handshake auth, room isolation (`global`, `user:<id>`, `admin`, `order:<code>`, `product:<id>`, `support:<cid>`), presence count, and SSE fallback.
- **Persistent Notification Center (`NotificationCenter.jsx`)** — Animated bell badge, filter tabs (`All / Unread / Orders / Admin`), multi-tab sync (`read / read-all / dismiss / clear`), **Browser Desktop Alerts**, subtle Web Audio chime, smart click-to-navigate, and 30-day MongoDB TTL retention.
- **18+ Live Triggers** — Order placed/paid/status/cancel, return/exchange updates, rewards earned/redeemed, price-drop/back-in-stock alerts, low-stock (`≤ 5`) & out-of-stock admin warnings, new reviews, new journal subscribers, flash drops, promo launches, new arrivals, and password/role security alerts.
- **Live Customer ↔ Admin Concierge Chat** — 1:1 real-time support inbox with typing indicators, read receipts (`✓`/`✓✓`), and `#AF-` order tagging.
- **Live Product Viewers Counter** — Real-time *"X viewing now"* social proof badge inside Quick View.
- **Synchronized Flash Drops Banner** — Live `HH:MM:SS` countdown synced across all connected browsers with automatic checkout discount.

### 🔐 3-Way Authentication & Session Security (₹0 Cost)
- **Email & Password** — Node `crypto.scryptSync` per-user salted hashing + `timingSafeEqual` + HMAC-SHA256 JWT (`jti`-tracked).
- **Email OTP (Brevo HTTPS API + Gmail SMTP Fallback)** — 6-digit CSPRNG OTPs stored **HMAC-SHA256 hashed** with **5-min MongoDB TTL auto-expiry**, **60s resend cooldown**, **max 5 attempts**, and **rate limiting** (`429`). Works smoothly on Render Free Tier via HTTPS port `443`.
- **Google Sign-In (`GOOGLE_CLIENT_ID`)** — Live **In Production** Google Identity Services OAuth 2.0 ID token verification (`POST /api/auth/google`).
- **Active Sessions & "Sign Out All Other Devices"** — View active devices/browsers with IP & timestamps in Profile and revoke sessions individually or globally.
- **Strict Auth Guards & Guest Toasts** — Cart, wishlist, alerts, reviews, and checkout require sign-in with friendly guest browsing prompts.

### 🤖 AI Suite (Google Gemini `3.5-flash` + Multi-Model Fallback)
- **AI Personal Stylist (`POST /api/chat`)** — Gemini **Function Calling** (`search_products`, `build_outfit`, `track_order`, `get_active_promos`) with **multi-model fallback** (`3.5-flash → 3.5-flash-lite → 3.8 → 3.7 → 3.6`), **Gemini 3.x `thoughtSignature`** preservation, and deterministic Hinglish fallback engine.
- **AI Fit & Wardrobe Memory** — Remembers signed-in user's saved height, weight, preferred fit, favorite department, and **past purchased sizes**.
- **AI Voice Shopping** — Free **Web Speech API** (`en-IN`) mic input inside both **Catalog Search** and **Stylist Chatbot**.
- **Visual Search — Shop by Photo (`POST /api/ai/visual-search`)** — Upload any fashion photo; **Gemini Vision** ranks closest catalog pieces.
- **AI Outfit Builder (`GET /api/ai/outfit/:code`)** — 3-piece complementary looks with **automatic 10% Complete Look bundle savings** across 3+ distinct categories.
- **AI Smart Size Recommender (`POST /api/ai/size-recommend`)** — Height/weight/fit recommendations for Apparel & UK Footwear, auto-filled from saved profile.
- **AI Review Summarizer & Sentiment (`GET /api/ai/reviews/summary`)** — `Positive / Mixed / Caution` sentiment badges & takeaway summaries.
- **AI Admin Business Copilot (`GET /api/admin/ai-copilot`)** — Live executive strategy insights + **one-click Promo Campaign launch**.

### 🛍️ Storefront, Account & Unique UX
- **Per-Size SKU Inventory (`sizeStock`)** — Individual size-level stock tracking (`S/M/L/XL/XXL`) with atomic decrement/restore, sold-out indicators, and low-stock warnings.
- **Inline `- qty +` Card Stepper & Subtle Loaders** — Instant quantity adjustment directly on every product card + tasteful inline `<Spinner />` during async waits.
- **Pincode Delivery ETA Checker** — Indian pincode zone estimator (`GET /api/shipping/pincode/:pin`) showing delivery date window, courier & COD eligibility inside Quick View and Bag.
- **Gift Wrapping (+₹99), Gift Note & Digital Gift Cards (`AF-GIFT-XXXX`)** — Buy/copy e-gift cards in Profile, redeem codes at checkout, add luxury gift wrap + note (printed cleanly on Invoice PDF).
- **"My Looks" Saved Outfit Closet (`/look/:code`)** — Save AI-styled 3-piece looks with public shareable URLs, view counters, and 1-click *"Add Entire Look to Bag"*.
- **1-Click Smart Size Exchange** — Live in-stock alternative size check on delivered orders (`POST /api/orders/:id/smart-exchange`) + standard Cancel/Return/Exchange workflows.
- **Photo Reviews + Helpful Upvotes (`👍`)** — Upload review photos, filter `All / 5★ → 1★`, server-verified `Verified Buyer` badge, and live Socket.IO helpful vote sync.
- **Installable Full-Screen PWA** — Custom champagne-gold **`AF`** favicon (`32/64`), Apple Touch Icon (`180×180`), `192/512` manifest icons & offline-resilient service worker (`sw.js`).
- **Cloud Wishlist Sync & Multi-Address Book** — Synced across devices in MongoDB Atlas + editorial no-picture Account Profile.
- **Aayush Rewards Wallet** — Earn **5% reward points** on every order (`1 pt = ₹1`), redeem up to **25%** directly at checkout (strictly clamped to DB balance).
- **Branded Tax Invoice PDF + QR Code** — Scrollable modal with GST breakup, Flash Drop / Promo / Rewards / Gift Wrap / Gift Card / ₹10 COD fee lines, scannable QR, and print/PDF export.
- **Smart Compare Mode**, **Price Drop & Back-in-Stock Alerts**, **Recently Viewed & "Curated For You"**, **Semantic Search**, and dedicated **`/privacy` & `/terms`** pages.
- **Performance & SEO** — `React.lazy` + `Suspense` route/widget code splitting (`manualChunks`), zero Vite chunk warnings (`index.js` ~361 kB), dynamic **`/robots.txt`** & **`/sitemap.xml`**.

### 🛡️ Executive Admin Studio (13 Role-Protected Tabs)
1. **Overview & Date-Range Analytics (`7D / 30D / 90D / All`)** — AI Copilot, Revenue by Department, Fulfillment Funnel, Pending Return/Exchange Queue & Low Stock Watchlist.
2. **Orders & Fulfillment** — Search, filter, optimistic instant status updates (Socket.IO live push), Return/Exchange approval/rejection, delete & CSV export.
3. **Products & Inventory CRUD** — Add/Edit/Delete, photo presets, per-size stock & automatic alert triggers.
4. **Customers & Users** — Spend & order metrics + role toggle (`customer ↔ admin`).
5. **Reviews Moderation** — AI sentiment overview + delete controls.
6. **Journal Subscribers** — View, manage & CSV export.
7. **Promo Codes Manager** — Create, pause/activate, delete & real-time discount tracking.
8. **Abandoned Carts** — View synced shopper carts & send **1-click Brevo reminder emails**.
9. **Admin Audit Log** — Full action history (`adminEmail`, `action`, `target`, `timestamp`) + CSV export.
10. **Flash Drops** — Launch or end live timed flash sales synced to all shoppers.
11. **Gift Cards** — Issue custom or random digital gift cards (`AF-GIFT-XXXX`) & track balances.
12. **Live Support Inbox** — Real-time Customer ↔ Admin concierge chat with typing indicators & read receipts.
13. **System Health & Observability** — Live MongoDB ping latency, memory (Heap/RSS), uptime, LRU cache hit/miss ratio, API avg/p95 latency, Socket.IO rooms & active product viewers.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["React 19 + Vite PWA<br/>(Code-Split + Voice API)"] -->|REST JSON + JWT + Socket.IO + SSE| E["Express.js API Server<br/>(LRU Cache + Rate Limit + Idempotency)"]
    E -->|Mongoose ODM| M[("MongoDB Atlas<br/>aayush_fashion")]
    E -->|HTTPS Multi-Model| G["Google Gemini API<br/>(3.5 Flash + Vision + Tools)"]
    E -->|HTTPS API| B["Brevo Transactional Email<br/>(OTP + Orders + Alerts)"]
    E -->|ID Token Verify| O["Google OAuth 2.0"]
    E -->|HMAC Verify| R["Razorpay Test Mode"]
```

---

## 🚀 Getting Started Locally

### 1. Clone the repository
```bash
git clone https://github.com/aayRJ23/aayush-fashion.git
cd aayush-fashion
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env`:
```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/aayush_fashion?retryWrites=true&w=majority
JWT_SECRET=your-long-random-secret-key

# Optional integrations (graceful fallbacks when omitted)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash
GOOGLE_CLIENT_ID=
BREVO_API_KEY=
EMAIL_FROM_NAME=Aayush Fashion
EMAIL_FROM_ADDRESS=your-verified-sender@gmail.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
RESEND_API_KEY=
```

### 3. Install, Test, Build & Run
```bash
npm --prefix server install
npm --prefix client install
npm test        # Runs 18 automated Node unit tests
npm run build   # Builds code-split React production bundle into client/dist
npm start       # Starts Express API + Socket.IO + serves app at http://127.0.0.1:5000
```

---

## 🔑 Demo Credentials & Promo Codes

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `demo@aayushfashion.com` | `Demo@1234` |
| **Admin Studio** | `admin@aayushfashion.com` | `Admin@1234` |

- **Promo Codes:** `AAYUSH20` (`20% off`) · `WELCOME10` (`10% off`) · Automatic **`10%` Complete Look** bundle discount on 3+ categories
- **Sample Tracking IDs:** `#AF-854210` (*Shipped*) · `#AF-741902` (*Delivered*)

---

## 🔒 Security & System Design Highlights
- **Atomic Inventory Deduction & Rollback** (`$inc` + conditional `$gte`) on checkout and cancellation/approved returns.
- **Idempotency Keys** (`IdempotencyKey` TTL collection + `X-Idempotency-Key`) preventing duplicate COD & Razorpay orders.
- **HMAC-SHA256 OTP Hashing** with 5-minute TTL, 60-second cooldown & max 5 verification attempts.
- **Security Headers + Sliding-Window Rate Limiting (`429`) + Prototype/`$` Sanitization** across all API routes.
- **Server-side pricing, promo, bundle & reward-points cap validation** preventing client-side tampering.
- **Automated Tests:** `npm test` (`node --test server/tests/core.test.js`, **18/18 passing**).

---

## 👨‍💻 Author

**Aayush Raj** ([@aayRJ23](https://github.com/aayRJ23)) — Full-Stack Developer  
Built with **React 19**, **Vite**, **Framer Motion**, **Node.js**, **Express**, **MongoDB Atlas**, **Google Gemini AI**, and **Brevo**.

## 📄 License
Licensed under the [MIT License](LICENSE).
