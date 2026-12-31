# BUYZEN — Full Project Exhibition & Technical Guide

> **Tagline:** *Shop Smarter. Live Better.*
> **Type:** Multi-Brand Electronics E-Commerce Platform (India · INR `₹` · English / हिंदी)
> **Academic Context:** MCA Major Project — Exhibition & Viva Reference Dossier
> **Live Production Website:** https://buyzen-eight.vercel.app/
> **GitHub Repository:** https://github.com/roysoncas/buyzen (`main` branch)
> **Latest Build Commit:** `8de8551`

---

## 1. Project Overview

**BUYZEN** is a full-stack, multi-brand electronics e-commerce platform built for the Indian market (`INR ₹`), combining **three role-separated portals** inside one unified web application:

| Portal | URL Path | Target Users |
| --- | --- | --- |
| **Customer Storefront** | `/` | Guests & registered shoppers (browse, search, compare, wishlist, cart, Razorpay checkout, GST breakdown, PDF invoices, order tracking) |
| **Staff Operations Portal** | `/staff` | Employees with granular RBAC permissions & individual grant/deny overrides (tasks, orders, products, inventory, delivery, support, finance, reports) |
| **Admin Command Console** | `/admin` | Super Admin & authorized managers (full catalog, brands, categories, suppliers, inventory ledger, orders, payments/refunds/webhooks, GST & tax slabs, shipping & PIN codes, coupons, banners, staff RBAC, business settings) |

### Core Design Identity — *Obsidian-Titanium Precision Hardware*
- **Dark Mode (Default):** Deep Obsidian-Slate ground (`#0B0F17`), warm brushed-titanium surfaces (`#131A26`), crisp off-white ink (`#F4F6FA`), Electric Acid-Lime signal accent (`#B8FF2C`), and Hyper-Amber deal/alert signal (`#FF6B2C`).
- **Light Mode (Toggleable):** Brushed Anodized Aluminum ground (`#F1F2EE`), clean blueprint banners (`#F8F9F6` / `#ECEFE9`), and crisp `#111412` hairline borders.
- **Typography:** `Space Grotesk` (editorial display headings), `Plus Jakarta Sans` (UI body), and `JetBrains Mono` (`tabular-nums` for `₹` prices, SKUs, stock telemetry, and hardware spec trays).
- **Motion System:** GPU-only (`transform`, `opacity`, `border-color`), `180–220ms` `cubic-bezier(0.22, 1, 0.36, 1)`, wrapped in `@media (hover: hover) and (pointer: fine)` with full `prefers-reduced-motion` compliance.

---

## 2. Complete Technology Stack (Verified from `package.json`)

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| **Frontend Framework** | React | `^19.1.0` |
| **Build Tool & Dev Server** | Vite | `^6.3.5` (built with `vite v6.4.6`, code-split lazy routes) |
| **Routing** | React Router DOM | `^7.6.1` |
| **Styling & Design System** | Tailwind CSS (`@tailwindcss/vite`) | `^4.1.7` + CSS Custom Properties (`tokens.css`) |
| **Iconography** | Lucide React | `^0.511.0` |
| **PDF Invoice Generation** | jsPDF | `^4.2.1` (client downloadable & printable GST / Non-GST receipts) |
| **Backend / Serverless APIs** | Vercel Serverless Functions | Node.js ESM (`frontend/api/*.js`) |
| **Database & BaaS** | Supabase (PostgreSQL + Auth + Storage) | `@supabase/supabase-js ^2.49.8` |
| **Authentication** | Supabase Auth | Email/Password, Google OAuth, Password Recovery, JWT Bearer tokens |
| **Database Security** | PostgreSQL RLS + Security Definer RPCs | 49 core tables with Row Level Security + column-protection triggers |
| **Payment Gateway** | Razorpay Standard Checkout + Orders + Refunds + Webhooks | Test/Live mode switchable, HMAC-SHA256 Checkout & Webhook signatures |
| **Transactional Email** | Nodemailer (Google Gmail SMTP) + optional Resend API | `nodemailer ^10.6.4` (`smtp.gmail.com:465` SSL), full audit logging |
| **Hosting & CI/CD** | Vercel + GitHub (`roysoncas/buyzen`) | Auto-deploy on `git push origin main` |
| **Automated Testing** | Node Test Runner (`node:test`) | `frontend/tests/phase4.test.mjs` (`8/8` passing) |

