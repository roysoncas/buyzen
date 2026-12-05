# BUYZEN — Current State

**Updated:** 2026-12-05  
**Status:** Phases 1–3 Deployed Live on GitHub + Vercel + Supabase

## Live Links
- **GitHub Repository:** `https://github.com/roysoncas/buyzen` (`main` branch, commit `a2f5f17`, `.env` safely excluded)
- **Live Storefront (Vercel):** `https://buyzen-eight.vercel.app/`
- **Live Admin Panel:** `https://buyzen-eight.vercel.app/admin/login`
- **Live Staff Panel:** `https://buyzen-eight.vercel.app/staff/login`

## Verified Live State
- **Database & Catalog:** 57 active products live in Supabase (`database_setup.sql`, `phase2_customer_migration.sql`, `phase3_staff_migration.sql` applied; automatic low-stock/out-of-stock trigger + backfill active).
- **End-to-End Purchase & Fulfillment Flow Verified:** Order `BZ-20261205-51F419` (`Logitech G502 HERO High-Performance Gaming Mouse`, `₹3,995.00`) placed via `/shop` → `/checkout`, tracked live in `/staff`, and transitioned through `pending → confirmed → processing → packed → shipped → delivered` in `/staff/orders`.
- **Vercel Deployment Verified:** `frontend/vercel.json` SPA rewrites active; `/`, `/staff/login`, and `/admin/login` all verified HTTP `200` with `0` console/page errors and live Supabase data loaded.
- **Recommended Supabase Auth Setting:** Add `https://buyzen-eight.vercel.app/**` to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs** (and set Site URL to `https://buyzen-eight.vercel.app`) for production password recovery emails.
