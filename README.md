# Aayush Fashion — Full-Stack Luxury Clothing Store, AI Stylist & Admin Studio

[![Live Demo](https://img.shields.io/badge/Live_Demo-aayush--fashion.onrender.com-a67c46?style=for-the-badge&logo=render&logoColor=white)](https://aayush-fashion.onrender.com)
[![GitHub Repo](https://img.shields.io/badge/GitHub-aayRJ23/aayush--fashion-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/aayRJ23/aayush-fashion)

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-12-0055FF?style=flat-square&logo=framer&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Gemini AI](https://img.shields.io/badge/Gemini_AI-3.5_Flash-8E75B2?style=flat-square&logo=googlegemini&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-a67c46?style=flat-square&logo=pwa&logoColor=white)

> **Aayush Fashion** is a production-deployed luxury fashion e-commerce platform featuring a **React 19 + Framer Motion** storefront, **Installable Full-Screen PWA**, **3-Way Authentication** (Password, **Brevo HTTPS Email OTP**, & **Google OAuth**), **Gemini AI Personal Stylist (Function Calling + multi-model fallback)**, **Visual Search**, **Voice Shopping**, **Cloud Wishlist**, **Multi-Address Book**, **Rewards Wallet**, **Order Cancel/Return Workflows**, **Real-Time SSE Tracking**, **Branded Tax Invoice PDF + QR**, and an **Executive Admin Studio with AI Business Copilot & Audit Log**.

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

### 🔐 3-Way Authentication (Production-Ready, ₹0 Cost)
- **Email & Password** — Node `crypto.scryptSync` per-user salted hashing + `timingSafeEqual` + HMAC-SHA256 JWT.
- **Email OTP (Brevo HTTPS API + Gmail SMTP Fallback)** — 6-digit CSPRNG OTPs stored **HMAC-SHA256 hashed** with **5-min MongoDB TTL auto-expiry**, **60s resend cooldown**, **max 5 attempts**, and **rate limiting** (`429`). Works smoothly on Render Free Tier via HTTPS port `443`.
- **Google Sign-In (`GOOGLE_CLIENT_ID`)** — Live **In Production** Google Identity Services OAuth 2.0 ID token verification (`POST /api/auth/google`).
- **Guest Guard Toasts** — Unsigned shoppers receive crisp prompts to sign in when saving to cloud wishlist, posting reviews, or checking out.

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
- **Installable Full-Screen PWA** — Custom champagne-gold **`AF`** favicon (`32/64`), Apple Touch Icon (`180×180`), `192/512` manifest icons & offline-resilient service worker (`sw.js`).
- **Cloud Wishlist Sync (`GET/POST /api/wishlist`)** — Syncs saved pieces across devices in MongoDB.
- **Editorial Account Profile (No Picture Required)** — Personal details, **Multi-Address Book** (`Home / Office / Parents`), **Style & Fit Preferences**, **Price/Stock Alerts**, **Change Password**, and live account KPIs.
- **Aayush Rewards Wallet** — Earn **5% reward points** on every order (`1 pt = ₹1`), redeem up to **25%** directly at checkout!
- **Order Cancel (Atomic Stock Restock) & Return/Exchange Requests** — Customers can cancel `Placed`/`Packed` orders (instant `$inc` stock restore) or submit Return/Exchange requests on delivered orders.
- **Reviews Rating Filter + `Verified Buyer` Badge** — Filter `All / 5★ → 1★`; server verifies real purchase history before awarding badge.
- **Real-Time Order Updates (SSE)** — `GET /api/events/orders` pushes live status updates without page refresh.
- **Smart Compare Mode** — Side-by-side comparison for up to 3 products (`Best Value` & `Top Rated` highlights).
- **Branded Tax Invoice PDF + QR Code** — GST breakup, payment reference, scannable tracking QR (`qrcode`), and print/PDF export.
- **Price Drop & Back-in-Stock Alerts** — Auto-triggered when Admin reduces price or restocks `0 → >0` with live email delivery.
- **Recently Viewed & "Curated For You"** + **Semantic Fashion Search** (`GET /api/search/semantic`).
- **Dedicated Legal Pages** — Clean `/privacy` and `/terms` routes.

### 🛡️ Executive Admin Studio (Role-Protected)
1. **Overview & Date-Range Analytics (`7D / 30D / 90D / All`)** — AI Copilot, Revenue by Department, Fulfillment Funnel, Pending Return/Exchange Queue & Low Stock Watchlist.
2. **Orders & Fulfillment** — Search, filter, status updates (SSE live push), Return/Exchange approval/rejection, delete & CSV export.
3. **Products & Inventory CRUD** — Add/Edit/Delete, photo presets, `±5` stock steppers & automatic alert triggers.
4. **Customers & Users** — Spend & order metrics + role toggle (`customer ↔ admin`).
5. **Reviews Moderation** — AI sentiment overview + delete controls.
6. **Journal Subscribers** — View, manage & CSV export.
7. **Promo Codes Manager** — Create, pause/activate, delete & real-time discount tracking.
8. **Abandoned Carts** — View synced shopper carts & send **1-click Brevo reminder emails**.
9. **Admin Audit Log** — Full action history (`adminEmail`, `action`, `target`, `timestamp`) + CSV export.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["React 19 + Vite PWA<br/>(Framer Motion + Voice API)"] -->|REST JSON + JWT + SSE| E["Express.js API Server<br/>(Rate Limit + Sanitizer + Idempotency)"]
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
npm test        # Runs 13 automated Node unit tests
npm run build   # Builds React production bundle into client/dist
npm start       # Starts Express API + serves app at http://127.0.0.1:5000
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
- **Automated Tests:** `npm test` (`node --test server/tests/core.test.js`, **13/13 passing**).

---

## 👨‍💻 Author

**Aayush Raj** ([@aayRJ23](https://github.com/aayRJ23)) — Full-Stack Developer  
Built with **React 19**, **Vite**, **Framer Motion**, **Node.js**, **Express**, **MongoDB Atlas**, **Google Gemini AI**, and **Brevo**.

## 📄 License
Licensed under the [MIT License](LICENSE).