---

## 3. System Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Browser Client (React 19 + Vite 6 + Tailwind 4)"]
    SF["Customer Storefront (/)"]
    ST["Staff Portal (/staff)"]
    AD["Admin Console (/admin)"]
    PDF["jsPDF Invoice Engine"]
  end

  subgraph Vercel["Vercel Edge & Serverless APIs (/api/*)"]
    ORD["POST /api/razorpay-order"]
    VER["POST /api/razorpay-verify"]
    WH["POST /api/razorpay-webhook (Raw Body HMAC)"]
    REF["POST /api/razorpay-refund"]
    REC["POST /api/razorpay-reconcile"]
    INV["GET/POST /api/invoice-url"]
    EML["POST /api/test-email"]
    CFG["GET /api/config-status (Redacted Flags)"]
  end

  subgraph Supabase["Supabase Platform (PostgreSQL + Auth + Storage)"]
    AUTH["Supabase Auth (JWT / Google OAuth)"]
    DB["PostgreSQL (49 Core Tables + RLS + Triggers + RPCs)"]
    STG["Supabase Storage (Product Images & Private Invoices Bucket)"]
  end

  subgraph External["External Integrations"]
    RZP["Razorpay Gateway (Orders / Checkout / Refunds / Webhooks)"]
    SMTP["Google Gmail SMTP (smtp.gmail.com:465)"]
  end

  Client --> AUTH
  Client --> DB
  Client --> STG
  SF --> ORD
  SF --> VER
  AD --> REF
  AD --> REC
  AD --> EML
  AD --> CFG
  Client --> INV
  ORD --> RZP
  VER --> RZP
  RZP --> WH
  REF --> RZP
  REC --> RZP
  VER --> DB
  WH --> DB
  REF --> DB
  VER --> SMTP
  WH --> SMTP
  REF --> SMTP
  EML --> SMTP
```

---

## 4. How the Entire Project Works (End-to-End Workflows)

### A. Customer Shopping & Discovery Flow
1. **Storefront Home (`/`):** Loads active categories, brands, products, scheduled campaign banners, and live coupons from Supabase. Features an asymmetric split editorial hero (theme-aware dark Obsidian / light Aluminum blueprint), horizontal snap-scrolling 7-department strip, and hardware-spec product cards.
2. **Instant Search & Keyboard Shortcuts:** Press **`/`** anywhere to focus the debounced search bar (`250ms`), navigate suggestions with `↑`/`↓`/`Enter`/`Esc`, and review recent search chips.
3. **Product Cards & Spec Callouts:** Hovering (desktop) reveals real database specifications (`specifications`, `warranty_info`, `SKU`, category), a pulsing live stock dot (`STK XX`), **`+ Quick Add`**, **Compare**, and **Wishlist** actions.
4. **Compare, Wishlist & Guest-to-Account Cart:** Guests can build a cart/wishlist locally in `localStorage`. On sign-in, `customer_merge_cart` RPC merges items safely into PostgreSQL after validating live stock.
5. **Authentication UX:** Supports Email/Password Sign-In, Sign-Up (with duplicate-email detection & canonical `emailRedirectTo`), Show/Hide password eye toggles on every password field, Forgot/Reset Password routed to `https://buyzen-eight.vercel.app/reset-password`, and Google OAuth.

