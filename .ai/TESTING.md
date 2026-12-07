# BUYZEN — Verification & Testing Log

## Phase 3 Automated Checks Executed (Pre-Live-SQL)
1. **Production Frontend Build (`npm.cmd run build`):**
   - Tool: `vite v6.4.6` in `c:\buyzen\frontend`
   - Result: Passed (1,755 modules transformed, exit code 0).
2. **Static Security Scan (`frontend/src`):**
   - Verified zero forbidden strings (`service_role`, `flask`, `mysql`, `razorpay`, `SUPABASE_SERVICE_ROLE_KEY`).
   - Verified no public staff signup form or unguarded client-only role trust.
3. **PostgreSQL Migration Structural Audit (`phase3_staff_migration.sql`):**
   - Balanced dollar-quoting: `dollars=40` (`even=True`, `final_inside_dollar=False`).
   - Top-level `IF` statements outside PL/pgSQL blocks: `0`.
   - RLS enabled tables in Phase 3: `8`.
   - Explicit `REVOKE ALL` / `GRANT EXECUTE TO authenticated` blocks: `11` / `11`.
4. **Local Vite Server & Supabase Anon Health Check:**
   - Verified `/staff/login` serves HTTP 200 locally and Supabase REST anon checks pass for public storefront tables (45 active products live pre-Phase-3 SQL).

## Automated Browser QA Status (Phase 3)
- 2026-12-04: Browser subagent (`1d75af81-959a-42c5-94f7-e2fbc5c1e062`) returned `RESOURCE_EXHAUSTED (code 429)`.
- 2026-12-05: Browser subagent (`cceba037-3e7f-410e-afe6-c3fdbe18bb7f`) could not connect to Chrome (`DevToolsActivePort` missing / Chrome remote debugging not active).
- Local Vite build (`1,755` modules, exit code `0`) and HTTP `200` checks on `/`, `/deals`, `/admin/coupons`, and `/staff/login` passed on 2026-12-05. Live interactive role-by-role browser QA remains pending manual testing or enabling `chrome://inspect/#remote-debugging`.

## Manual Post-SQL QA Checklist
- [ ] **SQL Verification Query:** `phase3_tables_ready = 8`, `total_rls_tables = 39`, `staff_avatar_bucket_ready = 1`.
- [ ] **Auth & Inactive Lockout:** Sign in via `/staff/login` with active staff account -> works; deactivate in `/admin/staff` -> active session loses access immediately; customer login -> blocked on `/staff/*`; Forgot Password recovery email triggers cleanly.
- [ ] **6-Step RBAC Precedence:** Test individual `deny` override blocks even if role grants; individual `allow` override grants even if role omits; `super_admin` and admin-only permissions (`staff.manage`, `admin.settings`, `coupons.manage`, `cms.manage`) stay blocked for non-super-admins.
- [ ] **Product Restricted Fields:** Verify `product_manager` editing price/MRP/tax submits `product_change_requests` instead of mutating `products` directly, and Super Admin approval in `/admin/products` applies atomically.
- [ ] **Support Isolation:** Verify customer submits ticket at `/support`; `support_agent` sees customer profile/order context and adds `public` + `internal` notes; customer sees `public` replies only.
- [ ] **Responsive UI:** Check `/staff/*` routes across desktop (`1440px`) and mobile (`375px`).


---

## Phase 4 (Step 8) Verification Results (2026-12-07)

### Automated Checks Executed & Passed
1. **Unit Tests (`node --test frontend/tests/phase4.test.mjs`):** `8/8` passed (`0` failed, `109.8ms`):
   - Indian state code normalization (`Karnataka` / `29` / `KA` / `Maharashtra` / `New Delhi`).
   - 0%, 5%, 12%, 18%, 28% GST slabs (exclusive intra-state CGST+SGST, IGST = 0).
   - Inter-state IGST only (CGST = SGST = 0).
   - GST-inclusive pricing deriving taxable value without double-taxing.
   - Multi-slab prorated coupon discount allocation + shipping GST + integer paise totals.
   - Unregistered / missing GSTIN safe zero-GST behavior.
   - Distinct Razorpay Checkout vs Webhook HMAC-SHA256 verification & tamper rejection.
   - Production `VITE_APP_URL` HTTPS / non-localhost / no-trailing-path validation.
2. **Production Build (`npm.cmd run build`):** Passed (`vite v6.4.6`, `2,007` modules transformed in `3.13s`, exit code `0`).
3. **SQL Structural Audit (`phase4_production_payments_gst_invoices.sql`):** `DOLLARS=18` (`EVEN=True`, `FINAL_INSIDE=False`), `TOP_LEVEL_IFS=0`, `10` new RLS tables.
4. **Static Secret Scan:** Zero server secrets or hardcoded Razorpay keys in `frontend/src/` or `frontend/dist/`.

### Blocked / Pending Live External Dashboard Verification
*(Cannot execute until user runs `phase4_production_payments_gst_invoices.sql` in Supabase and configures server-only secrets in Vercel + Razorpay Test Webhook)*:
- [ ] Live Razorpay Test-Mode Checkout: successful payment, failed payment, cancellation, pending/authorized payment.
- [ ] Live Webhook delivery: delayed webhook, duplicate webhook idempotency, invalid webhook signature `401` rejection.
- [ ] Live Full & Partial Refund initiation + refund balance cap enforcement + refund webhook sync.
- [ ] Live Reconciliation against Razorpay API in `/admin/payments`.
- [ ] Live Production Auth flows on `https://buyzen-eight.vercel.app` (signup, verification, password reset redirect, login/logout).
