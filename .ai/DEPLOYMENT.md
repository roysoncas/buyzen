# BUYZEN – Production Deployment & Configuration Guide

This guide clearly separates **what is already implemented in code** from **manual steps you must perform in external dashboards** (Supabase, Vercel, Razorpay, and optional Resend).

> **Security Rule:** NEVER place `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or `RESEND_API_KEY` in any `VITE_*` variable, frontend file, Git commit, or documentation.

---

## 1. Required Environment Variables (Names Only)

### Frontend Public Variables (`VITE_` prefix — safe for browser)
| Variable | Purpose | Local Dev Example | Production Value |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Supabase Project URL | `https://<ref>.supabase.co` | Same or Prod Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable/Anon Key | `sb_publishable_...` | Same or Prod Publishable Key |
| `VITE_RAZORPAY_KEY_ID` | Razorpay Public Checkout Key ID | `rzp_test_...` | `rzp_test_...` (until Live approved) |
| `VITE_APP_URL` | Canonical Public Website URL (HTTPS, no trailing path) | `http://127.0.0.1:5173` | `https://buyzen-eight.vercel.app` |

### Server-Only Backend Secrets (Vercel Project Settings → Environment Variables — NO `VITE_` prefix!)
| Variable | Purpose | Where to Obtain |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Trusted server DB updates & webhook finalization | Supabase Dashboard → Project Settings → API → `service_role` |
| `RAZORPAY_KEY_ID` | Server Razorpay API Key ID | Razorpay Dashboard → Account & Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Server Razorpay API Key Secret (Checkout HMAC & API calls) | Razorpay Dashboard → Account & Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | Dedicated Razorpay Webhook HMAC secret | Razorpay Dashboard → Webhooks → Secret you set on webhook |
| `RESEND_API_KEY` *(Optional)* | Transactional confirmation/refund emails | Resend Dashboard → API Keys (if omitted, emails log safely without failing orders) |
| `EMAIL_FROM_ADDRESS` *(Optional)* | Verified sender email address | Resend verified domain (defaults to `onboarding@resend.dev`) |

---

## 2. Local Development Configuration
1. Copy `c:\buyzen\frontend\.env.example` to `c:\buyzen\frontend\.env`.
2. Fill in the 4 `VITE_*` values (`VITE_APP_URL=http://127.0.0.1:5173` for local dev).
3. Run `npm.cmd install` and `npm.cmd run dev` inside `c:\buyzen\frontend`.
4. *(Optional local API testing)* To test `frontend/api/*` serverless functions locally, use `npx vercel dev` inside `c:\buyzen\frontend` with server secrets set in Vercel/local `.env.local` (never commit `.env.local`).

---

## 3. Production Environment Configuration (Manual in Vercel Dashboard)
1. Open **Vercel → `buyzen` → Settings → Environment Variables**.
2. Confirm Root Directory is `frontend` and Framework Preset is `Vite` (`frontend/vercel.json` automatically excludes `/api/*` from SPA rewrites).
3. Verify the 4 public `VITE_*` variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_RAZORPAY_KEY_ID`, `VITE_APP_URL=https://buyzen-eight.vercel.app`).
4. Add the server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, optional `RESEND_API_KEY`) for **Production** (and **Preview** if desired).
5. Redeploy so the serverless functions pick up all new environment variables.

---

## 4. Database Migration Steps (Manual in Supabase SQL Editor)
1. Open **Supabase Dashboard → SQL Editor → New Query**.
2. Drag & drop `c:\buyzen\phase4_production_payments_gst_invoices.sql` (100% additive & idempotent; preserves all existing orders, products, customers, and staff).
3. Click **Run** and verify the summary query returns:
   - `phase4_tables_ready = 10`
   - `indian_states_seeded = 37`
   - `private_invoices_bucket_ready = 1`
   - `phase4_rpcs_ready = 4`
4. Verify in Supabase that `customer_record_payment` is no longer executable by `authenticated` (browser cannot mark an order paid directly).

---

## 5. Supabase Auth Production URL Settings (Manual in Supabase Dashboard)
1. Open **Supabase Dashboard → Authentication → URL Configuration**.
2. Set **Site URL** to: `https://buyzen-eight.vercel.app`
3. Add to **Redirect URLs**:
   - `https://buyzen-eight.vercel.app/**`
   - `https://buyzen-eight.vercel.app/reset-password`
   - `http://127.0.0.1:5173/**` *(for local development)*
