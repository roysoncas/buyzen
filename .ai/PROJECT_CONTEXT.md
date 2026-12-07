# Project Context

## Identity and purpose
- Project: BUYZEN
- Type: Multi-brand electronics e-commerce platform (Phase 1 Admin Panel + Phase 2 Customer Storefront + Phase 3 Staff Panel & Management System)
- Purpose: MCA academic project
- Budget target: ₹0; use free tiers (Supabase Free tier + local Vite dev) and verify limits/fees
- Market: India-wide
- Currency: INR (₹)
- Languages: English and Hindi
- Future: adapt/convert into an Android application

## Business model
Own inventory initially. Multi-brand means selling electronics from multiple product manufacturers/brands, not third-party marketplace sellers.

## Catalogue
Mobiles (Android phones, iPhones, tablets); Computers (laptops, desktops, monitors); Computer Accessories (keyboards, mouse, chargers, USB hubs); Gaming (gaming laptops, gaming mouse, keyboards, controllers); Audio (headphones, earphones, speakers); Smart Devices (smartwatches, fitness bands); Networking (Wi-Fi routers, network adapters, network switches).

## Implemented Phases
- **Phase 1 — Admin Panel (`/admin/*`):** Super Admin & authorized console for catalogue, multi-image/variant management, atomic inventory, GST, coupons, orders, customers, staff/RBAC, banners, shipping, and settings.
- **Phase 2 — Customer Storefront (`/`):** Complete customer shopping experience (homepage, categories/brands, search/filters, PDP gallery/variants, cart, wishlist, compare, auth, Indian address book, checkout, order detail timeline, support/policies).
- **Phase 3 — Staff Panel & Management System (`/staff/*`):** Role-enforced operational workspace (`/staff/login`, `/staff`, `/staff/tasks`, `/staff/notifications`, `/staff/orders`, `/staff/products`, `/staff/inventory`, `/staff/delivery`, `/staff/support`, `/staff/finance`, `/staff/reports`, `/staff/profile`), individual permission overrides (`grant`/`deny`), task assignments, support cases, manual delivery queue, staff work summaries, and admin monitoring extensions.
- **Phase 4 (Implemented — Pending External Dashboard Secrets):** Server-verified Razorpay Checkout, Webhooks, Full/Partial Refunds, Payment Reconciliation, Centralized GST Engine (0/5/12/18/28%, inclusive/exclusive, prorated coupon discounts, shipping tax), Sequential Immutable Invoices & PDF Downloads, Shipping Methods/PIN Rules, 7-Section Admin Business Settings, and Production URL (`VITE_APP_URL`) Configuration.
- **Deferred (Pending Explicit Approval):** Live Razorpay mode activation, Cash on Delivery (`cod_enabled = FALSE` default), Shiprocket live courier API integration, and AI shopping assistant.

## Technology Stack (Confirmed)
- **Frontend:** React 19, Vite 6, JavaScript, HTML, CSS, Tailwind CSS 4 (`frontend/`)
- **Backend & Database:** Supabase (PostgreSQL, Supabase Auth, Row Level Security, Storage, PostgreSQL RPCs)
- **Tooling:** Google Antigravity
- **Superseded (do not use):** Python Flask, MySQL/MariaDB, Next.js, TypeScript in frontend.
- **Brand asset:** `Ref/BUYZEN Smart Shopping Logo.png` (copied to `frontend/public/brand/buyzen-logo.png`).

## Design
Follow `Ref/DESIGN.md`: "Confident Modern Tech Marketplace" — crisp white/light surfaces, deep navy (`#071326`/`#071827`) sidebar/accents, electric blue interactive states, Inter + Manrope typography, Light/Dark theme toggle, WCAG 2.2 AA accessibility, and reduced-motion support.
