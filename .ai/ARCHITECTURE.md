# Architecture

## Status
**Phase 1 Admin Panel (`/admin/*`), Phase 2 Customer Storefront (`/`), and Phase 3 Staff Panel (`/staff/*`) Implemented & Build-Verified** (2026-12-04). Additive `phase3_staff_migration.sql` is ready for manual execution in Supabase SQL Editor.

## Confirmed Technology Stack
- **Frontend:** React 19 + Vite 6 + JavaScript + Tailwind CSS 4 + React Router 7 + Lucide Icons (`frontend/`)
- **Backend Platform:** Supabase (PostgreSQL 15+, Supabase Auth, Row Level Security, Supabase Storage, PL/pgSQL `SECURITY DEFINER` RPCs)
- **Database Delivery:** Consolidated `c:\buyzen\database_setup.sql` (Sections 1–27) + standalone additive `c:\buyzen\phase2_customer_migration.sql` & `c:\buyzen\phase3_staff_migration.sql`

## Frontend Architecture (`frontend/src/`)
- `lib/` & `hooks/` — Shared Supabase client, INR/IST formatters, Storage helpers, Light/Dark theme, English/Hindi i18n, and toast notifications.
- `components/ui/` — Shared accessible primitives (`Badge`, `Button`, `Card`, `DataTable`, `FeedbackStates`, `FormFields`, `Modal`) reused across Admin, Customer, and Staff portals.
- **Phase 2 Customer Storefront (`features/storefront/`, `/`):** Store layout, homepage, category/brand pages, shop/search, PDP, deals, cart, wishlist, compare, checkout, customer auth, account hub, order detail timeline, support (with real customer ticket submission), and policy pages.
- **Phase 3 Staff Portal (`features/staff_portal/`, `/staff/*`):**
  - `auth/StaffLoginPage.jsx` (no public signup; recovery supported) & `auth/ProtectedStaffRoute.jsx` (blocks customers & disabled accounts).
  - `StaffLayout.jsx` (sidebar strictly hides unpermitted modules; shows recipient notification badge).
  - `services/staffService.js` (RPC wrappers for profile, tasks, delivery, product change requests, support tickets, and admin monitoring).
  - Role-tailored `StaffDashboardPage`, `StaffTasksPage`, `StaffNotificationsPage`, `StaffOrdersPage`, `StaffProductsPage`, `StaffInventoryPage`, `StaffDeliveryPage`, `StaffSupportPage`, `StaffFinancePage`, `StaffReportsPage`, and `StaffProfilePage`.
- **Phase 1 Admin Panel (`features/`, `/admin/*`):** All 15 modules plus Phase 3 monitoring extensions in `StaffPage.jsx` (individual overrides, task assignment, staff performance/logs), `OrdersPage.jsx` (staff order assignment), and `ProductsPage.jsx` (change-request approval queue + sample catalogue pack importer).

## Security & Authorization Boundaries
1. **Strict Precedence Engine (`has_admin_permission`):** Disabled account/profile → `FALSE`; `super_admin` → `TRUE`; Admin-only capabilities (`staff.manage`, `staff.monitor`, `tasks.manage`, `settings.write`, `taxes.write`, `orders.override`) → locked from non-super-admins; Individual `deny` → `FALSE`; Individual `grant` → `TRUE`; Role default (`role_permissions`).
2. **Column-Level Triggers:** `protect_orders_financial_columns()` blocks direct PostgREST tampering with financial snapshots, `payment_status`, or `order_status`; `protect_products_restricted_columns()` blocks direct `mrp`, `selling_price`, `tax_category_id`, and `archived_at` mutations unless holding `products.pricing` / `products.archive` or running inside `admin_review_product_change`.
3. **Audit & Notification Isolation:** `activity_logs` selects are scoped to `actor_id = auth.uid()` unless `staff.monitor` / `super_admin`; `staff_notifications` are strictly scoped by `recipient_id = auth.uid()`; internal `support_ticket_notes` (`is_internal = TRUE`) are hidden from customers by RLS.
4. **No Secret Leakage:** 0 occurrences of `service_role`, `flask`, `mysql`, or `razorpay` in `frontend/src/`.


## Phase 4 Architecture (Payments, GST, Invoices & Production URLs)
- **Trusted Payment Backend (`frontend/api/`):** Vercel Serverless Functions (`_lib/server.js`, `razorpay-order.js`, `razorpay-verify.js`, `razorpay-webhook.js`, `razorpay-refund.js`, `razorpay-reconcile.js`, `invoice-url.js`, `config-status.js`) authenticate Supabase JWTs, enforce strict CORS allowlisting, read authoritative integer-paise amounts exclusively from PostgreSQL, verify distinct Checkout & Webhook HMAC-SHA256 signatures, deduplicate webhooks via `razorpay_webhook_events`, and finalize payments/invoices via `service_role` RPCs.
- **GST Engine:** Centralized PostgreSQL calculation inside `customer_preview_checkout` / `customer_place_order` (mirrored for unit testing in `src/lib/gstEngine.js`) prorating order-level coupon discounts across line items, supporting inclusive/exclusive modes, normalizing Indian state codes (`indian_states`), and optionally taxing shipping.
- **Invoice PDFs:** Concurrency-safe sequential numbering (`invoice_number_sequences`) + immutable `invoices` snapshots rendered into Tax Invoices (when GST-registered) or Non-GST Order Receipts via lazy-loaded `jspdf` (`src/lib/invoicePdf.js`) + private `invoices` Storage signed URLs.
- **Canonical Production URLs:** Centralized `src/lib/appUrls.js` validates `VITE_APP_URL` (HTTPS, non-localhost, no trailing path in production) for all auth, email, invoice, and order tracking links.
