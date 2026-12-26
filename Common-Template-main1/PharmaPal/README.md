# PharmaPal — Smart Pharmacy Inventory & Expiry Management System

A full-stack, responsive web application built for small pharmacies to manage medicine inventory, scan barcodes, track 30/60/90-day expiry windows, prevent expired medicine sales, receive automated reorder suggestions, record sales with real-time stock updates, manage suppliers, and export downloadable PDF & Excel reports.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Recharts, Lucide Icons
- **Barcode Scanning:** `html5-qrcode` (camera-based EAN-13/UPC/Code 128/QR) + USB scanner / manual entry
- **Exports:** `jspdf` + `jspdf-autotable` (PDF reports), `xlsx` / SheetJS (Excel reports)
- **Backend:** Node.js, Express.js, JWT authentication, `bcryptjs` password hashing, role-based access (`owner`, `pharmacist`)
- **Database:** Relational SQLite (`node:sqlite` built into Node.js — zero external DB setup required)

## Quick Start

```powershell
cd PharmaPal

# 1. Start the backend API (auto-creates & seeds SQLite database on first run)
npm run dev:server

# 2. In a second terminal, start the React frontend
npm run dev:client
```

Or build the frontend once and serve the entire app from Express on `http://localhost:5000`:

```powershell
cd PharmaPal
npm run build
npm start
```

- Frontend dev URL: `http://localhost:5173`
- Backend API URL: `http://localhost:5000/api`
- Database file: `PharmaPal/server/data/pharmapal.db` (schema: `PharmaPal/server/src/schema.sql`)

## Demo Login Accounts

| Role | Email | Password | Access |
|------|-------|----------|--------|
| **Owner (Admin)** | `owner@pharmapal.local` | `admin123` | Full access including Settings, Staff Management, and Supplier deletion |
| **Pharmacist** | `pharmacist@pharmapal.local` | `pharma123` | Inventory, Barcode Scanner, Expiry, Reorder, Sales, Suppliers, Reports, Notifications |

## Key Features Implemented

1. **Dashboard:** Total medicines, total stock quantity, nearing expiry (30/60/90d), expired stock alerts, low-stock count, daily/weekly/monthly sales summaries, 14-day revenue vs. profit chart, expiry breakdown pie chart, category stock bar chart, recent sales, and urgent watchlists.
2. **Medicine Inventory Management:** Add, edit, view, and delete medicines with barcode, category, manufacturer, batch number, purchase/selling price, quantity, min/target stock, expiry date, supplier, and rack location. Search, multi-facet filtering, sorting, stock movement history, and Excel export.
3. **Barcode Scanner:** Camera-based barcode reader + USB keyboard-wedge scanner & manual entry, quick test barcode buttons, automatic medicine lookup, registration flow for unregistered barcodes, and instant add/deduct/set stock updates.
4. **Expiry Management:** Automated classification into Safe Stock, ≤ 30 days, 31–60 days, 61–90 days, and Expired Stock. One-click disposal for expired batches, strict checkout safeguard blocking expired sales, and PDF/Excel report exports.
5. **Smart Reorder Suggestions:** Priority-ranked reorder recommendations based on minimum/target stock levels and expired stock replacement, estimated budget calculation, Excel export, and one-click pending Purchase Order creation.
6. **Sales Management (POS + History):** Record sales with live cart, discount & estimated profit calculation, automatic stock deduction, strict HTTP 400 block if an expired batch is submitted, and searchable daily/weekly/monthly sales history with invoice detail modal.
7. **Supplier Management:** Add/edit/delete suppliers, link medicines and categories, record Pending/Received purchase orders (marking Received automatically increments inventory stock), and export supplier purchase reports.
8. **Reports & Analytics:** Sales (daily/weekly/monthly/all), Medicine Stock Valuation, Near-Expiry & Expired, Low-Stock, and Supplier-Wise Purchase reports — all with preview tables, charts, and downloadable PDF & Excel exports.
9. **Notifications & Alerts:** Live alerts for expired batches, near-expiry warnings, and low/out-of-stock medicines with unread badge count, type filtering, dismiss/mark-all-read, and deep links to review pages.
10. **Settings:** Store profile, currency symbol, customizable expiry warning windows (30/60/90 days), default min/target stock levels, password updates, and owner-only role-based staff account management.

## API Overview

- `POST /api/auth/login` · `POST /api/auth/register` · `GET /api/auth/me` · `GET/POST/DELETE /api/auth/users`
- `GET /api/dashboard`
- `GET/POST/PUT/DELETE /api/medicines` · `GET /api/medicines/barcode/:barcode` · `POST /api/medicines/:id/adjust-stock`
- `GET/POST /api/sales` · `GET /api/sales/:id`
- `GET/POST/PUT/DELETE /api/suppliers` · `GET/POST /api/suppliers/purchases` · `PATCH /api/suppliers/purchases/:id/receive`
- `GET /api/reports/{sales|stock|expiry|low-stock|suppliers}`
- `GET /api/alerts` · `POST /api/alerts/mark-read` · `GET /api/alerts/reorder-suggestions`
- `GET/PUT /api/settings`