### B. Server-Verified Razorpay Checkout & Webhook Flow
1. **Order Placement (`customer_place_order` RPC):** Validates Indian delivery address, stock availability, active coupon rules, prorated discounts, GST (`CGST + SGST` intra-state vs `IGST` inter-state), and shipping tax strictly in PostgreSQL — **the browser never sets the payable amount**.
2. **Razorpay Order Creation (`POST /api/razorpay-order`):** Authenticates Supabase Bearer JWT, fetches `orders.grand_total` directly from PostgreSQL, converts to integer **paise**, calls Razorpay Orders API, stores `razorpay_order_id`, and creates a `payment_attempts` audit row.
3. **Payment Checkout (`razorpayService.js`):** Launches Razorpay Standard Checkout (`#0B0F17` themed modal) supporting UPI/QR, Cards, Netbanking, Wallets, EMI/Pay Later (COD disabled by default unless enabled in Admin Settings). Includes an in-modal retry fix so switching payment methods after a failed attempt still verifies properly.
4. **Signature Verification (`POST /api/razorpay-verify`):** Verifies HMAC-SHA256 `order_id|payment_id` signature using `RAZORPAY_KEY_SECRET` (timing-safe comparison), fetches live payment state from Razorpay, and invokes `service_role`-only `internal_finalize_razorpay_payment` to atomically:
   - Mark payment `paid` (never treats `authorized` as `paid`)
   - Confirm order and finalize stock ledger changes
   - Allocate a gap-free sequential invoice number via row-locked `invoice_number_sequences` (e.g. `BZ-2026-000001`)
   - Trigger idempotent order/payment confirmation email via Gmail SMTP
5. **Webhook Idempotency (`POST /api/razorpay-webhook`):** Reads raw request bytes (`bodyParser: false`), verifies `X-Razorpay-Signature` with `RAZORPAY_WEBHOOK_SECRET`, deduplicates via `razorpay_webhook_events(event_id)`, and handles `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`.
6. **Refunds & Reconciliation (`POST /api/razorpay-refund` & `/api/razorpay-reconcile`):** Authorized staff can initiate full/partial refunds (validated against captured balance), sync mismatched states from Razorpay, and inspect webhook/reconciliation audit logs in `/admin/payments`.

### C. GST Calculation Engine & PDF Invoices
- Supports all Indian GST slabs: **`0%`, `5%`, `12%`, `18%`, `28%`** in both **tax-inclusive** and **tax-exclusive** modes.
- Resolves seller & buyer place-of-supply across all **37 canonical Indian States/UTs** (`indian_states` table):
  - **Intra-state:** `CGST + SGST` (split 50/50)
  - **Inter-state:** `IGST` (100%)
- **Honest Compliance Default:** `is_gst_registered = FALSE` by default — until a legal business name, state, and verified 15-character GSTIN are saved in Admin Settings, BUYZEN issues clear **Non-GST Order Receipts** with ₹0 GST (never fabricating a fake GSTIN).
- **Immutable Snapshots & PDFs:** Previously issued invoices never change if a product price or tax rate is edited later. Customers and Admins can **View**, **Print**, and **Download PDF** invoices generated with `jsPDF`.

### D. Transactional Email System (Google Gmail SMTP)
- Built in `frontend/api/_lib/server.js` using `nodemailer` (`smtp.gmail.com:465`, SSL/TLS) with a 16-character Google App Password stored strictly in Vercel server env vars (`SMTP_PASS`).
- Automatically strips spaces from App Passwords, enforces Gmail `From` compatibility, supports optional Resend API fallback, and logs every email (`sent`, `failed`, or `skipped_unconfigured`) into `email_notification_logs`.
- Admins can test live email delivery in 1 click via **`POST /api/test-email`** under **`/admin/settings` → G. Email**.

### E. Admin Panel & Staff Operations Portal (RBAC)
- **Staff Roles & Overrides:** Granular permission system (`role_permissions` + per-user `staff_permission_overrides` grant/deny).
- **Inline Role Assignment:** Dropdown directly inside `/admin/customers` and `/admin/staff` to assign/revoke staff roles safely.
- **Change Request & Trigger Protection:** Database trigger `protect_products_restricted_columns()` prevents unauthorized edits to `mrp`, `selling_price`, `tax_category_id`, or `archived_at` unless the caller holds `products.pricing` / `products.archive`, Super Admin status, or a transaction-local `trusted_rpc` context.
- **Business Settings (`/admin/settings`):** 7-tab command console covering Business Profile/GSTIN, Payments (with redacted live server-secret badges), Tax/GST, Invoices, Shipping, Regional (`VITE_APP_URL` validator), and Email (SMTP test tool).

---

## 5. Complete Project Folder & File Structure

