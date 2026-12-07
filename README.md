# BUYZEN — Multi-Brand Electronics E-Commerce Platform

BUYZEN is an India-wide multi-brand electronics e-commerce platform built as an MCA academic project on a ₹0 budget target (INR `₹`, English & हिंदी, structured for future Android adaptation).

## Implemented Phases
- **Phase 1 — Admin Panel (`/admin/*`) & Supabase PostgreSQL Foundation:** 15 role-protected modules (`Dashboard`, `Products`, `Images`, `Variants`, `Brands`, `Categories`, `Suppliers`, `Inventory`, `GST Taxes`, `Coupons`, `Orders`, `Customers`, `Staff & RBAC`, `Banners`, `Shipping`, `Settings`, `Notifications`), 27 core tables, 4 Storage buckets, and atomic PostgreSQL RPCs.
- **Phase 2 — Customer-Facing E-Commerce Website (`/`):** Complete responsive storefront with accessible hero carousel, live debounced search dropdown, category/subcategory & brand browsing (`/categories`, `/category/:slug`, `/brand/:slug`), filterable shop & search (`/shop`, `/search`), product detail gallery with lightbox zoom & variant switching (`/product/:slug`), deals & coupons (`/deals`), dedicated cart (`/cart`), wishlist (`/wishlist`), comparison (`/compare`), customer auth (`/login`, `/register`, `/forgot-password`, `/reset-password`), account hub with Indian address book & order timeline (`/account/*`), server-verified checkout (`/checkout`), and support/policy pages (`/support`, `/policies/:type`).
- **Phase 3 — Staff Panel & Management System (`/staff/*`):** Permission-scoped internal workspace for authorized employees (`Order Manager`, `Inventory Manager`, `Product Manager`, `Support Agent`, `Finance / Accounts`, `Super Admin`) featuring 6-step PostgreSQL RBAC precedence + individual `allow`/`deny` overrides, role-tailored dashboard, staff task assignments & history, recipient-scoped notifications, order fulfillment, stock operations, product change approval queue, delivery shipments, real customer support tickets, read-only GST/finance reports, work history, and Admin monitoring in `/admin/staff`.
- **Phase 4 — Razorpay Payments, GST Engine, Invoices & Production Config (`/admin/payments`, `/admin/settings`, `frontend/api/*`):** Hardened server-verified Razorpay Checkout, raw-body Webhook verification & idempotency, Full/Partial Refunds, Payment Reconciliation, centralized Indian GST calculation engine, sequential immutable Tax Invoices / Non-GST Order Receipts with PDF downloads (`jspdf`), Shipping Methods & PIN code rules, 7-section Business Settings (COD disabled by default), and centralized `VITE_APP_URL` production redirects.

*(Live Razorpay activation, Cash on Delivery, and Shiprocket live courier API remain disabled/deferred until explicitly approved. See `.ai/DEPLOYMENT.md` for full setup & dashboard instructions.)*

## Technology Stack
- **Frontend:** React 19 + Vite 6 + JavaScript + HTML + CSS + Tailwind CSS 4 (`frontend/`)
- **Backend & Database:** Supabase (PostgreSQL, Supabase Auth, Row Level Security, Storage, PL/pgSQL RPCs)
- **Database Scripts:** [database_setup.sql](database_setup.sql) (full 27-section setup), [phase2_customer_migration.sql](phase2_customer_migration.sql) (standalone additive Phase 2 migration), and [phase3_staff_migration.sql](phase3_staff_migration.sql) (standalone additive Phase 3 migration)

## Setup Steps

### 1. Run Database SQL in Supabase (Manual)
- **New Supabase project:** Run [database_setup.sql](database_setup.sql) in **Supabase Dashboard → SQL Editor** and follow [SUPABASE_SETUP_GUIDE.md](SUPABASE_SETUP_GUIDE.md) to bootstrap your first Super Admin user.
- **Existing Phase 1 Supabase project:** Run [phase2_customer_migration.sql](phase2_customer_migration.sql) and then [phase3_staff_migration.sql](phase3_staff_migration.sql) in **Supabase Dashboard → SQL Editor** (100% additive and idempotent; preserves all existing data).

### 2. Configure Frontend Environment Variables
In `c:\buyzen\frontend`:
```powershell
Copy-Item .env.example .env
```
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) from **Supabase Dashboard → Project Settings → API**.
> **Security Rule:** NEVER place `service_role` in `frontend/.env` and NEVER commit `.env`.

### 3. Run Locally
```powershell
cd c:\buyzen\frontend
npm.cmd install
npm.cmd run dev
```
- **Customer Website:** `http://127.0.0.1:5173/`
- **Admin Panel:** `http://127.0.0.1:5173/admin/login`
- **Staff Panel:** `http://127.0.0.1:5173/staff/login`

### 4. Production Build Verification
```powershell
cd c:\buyzen\frontend
npm.cmd run build
```
