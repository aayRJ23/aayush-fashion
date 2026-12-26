# Aayush Fashion — Full-Stack Luxury Clothing Store & Admin Studio

[![Live Demo](https://img.shields.io/badge/Live_Demo-aayush--fashion.onrender.com-a67c46?style=for-the-badge&logo=render&logoColor=white)](https://aayush-fashion.onrender.com)
[![GitHub Repo](https://img.shields.io/badge/GitHub-aayRJ23/aayush--fashion-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/aayRJ23/aayush-fashion)

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-12-0055FF?style=flat-square&logo=framer&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)

> **Aayush Fashion** is a modern, full-stack editorial clothing store inspired by luxury fashion houses — featuring a **React + Framer Motion** storefront, **Express REST API**, **MongoDB Atlas** cloud persistence, an **animated live-database concierge chatbot**, **customer order tracking**, and a **7-module Executive Admin Studio Dashboard**.

---

## 📸 Screenshots *(click any preview to zoom)*

<table>
  <tr>
    <td align="center" width="50%">
      <a href="assets/screenshots/home.jpg"><img src="assets/screenshots/home.jpg" width="420" alt="Aayush Fashion Hero Storefront" /></a><br/>
      <sub><b>Storefront & Animated Hero</b></sub>
    </td>
    <td align="center" width="50%">
      <a href="assets/screenshots/chatbot.jpg"><img src="assets/screenshots/chatbot.jpg" width="420" alt="Live MongoDB Atlas Chatbot" /></a><br/>
      <sub><b>Live Concierge Chatbot (MongoDB Atlas)</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="assets/screenshots/admin-overview.jpg"><img src="assets/screenshots/admin-overview.jpg" width="420" alt="Admin Studio Overview Dashboard" /></a><br/>
      <sub><b>Admin Studio — Analytics & KPIs</b></sub>
    </td>
    <td align="center" width="50%">
      <a href="assets/screenshots/admin-dark.jpg"><img src="assets/screenshots/admin-dark.jpg" width="420" alt="Admin Promo Codes Dark Mode" /></a><br/>
      <sub><b>Promo Codes Manager (Dark Mode)</b></sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="assets/screenshots/tablet-store.jpg"><img src="assets/screenshots/tablet-store.jpg" width="230" alt="iPad Tablet Responsive Layout" /></a>
  &nbsp;&nbsp;&nbsp;
  <a href="assets/screenshots/mobile-store.jpg"><img src="assets/screenshots/mobile-store.jpg" width="160" alt="Mobile Dark Mode Layout" /></a>
  <br/>
  <sub><b>Responsive across iPad / Tablet & Mobile (Light & Dark Mode)</b></sub>
</p>

---

## ✨ Key Features

### 🛍️ Storefront (React + Framer Motion)
- **Editorial Luxury Design System** — *Cormorant Garamond* & *Plus Jakarta Sans* typography with warm alabaster **Light Mode** & deep obsidian **Dark Mode** (`localStorage` persisted).
- **Animated Hero Slider** — 3 full-bleed campaign slides with Ken Burns zoom, staggered typography reveals, dots, arrows & pause-on-hover.
- **5 Curated Departments (34+ Products)** — **Men**, **Women**, **Kids**, **Footwear**, and **Accessories** with verified local high-resolution photography.
- **Live Backend Filtering & Sorting** — Instant category tabs (`layoutId` spring pill), keyword search, sorting (*Featured, Price Low→High, High→Low, Top Rated*), and shimmer skeleton loaders.
- **Shopping Bag & Wishlist Drawers** — Size selection, quantity steppers, free-shipping progress bar (`₹2,999+`), dynamic **MongoDB Atlas promo code validation** (`AAYUSH20`, `WELCOME10`), and one-click move from wishlist to bag.
- **Product Quick View & Reviews** — Full product modal with color finish swatches, live stock count, size pills, and authenticated review submission saved to MongoDB Atlas.
- **Demo Checkout (Simulated Payment)** — Card / UPI / COD demo flow with **server-side price & promo calculation** (prevents client-side total tampering) and generated `#AF-XXXXXX` order IDs.

### 🤖 Animated Live Concierge Chatbot (`Aayush Stylist`)
- Floating bottom-right launcher with pulsing champagne-gold halo, typing indicator, and spring open/close animations.
- Connected directly to **`POST /api/chat`** — queries **live MongoDB Atlas** for category recommendations (clickable mini product cards), active promo codes, and **real `#AF-XXXXXX` order tracking**.

### 📦 Orders & Live Tracking
- Signed-in customers view full order history persisted in MongoDB Atlas.
- Anyone can track an order by ID with a visual fulfillment timeline: **`Placed → Packed → Shipped → Delivered`**.

### 🛡️ Executive Admin Studio (Role-Protected)
1. **Overview Analytics** — KPI cards (Gross Revenue, Avg. Order Value, Active Catalog, Community), **Revenue by Department** chart, **Order Fulfillment Funnel**, Recent Orders & **Low Stock Watchlist** (`+10` quick restock).
2. **Orders & Fulfillment** — Search, status filter pills, Order Detail modal, live status dropdowns, delete demo orders, and **CSV Export**.
3. **Products & Inventory CRUD** — Search, department filter, low-stock toggle, Add/Edit modal with photo presets, inline `±5` stock steppers & delete.
4. **Customers & Users** — View total orders & spend per user + toggle `customer ↔ admin` role (with self-demotion guard).
5. **Reviews Moderation** — Inspect & remove reviews from MongoDB Atlas.
6. **Journal Subscribers** — View newsletter signups, remove entries & **CSV Export**.
7. **Live Promo Codes** — Create, pause/activate, delete & monitor real usage/discount totals (immediately active in bag & checkout!).

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["React 19 + Vite UI<br/>(Framer Motion + Lucide)"] -->|REST JSON + JWT| E["Express.js API Server<br/>(Node.js 22)"]
    E -->|Mongoose ODM| M[("MongoDB Atlas<br/>aayush_fashion")]
    E -->|Static Assets| I["Verified Local Photography<br/>(/images)"]
```

---

## 📁 Project Structure

```text
aayush-fashion/
├── assets/
│   ├── images/              # 39 visually verified fashion product & editorial photos
│   └── screenshots/         # Optimized README showcase previews
├── client/                  # React 19 + Vite + Framer Motion frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── HeroSlider.jsx
│   │   │   ├── ProductCard.jsx
│   │   │   ├── DrawersAndModals.jsx
│   │   │   ├── Chatbot.jsx
│   │   │   ├── OrdersView.jsx
│   │   │   └── AdminDashboard.jsx
│   │   ├── api.js           # Fetch helper & JWT storage
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css       # Light/Dark luxury design system
│   ├── index.html
│   └── vite.config.js
├── server/                  # Node.js + Express + Mongoose backend
│   ├── config/
│   │   └── db.js            # Atlas connection, scrypt hashing, JWT & auto-seed
│   ├── models/
│   │   └── index.js         # User, Product, Order, Review, Newsletter, PromoCode
│   ├── seed/
│   │   └── catalog.js       # 34 curated products, hero slides, categories & reviews
│   ├── .env.example         # Environment variables template
│   ├── index.js             # Express REST APIs + SPA static hosting
│   └── package.json
├── .gitignore
├── LICENSE                  # MIT License
├── package.json             # Root monorepo scripts
├── render.yaml              # Render one-click deployment blueprint
└── README.md
```

---

## 🚀 Getting Started Locally

### 1. Clone the repository
```bash
git clone https://github.com/aayRJ23/aayush-fashion.git
cd aayush-fashion
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and add your MongoDB Atlas connection string:
```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/aayush_fashion?retryWrites=true&w=majority
JWT_SECRET=your-long-random-secret-key
```

### 3. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 4. Build & Run
```bash
npm run build   # Builds React frontend into client/dist
npm start       # Starts Express API + serves React app at http://127.0.0.1:5000
```
On first startup against an empty database, `server/config/db.js` automatically seeds **34 products**, **4 reviews**, **2 promo codes**, **2 sample orders**, and the **demo accounts**.

For active frontend development with hot reload:
```bash
# Terminal 1
npm run server

# Terminal 2
npm run client
```

---

## 🔑 Demo Credentials & Promo Codes

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `demo@aayushfashion.com` | `Demo@1234` |
| **Admin Studio** | `admin@aayushfashion.com` | `Admin@1234` |

- **Promo Codes:** `AAYUSH20` (`20% off`) · `WELCOME10` (`10% off`)
- **Sample Tracking IDs:** `#AF-854210` (*Shipped*) · `#AF-741902` (*Delivered*)

> **Note:** Payments are strictly **demo / simulated** — no real transactions are processed.

---

## 🔌 Core API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | API & MongoDB Atlas status |
| `GET` | `/api/storefront` | Public | Hero slides & department counts |
| `GET` | `/api/products` | Public | Filter, search & sort catalog |
| `POST` | `/api/auth/register` | Public | Register new customer |
| `POST` | `/api/auth/login` | Public | Sign in & receive JWT |
| `POST` | `/api/orders` | Public/Auth | Place demo order (server-side pricing) |
| `GET` | `/api/orders/track/:code` | Public | Track order by `#AF-XXXXXX` |
| `GET` | `/api/orders/mine` | Auth | Signed-in user order history |
| `GET` | `/api/promos/validate/:code` | Public | Validate active promo code |
| `POST` | `/api/reviews` | Auth | Submit review to MongoDB Atlas |
| `POST` | `/api/newsletter` | Public | Subscribe to journal |
| `POST` | `/api/chat` | Public | Live Atlas concierge replies |
| `GET/POST/PUT/DELETE` | `/api/admin/*` | **Admin** | Analytics, Orders, Inventory, Users, Reviews, Subscribers & Promos |

---

## 🔒 Security Highlights
- Password hashing via Node's built-in **`crypto.scryptSync`** with random 16-byte per-user salts & `timingSafeEqual`.
- Stateless **HMAC-SHA256 JWT** verification middleware with role-based access control (`admin` vs `customer`).
- **Server-side order total & promo validation** to prevent client-side price tampering.
- All secrets stored in `server/.env` and excluded via `.gitignore`.
- *Google Sign-In button is currently shown as a UI placeholder (`UNDER WORK`) pending OAuth Client ID setup.*

---

## 👨‍💻 Author

**Aayush Raj** ([@aayRJ23](https://github.com/aayRJ23)) — Full-Stack Developer  
Passionate about crafting clean, animated, user-first web experiences using **React**, **Node.js**, **Express**, and **MongoDB**.

---

## 📄 License
Licensed under the [MIT License](LICENSE). Built as a portfolio / showcase project — feel free to explore, fork, and adapt!