```text
c:\buyzen\
├── database_setup.sql                          # Master Phase 1–3 PostgreSQL schema + triggers + RPCs
├── phase2_customer_migration.sql               # Customer storefront tables, cart merge & RLS
├── phase3_staff_migration.sql                  # Staff RBAC, tasks, support tickets & column triggers
├── phase4_production_payments_gst_invoices.sql # Phase 4: Razorpay, webhooks, refunds, GST, invoices, shipping, email logs
├── phase4_razorpay_migration.sql               # Preliminary Phase 4 Razorpay schema
├── optional_cap_test_prices_below_50k.sql      # Reversible Test-Mode price cap (< ₹50,000) with backup table
├── SUPABASE_SETUP_GUIDE.md                     # Supabase setup instructions
├── README.md                                   # Project overview & quickstart
├── BUYZEN_EXHIBITION_GUIDE.md                  # This complete exhibition & viva guide
├── .ai/                                        # Structured engineering memory (14 documentation files)
│   ├── ARCHITECTURE.md, DATABASE_SCHEMA.md, DEPLOYMENT.md, DECISIONS.md
│   ├── CURRENT_STATE.md, PROGRESS.md, TASKS.md, TESTING.md
│   ├── DEVELOPMENT_LOG.md, DEVELOPMENT_RULES.md, FILE_MAP.md
│   └── PROJECT_CONTEXT.md, BUGS_AND_ISSUES.md, README.md
└── frontend/
    ├── index.html                              # Space Grotesk, Plus Jakarta Sans & JetBrains Mono fonts
    ├── package.json                            # Dependencies & build scripts
    ├── vercel.json                             # SPA rewrite excluding /api/*
    ├── vite.config.js                          # Vite + Tailwind v4 configuration
    ├── .env.example                            # Public + commented server-only env template
    ├── public/brand/buyzen-logo.png            # Official BUYZEN logo asset
    ├── tests/phase4.test.mjs                   # 8 automated unit tests (GST, HMAC, URL validation)
    ├── api/                                    # Hardened Vercel Serverless Functions
    │   ├── _lib/server.js                      # Auth, strict CORS, Razorpay API, HMAC & Nodemailer SMTP helpers
    │   ├── config-status.js                    # Redacted backend secret readiness flags (Admin-only)
    │   ├── invoice-url.js                      # Authenticated invoice access / signed URL helper
    │   ├── razorpay-order.js                   # Authoritative server-side order creation (integer paise)
    │   ├── razorpay-verify.js                  # Checkout HMAC-SHA256 verification + finalize + email
    │   ├── razorpay-webhook.js                 # Raw-body webhook HMAC verification + idempotent sync
    │   ├── razorpay-refund.js                  # Admin partial/full refund initiation + email
    │   ├── razorpay-reconcile.js               # Manual payment reconciliation against Razorpay API
    │   └── test-email.js                       # Admin-only live SMTP verification endpoint
    └── src/
        ├── main.jsx                            # React root entrypoint
        ├── App.jsx                             # All Storefront, Staff & Admin lazy-loaded routes
        ├── index.css                           # Blueprint grid, corner marks, GPU hover & motion rules
        ├── styles/tokens.css                   # Dark Obsidian + Light Aluminum CSS custom properties
        ├── hooks/useToast.jsx                  # Global toast notifications
        ├── lib/
        │   ├── appUrls.js                      # Canonical VITE_APP_URL validator & link builders
        │   ├── formatters.js                   # INR ₹ formatter, IST dates, slugify, image upload helper
        │   ├── gstEngine.js                    # Centralized 0/5/12/18/28% CGST/SGST/IGST engine
        │   ├── i18n.jsx                        # English & Hindi (हिंदी) translation provider
        │   ├── invoicePdf.js                   # jsPDF downloader & printable HTML invoice builder
        │   ├── razorpayService.js              # Server-backed Razorpay Checkout SDK loader & retry fix
        │   ├── supabaseClient.js               # Supabase client initialization & error formatter
        │   └── theme.jsx                       # Light / Dark mode provider (persisted)
        ├── components/
        │   ├── layout/AdminLayout.jsx          # Admin Panel sidebar & top bar
        │   └── ui/                             # Badge, Button, Card, DataTable, FeedbackStates, FormFields (+ PasswordInput), Modal
        └── features/
            ├── auth/                           # AuthContext, LoginPage, ProtectedAdminRoute
            ├── storefront/ (19 JSX files)      # StoreLayout, StoreHomePage, ShopPage, CategoriesDirectoryPage,
            │                                   # CategoryDetailPage, BrandDetailPage, ProductDetailPage, DealsPage,
            │                                   # ProductCard, CartPage, ComparePage, WishlistPage, CheckoutPage,
            │                                   # CustomerAuthPage, AccountPage, OrderDetailPage, SupportPage,
            │                                   # PolicyPage, StoreContext + PaymentModeSelector + services/
            ├── staff_portal/ (11 pages)        # StaffLayout, StaffLoginPage, ProtectedStaffRoute,
            │                                   # Dashboard, Tasks, Notifications, Orders, Products, Inventory,
            │                                   # Delivery, Support, Finance, Reports, Profile
            └── [16 Admin modules]              # dashboard, products, brands, categories, suppliers, inventory,
                                                # taxes, promotions (coupons), orders, payments, customers,
                                                # staff, banners, shipping, settings, notifications
```