4. If Google OAuth is enabled, confirm the Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) is registered in Google Cloud Console.

---

## 6. Razorpay Test-Mode Setup (Manual in Razorpay Dashboard)
1. Switch Razorpay Dashboard to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key** and store `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` in Vercel (server-only) and `VITE_RAZORPAY_KEY_ID` (public Key ID only).
3. Verify enabled payment methods (UPI, Cards, Netbanking, Wallets, EMI/Pay Later) in Razorpay Test Mode settings.

---

## 7. Razorpay Webhook Setup (Manual in Razorpay Dashboard)
1. Go to **Razorpay Dashboard → Account & Settings → Webhooks → + Add New Webhook**.
2. **Webhook URL:** `https://buyzen-eight.vercel.app/api/razorpay-webhook`
3. **Secret:** Generate a strong random secret and save the exact same value as `RAZORPAY_WEBHOOK_SECRET` in **Vercel → Settings → Environment Variables**.
4. **Active Events to Enable:**
   - `payment.authorized`
   - `payment.captured`
   - `payment.failed`
   - `order.paid`
   - `refund.created`
   - `refund.processed`
   - `refund.failed`
5. Save webhook and redeploy Vercel if you just added `RAZORPAY_WEBHOOK_SECRET`.

---

## 8. Supabase Edge Function Parity Note
If you later decide to migrate backend functions from Vercel Serverless (`frontend/api/*.js`) to Supabase Edge Functions (`supabase/functions/`), port the exact handlers in `frontend/api/` to Deno Edge Functions, configure the same server secrets via `supabase secrets set`, and update the Razorpay Webhook URL to `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`.

---

## 9. Email Provider Configuration (Optional)
1. Create a free **Resend** account (`resend.com`), generate an API key, and save `RESEND_API_KEY` (+ optional `EMAIL_FROM_ADDRESS`) in Vercel server-only env vars.
2. In **Admin Panel → Business Settings → G. Email**, select **Resend API**, set Sender Name & Sender Email, and toggle which notifications to send.
3. If `RESEND_API_KEY` is omitted, transactional emails are safely logged as `skipped_unconfigured` in `public.email_notification_logs` without blocking orders or payments.

---

## 10. Razorpay Live-Mode Activation Checklist (Do NOT Activate Until Approved)
- [ ] All 17 Razorpay Test-Mode scenarios (Section 38) verified end-to-end.
- [ ] Webhook delivery & duplicate idempotency verified in `/admin/payments` → **Webhooks & Recon**.
- [ ] Full & partial refunds verified in Test Mode.
- [ ] Real Business Profile, Legal Name, Address, Registered State, and GST registration status confirmed with a qualified tax professional in `/admin/settings`.
- [ ] Swap `VITE_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and Live `RAZORPAY_WEBHOOK_SECRET` in Vercel, update Razorpay Live Webhook URL, set Mode Indicator to **Live Mode**, and run a ₹1 live verification order + refund.

---

## 11. Production Verification Steps
1. Open `https://buyzen-eight.vercel.app/admin/settings` → **B. Payments** and confirm all 4 green badges (`VITE_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Test customer signup, login, password reset redirect to `https://buyzen-eight.vercel.app/reset-password`, and logout.
3. Place a Test Mode order at `https://buyzen-eight.vercel.app/checkout`, complete Razorpay payment, verify order confirms automatically, download PDF invoice on `/account/orders/:id`, and verify transaction + webhook log in `/admin/payments`.

---

## 12. Troubleshooting Common Errors
- **`503 Server-side payment backend is not fully configured`:** One or more of `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, or `RAZORPAY_KEY_SECRET` is missing in Vercel Environment Variables (or Vercel wasn't redeployed after adding them).
- **`401 Invalid Razorpay webhook signature`:** `RAZORPAY_WEBHOOK_SECRET` in Vercel does not match the secret saved on the Razorpay Webhook (do not paste `RAZORPAY_KEY_SECRET` into `RAZORPAY_WEBHOOK_SECRET`).
- **Password reset redirects to `127.0.0.1`:** Update **Supabase Dashboard → Authentication → URL Configuration → Site URL** to `https://buyzen-eight.vercel.app` and verify `VITE_APP_URL` in Vercel.
- **GST shows `₹0` at checkout:** Expected when `is_gst_registered = FALSE` or `tax_pricing_mode = 'unconfigured'` or products have no `tax_category_id` assigned. Configure verified details in `/admin/settings` and `/admin/taxes`.
