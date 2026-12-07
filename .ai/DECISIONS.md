# Decisions Register

Use statuses: Confirmed, Proposed, Open, Rejected, Superseded. Include date, source, rationale and affected components.

| ID | Decision | Status | Notes |
|---|---|---|---|
| D-001 | Brand name BUYZEN | Confirmed | User requirement |
| D-002 | Multi-brand electronics store | Confirmed | Own inventory initially; not a third-party marketplace |
| D-003 | India-wide, INR, English + Hindi | Confirmed | User requirement |
| D-004 | Python Flask backend | Superseded by D-021 | Superseded on 2026-12-03 by Supabase |
| D-005 | MySQL database | Superseded by D-021 | Superseded on 2026-12-03 by Supabase PostgreSQL |
| D-006 | Google Antigravity coding tool | Confirmed | User selected |
| D-007 | Frontend framework | Superseded by D-022 | Originally Open; finalized to React + Vite + JavaScript + Tailwind CSS |
| D-008 | Hosting provider | Open | Deferred to production phase (Phase 1 excludes deployment) |
| D-009 | Budget target ₹0 | Confirmed | Prefer free tiers (Supabase Free tier + local Vite dev) |
| D-010 | Manual order status updates initially | Confirmed | Automatic courier tracking excluded |
| D-011 | Razorpay | Confirmed (Deferred) | Excluded from Phase 1; `payment_records` placeholder prepared |
| D-012 | Shiprocket | Confirmed preference (Deferred) | Excluded from Phase 1 |
| D-013 | GST registration | Open | Unknown; `is_gst_registered = false` and zero tax rates seeded |
| D-014 | Staff role permissions | Superseded by D-024 | Approved least-privilege matrix for 6 roles (2026-12-03) |
| D-015 | Android adaptation in future | Confirmed | Supabase Auth/Postgres/Storage directly reusable by Android app |
| D-016 | Candidate Next.js frontend | Superseded by D-022 | Explicitly excluded by Phase 1 Master Prompt |
| D-017 | React + Vite (TypeScript) frontend | Superseded by D-022 | Replaced by JavaScript per Phase 1 Master Prompt Section 3 |
| D-018 | Approved BUYZEN logo asset | Confirmed | `Ref/BUYZEN Smart Shopping Logo.png` -> `frontend/public/brand/buyzen-logo.png` |
| D-019 | Monorepo Flask + MySQL structure | Superseded by D-021/D-023 | Legacy `backend/` & `scripts/` removed on 2026-12-03 |
| D-020 | Flask REST API (`/api/v1`) | Superseded by D-021 | Replaced by Supabase PostgREST + PostgreSQL RPCs + RLS |
| D-021 | Supabase backend (Auth, PostgreSQL, RLS, Storage) | Confirmed | 2026-12-03 — User instruction + Phase 1 Master Prompt |
| D-022 | React + Vite + JavaScript + Tailwind CSS Admin Panel | Confirmed | 2026-12-03 — Phase 1 Master Prompt Section 3 & approved plan |
| D-023 | Single consolidated root `database_setup.sql` (25 sections) | Confirmed | 2026-12-03 — Executed manually by user in Supabase SQL Editor |
| D-024 | Least-privilege 6-role RBAC permission matrix | Confirmed | 2026-12-03 — Approved via `phase1_discovery_and_plan.md`; enforced via PostgreSQL RLS |
| D-025 | Paid sales rule (`payment_status = 'paid'` excl. cancelled/refunded) | Confirmed | 2026-12-03 — Approved via `phase1_discovery_and_plan.md`; enforced in `admin_get_dashboard_stats()` |
| D-026 | 11-state order lifecycle + audited Super Admin override | Confirmed | 2026-12-03 — Approved via `phase1_discovery_and_plan.md`; enforced in `admin_update_order_status()` |
| D-027 | Variant-level stock + no negative stock (`CHECK >= 0` + atomic RPC) | Confirmed | 2026-12-03 — Approved via `phase1_discovery_and_plan.md`; enforced in `admin_adjust_stock()` |
| D-028 | Standalone additive `phase2_customer_migration.sql` (synced to Section 26 of `database_setup.sql`) | Confirmed | 2026-12-04 — Approved via `phase2_inspection_and_plan.md`; preserves all Phase 1 live data |
| D-029 | Phase 2 checkout places `pending` / `unpaid` orders without Razorpay | Confirmed | 2026-12-04 — Never falsely marks unpaid orders paid; payment gateway deferred |
| D-030 | Protect `orders.admin_notes` via `customer_list_orders` & `customer_get_order_detail` RPCs | Confirmed | 2026-12-04 — Drops broad direct customer SELECT on `orders` |
| D-031 | Omit fake newsletter signup on storefront homepage | Confirmed | 2026-12-04 — No email subscription backend configured in Phase 2 |
| D-032 | Server-computed GST (`₹0` while `is_gst_registered = false`) | Confirmed | 2026-12-04 — Computes CGST+SGST / IGST in checkout RPCs only when explicitly configured |
| D-033 | Separate Staff Portal at `/staff/*` with `StaffLayout` & `/staff/login` | Confirmed | 2026-12-04 — Keeps staff operations separate from `/admin/*` and `/` (`phase3_inspection_and_plan.md`) |
| D-034 | 6-step RBAC precedence (`inactive -> super_admin -> admin_lock -> deny -> grant -> role`) | Confirmed | 2026-12-04 — Enforced inside `has_admin_permission()` and `staff_permission_overrides` |
| D-035 | Product Manager pricing/archive protection + `product_change_requests` queue | Confirmed | 2026-12-04 — Enforced via `protect_products_restricted_columns()` trigger & `admin_review_product_change` RPC |
| D-036 | Staff Auth provisioned via Supabase Auth Dashboard + Admin `/admin/staff` (no public staff signup) | Confirmed | 2026-12-04 — Preserves ₹0 budget and keeps `service_role` out of browser |
| D-037 | Real database-backed support tickets (`support_tickets` + `/support` customer form) | Confirmed | 2026-12-04 — Internal staff notes hidden from customers via RLS |

Add new decisions rather than silently editing history. If a decision is superseded, mark the old one Superseded and link the replacement.

| D-038 | Phase 4 Trusted Backend Runtime | Vercel Serverless Functions (`frontend/api/*.js`) with server-only env vars | Auto-deploys cleanly on existing Vercel project; Supabase Edge Function parity documented in `DEPLOYMENT.md` |
| D-039 | Browser Payment Write Revocation | Revoked `authenticated` execute on `customer_record_payment`; finalized strictly via `service_role` RPC | Guarantees zero browser requests can mark an order paid without server HMAC/webhook verification |
| D-040 | Cash on Delivery Default | `business_settings.cod_enabled = FALSE` by default | Follows Phase 4 Section 8; admin toggle exists if explicitly approved later |
| D-041 | Non-GST vs GST Tax Invoice Gate | Issue `order_receipt` (Non-GST) until `is_gst_registered = TRUE` + valid 15-char GSTIN + Legal Name saved | Prevents false GST tax invoice issuance before registration is confirmed |
| D-042 | Sequential Invoice Allocation | Row-locked `invoice_number_sequences` (default prefix `BZ-2026-`) + unique partial index on issued order invoices | Prevents duplicate invoice numbers under concurrent callbacks/webhooks and never reuses cancelled numbers |
| D-043 | Transactional Emails | Optional Resend API (`RESEND_API_KEY` server-only) with `email_notification_logs` log-only fallback | Zero broken flows when email provider is not yet configured; zero SMTP/API secrets in browser |