---

## 6. Database Schema Overview (49 Core Tables + 1 Optional Backup)

| Domain | Tables |
| --- | --- |
| **Users & RBAC** | `user_profiles`, `staff_roles`, `staff_permissions`, `role_permissions`, `staff_members`, `staff_permission_overrides` |
| **Catalogue & Media** | `brands`, `categories`, `products`, `product_images`, `product_variants`, `product_variant_options`, `attribute_definitions`, `attribute_values`, `product_change_requests` |
| **Inventory & Supply** | `suppliers`, `stock_movements` (atomic negative-stock-safe ledger) |
| **Shopping & Engagement** | `cart_items`, `wishlist_items`, `recently_viewed_products`, `customer_addresses`, `product_reviews`, `homepage_banners`, `coupons` |
| **Orders & Shipping** | `orders`, `order_items`, `order_status_history`, `shipping_settings`, `shipping_methods`, `serviceable_pincodes`, `shipment_records` |
| **Payments & Refunds** | `payment_records`, `payment_attempts`, `refunds`, `razorpay_webhook_events`, `payment_reconciliation_logs` |
| **GST, Invoices & Config** | `tax_categories`, `indian_states` (37 seeded states/UTs), `invoices`, `invoice_number_sequences`, `business_settings` |
| **Operations & Audits** | `staff_tasks`, `staff_task_history`, `support_tickets`, `support_ticket_notes`, `admin_notifications`, `staff_notifications`, `activity_logs`, `email_notification_logs` |
| **Optional Utility** | `products_price_backup_pre50k` (RLS-protected backup created by test price-cap SQL) |

---

## 7. Key Security Highlights (Great for Judges!)

