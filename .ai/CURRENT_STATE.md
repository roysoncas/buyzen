# BUYZEN — Current State

**Updated:** 2026-12-05  
**Active Phase:** Phase 3 — Staff Panel & Management System (`/staff/*`) — Live SQL Applied, Build Verified

## Verified Live & Local State
- **Local Dev Server:** Running via Vite (`http://127.0.0.1:5173/`, `vite v6.4.6`). Verified HTTP `200` on `/`, `/deals`, `/admin/coupons`, and `/staff/login`.
- **Production Build:** `npm.cmd run build` passes (`1,755` modules transformed, exit code `0`).
- **Database & Catalog:**
  - 57 active products live in Supabase (`2 low-stock`, `1 out-of-stock`).
  - `database_setup.sql`, `phase2_customer_migration.sql`, and `phase3_staff_migration.sql` (including `notify_product_stock_threshold()` + `trg_products_stock_alert` + backfill) applied live; 3 unread stock alerts confirmed in Admin topbar bell.
- **Coupons & Promotions (`CouponsPage.jsx`):**
  - Added one-click **Seed Starter Coupons** pack (`WELCOME10`, `SAVE500`, `TECH1500`, `AUDIO15`, `FESTIVE12`), local IST `datetime-local` edit conversion, and end-date >= start-date validation.
  - Ready for one-click seeding in `/admin/coupons`.
- **Notifications (`NotificationsPage.jsx`):**
  - Shows total + unread counts and direct `"View Activity Audit Log (N)"` button in empty notifications state.

## Remaining Live / Browser Verification
1. Open `http://127.0.0.1:5173/admin/coupons` and click **Seed Starter Coupons** (or create custom coupons), then verify them on `/deals` and `/checkout`.
2. Provision test employee accounts in Supabase Auth Dashboard + assign roles in `/admin/staff` (`order_manager`, `inventory_manager`, `product_manager`, `support_agent`, `finance`).
3. Verify `/staff/*` interactively in browser (or enable Chrome remote debugging via `chrome://inspect/#remote-debugging` if you want automated browser QA to run).
