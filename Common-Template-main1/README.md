# PharmaPal — Smart Pharmacy Inventory & Expiry Management System

> A full-stack web and Android application designed for small and independent pharmacies to manage medicine inventory, scan barcodes, track 30/60/90-day expiry windows, prevent expired medicine sales, automate reorder suggestions, record sales, manage suppliers, and export PDF & Excel business reports.

---

## Table of Contents

- [Overview](#overview)
- [Major Features](#major-features)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Project Folder Structure](#project-folder-structure)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Running Locally](#running-locally)
- [Building & Installing the Android APK](#building--installing-the-android-apk)
- [Demo Accounts](#demo-accounts)
- [API Endpoints](#api-endpoints)
- [Screenshots](#screenshots)
- [Future Enhancements](#future-enhancements)
- [Developer Information](#developer-information)

---

## Overview

**PharmaPal** helps pharmacy owners and pharmacists reduce medicine wastage, eliminate accidental sales of expired batches, avoid stockouts, and streamline daily counter operations. It pairs a responsive **React + Tailwind CSS** interface with a **Node.js + Express + SQLite** REST backend, and is also packaged as an installable **Android APK** via **Capacitor** with camera-based barcode scanning and configurable backend server routing.

---

## Major Features

### 1. Dashboard & Live Analytics
- Real-time KPI cards for **Total Medicines**, **Total Stock Quantity** (with retail valuation), **Nearing Expiry** (30/60/90-day breakdown), **Expired Stock** (cost at risk), and **Low-Stock Alerts**.
- **Daily, Weekly (7-day), and Monthly (30-day)** sales revenue and estimated profit summaries.
- Interactive **Recharts** visualizations: 14-day Revenue vs. Profit area chart, Expiry Health donut chart, and Stock Quantity by Category bar chart.
- Urgent expiry and low-stock watchlists plus recent sales feed.

### 2. Medicine Inventory Management
- Full CRUD (Add, View, Edit, Delete) storing medicine name, barcode (EAN/UPC), category, manufacturer, batch number, purchase price, selling price, quantity, minimum/target stock levels, expiry date, supplier, and rack location.
- Multi-facet search and filtering by name, barcode, batch, manufacturer, category, expiry window, and stock status, plus sorting.
- Per-medicine audit trail of stock movements (`in`, `out`, `adjustment`, `sale`, `purchase`, `expired_removal`).
- One-click **Excel** export of filtered inventory.

### 3. Barcode Scanning (`html5-qrcode`)
- Live **device camera** barcode scanning (EAN-13, UPC, Code 128, QR) plus **USB barcode scanner / manual entry**.
- Automatic lookup by barcode; one-click registration modal when a scanned barcode is not yet in the database.
- Quick stock adjustment controls (`Receive +`, `Deduct -`, `Set Exact`) with reason logging and session scan history.

### 4. Medicine Expiry Tracking & Checkout Safeguard
- Automatic classification into **Safe Stock (> 90 days)**, **Near-Expiry (<= 30, 31–60, 61–90 days)**, and **Expired Stock**.
- **Hard checkout block:** Both the Point-of-Sale UI and `POST /api/sales` backend strictly prevent expired batches from being sold.
- One-click disposal workflow for expired batches and downloadable **PDF & Excel** expiry reports.

### 5. Smart Reorder Suggestions
- Automatically identifies medicines at or below their configured minimum stock level (or expired batches needing replacement).
- Computes priority (`Critical`, `High`, `Medium`), suggested reorder quantity based on target stock levels, and estimated order budget.
- One-click creation of a **Pending Purchase Order** directly from a recommendation row, plus Excel export.

### 6. Sales Management (POS & History)
- Interactive Point-of-Sale cart with customer name, payment method (`Card`, `Cash`, `UPI / Digital`, `Insurance Co-pay`), discounts, and live estimated profit calculation.
- Automatic stock deduction and stock-movement logging on every completed sale.
- Searchable Daily / Weekly / Monthly / All-Time sales history with detailed invoice modals.

### 7. Supplier Management & Purchase Orders
- Manage vendor contact details, supplied categories, and notes.
- Record **Pending** or **Received** purchase orders with multi-line medicine items; marking an order as **Received** automatically increments medicine stock quantities.
- Export supplier-wise purchase reports.

### 8. Reports & Analytics (PDF & Excel)
- Dedicated report views for **Sales** (daily/weekly/monthly/all), **Medicine Stock Valuation**, **Near-Expiry & Expired**, **Low-Stock**, and **Supplier-Wise Purchases**.
- Client-side export to formatted **PDF** (`jspdf` + `jspdf-autotable`) and **Excel** (`.xlsx` via SheetJS).

### 9. Notifications & Alerts
- Live alert feed for expired batches, near-expiry warnings, and low/out-of-stock medicines with unread badge counter, category filters, dismiss/mark-all-read persistence, and deep links.

### 10. Settings & Role-Based Access Control (RBAC)
- JWT authentication with `owner` (Admin) and `pharmacist` roles.
- Customizable pharmacy profile, currency symbol (`$`, `₹`, `€`, `£`), expiry warning thresholds (30/60/90 days), default min/target stock levels, password change, and owner-only staff account management.

---

## Tech Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `6.0.7`, Tailwind CSS `3.4.17`, React Router DOM `6.28.1`, Lucide React `0.469.0` |
| **Charts** | Recharts `2.15.0` |
| **Barcode Scanner** | `html5-qrcode` `2.3.8` |
| **Report Exports** | `jspdf` `2.5.2`, `jspdf-autotable` `3.8.4`, `xlsx` `0.18.5` |
| **Backend** | Node.js, Express `4.21.2`, `cors` `2.8.5`, `dotenv` `16.4.7` |
| **Auth & Security** | `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3` |
| **Database** | Built-in Node.js SQLite (`node:sqlite` / `DatabaseSync`) |
| **Android Packaging** | Capacitor `9.2.1` (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`), Gradle `9.8.2` |

---

## Database Schema

Defined in `PharmaPal/server/src/schema.sql` and automatically initialized and seeded on first server start:

- `users` — Staff accounts and roles (`owner`, `pharmacist`)
- `suppliers` — Vendor contact details and supplied categories
- `medicines` — Inventory items, barcodes, batches, pricing, stock thresholds, and expiry dates
- `sales` & `sale_items` — POS invoices, totals, discounts, and estimated profit
- `purchases` & `purchase_items` — Supplier purchase orders (`Pending`, `Received`, `Cancelled`)
- `stock_movements` — Full stock audit log per medicine
- `settings` — Pharmacy profile, currency, and alert thresholds
- `notification_reads` — Read/dismissed state for inventory alerts

---

## Project Folder Structure

```text
Common-Template-main1/
├── README.md                              # Root project documentation
├── PharmaPal/                             # Main PharmaPal application
│   ├── package.json                       # Root scripts for server & client
│   ├── README.md                          # App-level quick reference
│   ├── release/
│   │   └── app-release.apk                # Built Android APK (5.53 MB)
│   ├── server/
│   │   ├── package.json                   # Express backend dependencies
│   │   ├── data/
│   │   │   └── pharmapal.db               # Auto-generated SQLite database
│   │   └── src/
│   │       ├── index.js                   # Express app, static hosting & /download/app-release.apk
│   │       ├── db.js                      # SQLite connection, transactions & settings helper
│   │       ├── schema.sql                 # Relational SQLite schema
│   │       ├── seed.js                    # Initial demo data seeder
│   │       ├── auth.js                    # JWT & role-based access middleware
│   │       ├── utils.js                   # Expiry classification & stock enrichment
│   │       └── routes/                    # REST API route modules
│   │           ├── auth.js
│   │           ├── dashboard.js
│   │           ├── medicines.js
│   │           ├── sales.js
│   │           ├── suppliers.js
│   │           ├── reports.js
│   │           ├── alerts.js
│   │           └── settings.js
│   └── client/
│       ├── package.json                   # React + Capacitor dependencies
│       ├── capacitor.config.json          # Capacitor appId (com.pharmapal.app) & config
│       ├── vite.config.js                 # Vite dev server & /api proxy
│       ├── tailwind.config.js             # Pharma blue/teal theme tokens
│       ├── index.html
│       ├── dist/                          # Production web bundle
│       ├── android/                       # Capacitor Android native project (Gradle)
│       └── src/
│           ├── App.jsx                    # Protected routes & navigation
│           ├── api.js                     # Web & Capacitor-aware API client
│           ├── index.css                  # Tailwind styles & components
│           ├── context/
│           │   ├── AuthContext.jsx
│           │   └── ToastContext.jsx
│           ├── components/
│           │   ├── Layout.jsx             # Sidebar navigation & topbar
│           │   ├── MedicineModal.jsx
│           │   └── UI.jsx
│           ├── utils/
│           │   ├── export.js              # PDF & Excel export helpers
│           │   └── format.js              # Currency, date & badge helpers
│           └── pages/
│               ├── Login.jsx
│               ├── Dashboard.jsx
│               ├── Inventory.jsx
│               ├── BarcodeScanner.jsx
│               ├── ExpiryManagement.jsx
│               ├── ReorderSuggestions.jsx
│               ├── SalesManagement.jsx
│               ├── SupplierManagement.jsx
│               ├── Reports.jsx
│               ├── Notifications.jsx
│               └── Settings.jsx
├── assets/
│   └── screenshots/                       # Placeholders/folder for app screenshots
├── apk/                                   # Template release artifact directory
├── setup/                                 # Template automation scripts
└── Source-Code/                           # Template placeholder directory
```

---

## Prerequisites

- **Node.js** (with built-in `node:sqlite` support, e.g., Node.js 22.5+ / verified on `v26.15.1`)
- **npm** (`v11+`)
- **For Android APK builds only:** Java JDK (tested with JDK 24) and Android SDK (`platform-tools`, `platforms;android-37.0`, `build-tools;37.0.0`)

---

## Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/sanjeevee25bsccs-cell/Common-Template-main1.git
   cd Common-Template-main1/PharmaPal
   ```

2. **Install backend and frontend dependencies:**
   ```bash
   npm run install:all
   ```
   *(Or install separately: `npm --prefix server install` and `npm --prefix client install`.)*

3. **Optional — Seed the SQLite database manually:**
   The server automatically creates `server/data/pharmapal.db` and seeds demo data on first launch. You can also run:
   ```bash
   npm --prefix server run seed
   ```

---

## Running Locally

### Option A: Production Mode (Single Server — Recommended)
Build the React frontend and serve both the UI and API from Express on port `5000`:

```bash
cd PharmaPal
npm run build
npm start
```
Open **http://localhost:5000** in your browser.

### Option B: Development Mode (Hot Reload)
Run the backend and Vite frontend in two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd PharmaPal
npm run dev:server

# Terminal 2 — React + Vite UI (http://localhost:5173, proxies /api to :5000)
cd PharmaPal
npm run dev:client
```

---

## Building & Installing the Android APK

PharmaPal uses **Capacitor** (`com.pharmapal.app`) to package the web build into an Android APK.

1. **Build the web bundle and sync Android assets:**
   ```bash
   cd PharmaPal/client
   npm run cap:sync
   ```

2. **Compile the debug APK with Gradle:**
   ```powershell
   cd PharmaPal/client/android
   .\gradlew.bat assembleDebug
   ```
   The compiled APK is generated at `PharmaPal/client/android/app/build/outputs/apk/debug/app-debug.apk` and copied to `PharmaPal/release/app-release.apk`.

3. **Install & Connect on Android:**
   - Install `PharmaPal/release/app-release.apk` via USB (`adb install -r PharmaPal/release/app-release.apk`) or download it directly while the server is running from `http://<YOUR_PC_LAN_IP>:5000/download/app-release.apk`.
   - Ensure your phone is on the same Wi-Fi network as the backend PC. On the Android login screen, tap **Server → Change** if you need to update the backend IP address.

---

## Demo Accounts

| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Owner (Admin)** | `owner@pharmapal.local` | `admin123` | Full access including Settings, Staff Management, and Supplier deletion |
| **Pharmacist** | `pharmacist@pharmapal.local` | `pharma123` | Inventory, Barcode Scanner, Expiry, Reorder, Sales, Suppliers, Reports, Notifications |

*(One-click quick-fill buttons for both roles are available on the login screen.)*

---

## API Endpoints

- **Auth:** `POST /api/auth/login` · `POST /api/auth/register` · `GET /api/auth/me` · `POST /api/auth/change-password` · `GET/POST/DELETE /api/auth/users`
- **Dashboard:** `GET /api/dashboard`
- **Medicines:** `GET/POST /api/medicines` · `GET/PUT/DELETE /api/medicines/:id` · `GET /api/medicines/barcode/:barcode` · `POST /api/medicines/:id/adjust-stock`
- **Sales:** `GET/POST /api/sales` · `GET /api/sales/:id`
- **Suppliers & Purchases:** `GET/POST/PUT/DELETE /api/suppliers` · `GET/POST /api/suppliers/purchases` · `PATCH /api/suppliers/purchases/:id/receive`
- **Reports:** `GET /api/reports/sales` · `GET /api/reports/stock` · `GET /api/reports/expiry` · `GET /api/reports/low-stock` · `GET /api/reports/suppliers`
- **Alerts & Reorder:** `GET /api/alerts` · `POST /api/alerts/mark-read` · `GET /api/alerts/reorder-suggestions`
- **Settings & Health:** `GET/PUT /api/settings` · `GET /api/health` · `GET /download/app-release.apk`

---

## Screenshots

> Add screenshots of the running web and Android app into `assets/screenshots/` and update the image paths below.

| Dashboard | Medicine Inventory |
| :---: | :---: |
| ![Dashboard Placeholder](assets/screenshots/01-dashboard.png) | ![Inventory Placeholder](assets/screenshots/02-inventory.png) |

| Barcode Scanner | Expiry Management |
| :---: | :---: |
| ![Barcode Scanner Placeholder](assets/screenshots/03-barcode-scanner.png) | ![Expiry Management Placeholder](assets/screenshots/04-expiry-management.png) |

| Sales Management (POS) | Reports & Analytics |
| :---: | :---: |
| ![Sales POS Placeholder](assets/screenshots/05-sales-pos.png) | ![Reports Placeholder](assets/screenshots/06-reports.png) |

---

## Future Enhancements

- Signed release APK (`assembleRelease`) with a production keystore for distribution.
- Cloud-hosted backend deployment over HTTPS so mobile devices can connect outside the local Wi-Fi network.
- Automated email/SMS/push notifications for critical 30-day expiry and out-of-stock alerts.
- Multi-branch pharmacy inventory synchronization and GST/tax invoice customization.
- Offline-first local caching on Android with background sync when connectivity resumes.

---

## Developer Information

- **Developer:** `sanjeevee25bsccs-cell`
- **Email:** `sanjeevee.25bsccs@kprcas.ac.in`
- **Repository:** [sanjeevee25bsccs-cell/Common-Template-main1](https://github.com/sanjeevee25bsccs-cell/Common-Template-main1)