1. **Zero Client-Trusted Pricing:** Checkout totals, coupons, GST, and Razorpay order amounts (`amountPaise`) are computed strictly inside PostgreSQL & Vercel Serverless Functions — browser tampering cannot lower prices.
2. **Direct Browser Payment Blocked:** Direct `EXECUTE` permission on `customer_record_payment` was revoked; only `service_role`-verified server functions can finalize a payment as `paid`.
3. **Distinct HMAC Verification:** Checkout callback signatures use `RAZORPAY_KEY_SECRET` (`order_id|payment_id`), while webhooks verify **raw bytes** (`bodyParser: false`) with `RAZORPAY_WEBHOOK_SECRET` using timing-safe comparison (`crypto.timingSafeEqual`).
4. **Strict Secrets Separation:** `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `SMTP_PASS` live strictly in Vercel server env vars (zero `VITE_` exposure, zero `.env` files committed in Git).
5. **PostgreSQL Row Level Security (RLS) + Column Triggers:** Customers only see their own orders, invoices, and addresses; staff access strictly follows assigned permissions; `protect_products_restricted_columns()` guards price/GST/archive edits.
6. **Idempotent Processing:** Duplicate Razorpay webhooks or retried callbacks never double-confirm orders, double-deduct stock, issue duplicate invoices, or send duplicate emails.

---

## 8. 5-Minute Live Exhibition Demo Script

1. **Minute 1 — Visual Identity & Light/Dark Theme:** Open `https://buyzen-eight.vercel.app/` in Dark Mode (`#0B0F17` Obsidian + `#B8FF2C` Acid-Lime). Toggle Sun/Moon to show the theme-aware **Aluminum Blueprint Light Mode**. Hover a product card to demonstrate the **GPU-only 200ms spec tray & `+ Quick Add`**. Toggle **EN / हिंदी**.
2. **Minute 2 — Search, Compare & Product Detail:** Press **`/`**, search a product, inspect its detail page gallery & zoom modal, add 2 products to **Compare**, and open the **Cart Drawer**.
3. **Minute 3 — Checkout, GST & Razorpay Test Payment:** Checkout an item (`< ₹50,000` in Test Mode), show the real-time GST / Non-GST & shipping breakdown, pay via Razorpay Test Mode UPI **`success@razorpay`**, and watch automatic confirmation + **Download PDF Invoice** (`BZ-2026-...`).
4. **Minute 4 — Gmail SMTP Proof:** Show the live **BUYZEN Order Confirmation email** in Gmail sent via `buyzeneight@gmail.com` SMTP (and `/admin/settings` → **G. Email** → green `Configured` badge).
5. **Minute 5 — Admin Command Center & Staff RBAC:** Open `/admin` (inventory health bar + paid revenue), `/admin/payments` (verified transaction + webhook event log + refund/reconcile tools), `/admin/customers` (inline role dropdown), and `/staff` (role-scoped operations portal).

---

## 9. Top Viva / Judge Q&A Cheat Sheet

- **Q: Why Supabase + Vercel Serverless instead of a separate Express server?**
  *A:* Eliminates idle server cost and ops overhead while keeping privileged secrets (`service_role`, Razorpay Secret, SMTP password) strictly server-side in stateless Node.js endpoints, paired with PostgreSQL RLS + atomic RPC transactions for financial safety.
- **Q: What if the user closes their browser right after paying in Razorpay?**
  *A:* The server-to-server `POST /api/razorpay-webhook` endpoint verifies the raw HMAC signature independently of the browser session, deduplicates by `event_id`, finalizes the payment/order/invoice atomically, and emails the customer.
- **Q: How do you prevent duplicate invoice numbers when two customers pay at the exact same millisecond?**
  *A:* `invoice_number_sequences` allocates sequential numbers using PostgreSQL row-level locking (`FOR UPDATE`) inside the finalization transaction.
- **Q: Why does Test Mode reject payments above ₹50,000?**
  *A:* New/Test-Mode Razorpay merchant accounts commonly enforce a ₹50,000 per-transaction limit (especially on UPI/Wallets/Netbanking). BUYZEN calculates exact paise correctly, preserves in-modal retry callbacks, shows a helpful high-value notice (`≥ ₹50,000`), and supports raising limits in Razorpay Dashboard for Live Mode.
- **Q: Why are invoices labeled "Non-GST Order Receipt" by default?**
  *A:* To avoid legally falsely claiming a GSTIN before the business is officially GST-registered. Once a verified legal name, state, and 15-character GSTIN are saved in Admin Settings, the engine automatically switches to CGST+SGST / IGST Tax Invoices.

---

## 10. Verification & Test Status

| Check | Result |
| --- | --- |
| **Automated Unit Tests (`node --test tests/phase4.test.mjs`)** | `8/8` passed (0 failures) — GST 0/5/12/18/28%, intra/inter-state, inclusive/exclusive, prorated coupons, unregistered fallback, HMAC Checkout & Webhook tamper rejection, `VITE_APP_URL` HTTPS validator |
| **Production Build (`vite build`)** | Passed — `2,007` modules transformed, `0` errors |
| **Git Secret Hygiene** | `0` `.env` files tracked, `0` hardcoded Razorpay secrets |
| **Live Production URL** | `https://buyzen-eight.vercel.app/` (commit `8de8551`) |
| **Live Email SMTP** | Verified via Google Gmail SMTP (`smtp.gmail.com:465`, `buyzeneight@gmail.com`) |
| **Live Razorpay Test Checkout** | Verified working end-to-end below account ₹50,000 cap (webhook + retry callback fix deployed) |
