# BUYZEN — Current State

**Updated:** 2026-12-07  
**Active Phase:** Phase 4 (Step 8) — Razorpay Server-Verified Payments, Webhooks, Refunds, GST Engine, Invoices & Production Configuration — **Code, SQL & Unit Tests Complete; External Dashboard Secrets & Live SQL Execution Pending User Action**

## Live Links
- **GitHub Repository:** `https://github.com/roysoncas/buyzen`
- **Live Storefront (Vercel):** `https://buyzen-eight.vercel.app/`
- **Live Admin Panel:** `https://buyzen-eight.vercel.app/admin/login` (includes `/admin/payments` & 7-section `/admin/settings`)
- **Live Staff Panel:** `https://buyzen-eight.vercel.app/staff/login`

## Phase 4 Verification Summary
- **Automated Unit Tests (`node --test tests/phase4.test.mjs`):** `8/8` passed (Indian state codes, 0/5/12/18/28% GST slabs, inclusive/exclusive, intra-state CGST+SGST vs inter-state IGST, prorated coupon discounts + shipping GST, unregistered 0-GST safety, distinct Checkout/Webhook HMAC-SHA256 verification, production `VITE_APP_URL` validation).
- **Production Vite Build (`npm.cmd run build`):** Passed (`2,007` modules transformed, `BUILD_EXIT=0`).
- **SQL Integrity (`phase4_production_payments_gst_invoices.sql`):** `DOLLARS=18` (`EVEN=True`), `TOP_LEVEL_IFS=0`, `10` new RLS tables, private `invoices` bucket, browser `customer_record_payment` revoked.
- **Security Audit:** Zero server secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`) or hardcoded keys in `frontend/src/`.

## Remaining External / Manual Steps (Blocked on User Dashboard Credentials)
1. Run `c:\buyzen\phase4_production_payments_gst_invoices.sql` in **Supabase SQL Editor** (`phase4_tables_ready = 10`, `indian_states_seeded = 37`, `private_invoices_bucket_ready = 1`, `phase4_rpcs_ready = 4`).
2. Add server-only secrets in **Vercel → Settings → Environment Variables** (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, optional `RESEND_API_KEY`) and push/redeploy.
3. Configure **Supabase Auth → URL Configuration** (`Site URL = https://buyzen-eight.vercel.app`, Redirect URLs `https://buyzen-eight.vercel.app/**`).
4. Configure **Razorpay Test-Mode Webhook** (`https://buyzen-eight.vercel.app/api/razorpay-webhook`) and execute the live Test-Mode payment/webhook/refund checklist in `.ai/TESTING.md`.
