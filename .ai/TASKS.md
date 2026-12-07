# BUYZEN — Task Tracker

## Completed (Code, SQL & Automated Tests)
- [x] Phase 1: Admin Panel (`/admin/*`) & Supabase PostgreSQL Foundation.
- [x] Phase 2: Customer Storefront (`/`) & `phase2_customer_migration.sql`.
- [x] Phase 3: Staff Panel (`/staff/*`) & `phase3_staff_migration.sql`.
- [x] Phase 4 Inspection Report & Plan (`phase4_inspection_and_plan.md` approved).
- [x] Phase 4 SQL Migration (`phase4_production_payments_gst_invoices.sql` — 10 new RLS tables, private `invoices` bucket, prorated GST engine, sequential invoices, server-only payment finalizer revoking browser `customer_record_payment`).
- [x] Phase 4 Hardened Backend APIs (`frontend/api/_lib/server.js`, `razorpay-order.js`, `razorpay-verify.js`, `razorpay-webhook.js`, `razorpay-refund.js`, `razorpay-reconcile.js`, `invoice-url.js`, `config-status.js`).
- [x] Phase 4 Frontend Checkout, COD default-disabled gate, Order Detail PDF/Print Invoices (`jspdf`), `/admin/payments` (Transactions, Invoices, Refunds, Webhooks & Recon), 7-section Business Settings (`SettingsPage.jsx`), GST slab presets (`TaxesPage.jsx`), and Shipping Methods & PIN rules (`ShippingPage.jsx`).
- [x] Phase 4 Automated Tests (`frontend/tests/phase4.test.mjs`, 8/8 pass) + Vite production build + `.ai/` documentation suite.

## Pending Manual User Dashboard Steps & Live End-to-End Test-Mode QA
- [ ] Run `c:\buyzen\phase4_production_payments_gst_invoices.sql` in Supabase SQL Editor.
- [ ] Add server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, optional `RESEND_API_KEY`) in Vercel Project Settings.
- [ ] Configure Supabase Auth Site URL & Redirect URLs (`https://buyzen-eight.vercel.app`).
- [ ] Register Razorpay Test-Mode Webhook (`https://buyzen-eight.vercel.app/api/razorpay-webhook`) and execute live Test-Mode payment, webhook, refund, and reconciliation QA.
