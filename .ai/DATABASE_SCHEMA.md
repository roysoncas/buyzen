# Database Schema

**Status:** Phase 1 & Phase 2 tables are live in Supabase. Phase 3 additive migration is authored in [phase3_staff_migration.sql](file:///c:/buyzen/phase3_staff_migration.sql) (and synced into Section 27 of [database_setup.sql](file:///c:/buyzen/database_setup.sql)) — **ready for manual execution** in Supabase SQL Editor.

## Phase 1 & 2 Tables (31 Public Tables)
- Core & RBAC: `user_profiles`, `staff_roles`, `staff_permissions`, `role_permissions`, `staff_members`, `business_settings`, `shipping_settings`, `tax_categories`
- Catalogue & Inventory: `brands`, `categories`, `suppliers`, `products`, `product_images`, `attribute_definitions`, `attribute_values`, `product_variants`, `product_variant_options`, `stock_movements`
- Commerce & Customer: `coupons`, `homepage_banners`, `customer_addresses`, `orders`, `order_items`, `order_status_history`, `payment_records`, `admin_notifications`, `activity_logs`, `cart_items`, `wishlist_items`, `product_reviews`, `recently_viewed_products`

## Phase 3 Additive Columns & Tables (8 New Tables — Total 39, All RLS Enabled)
- **Additive Columns:** `user_profiles` (`avatar_url`, `avatar_storage_path`), `staff_members` (`staff_code UNIQUE`, `hired_at`), `orders` (`assigned_staff_id`, `delivery_notes`).
- **New Tables:**
  1. `public.staff_permission_overrides` — Individual `grant`/`deny` overrides per `(user_id, permission_code)` with trigger `prevent_admin_only_override()` preventing delegation of admin-only rights.
  2. `public.staff_tasks` & `public.staff_task_history` — Task assignments (`pending`, `in_progress`, `completed`, `cancelled`), priority, module, due dates, work notes, and immutable assignment/status audit history.
  3. `public.support_tickets` & `public.support_ticket_notes` — Customer support cases (`TKT-*`), order links, assigned support staff, and internal vs customer-visible notes.
  4. `public.shipment_records` — Manual delivery & dispatch lifecycle (`ready_to_pack` through `delivered` or `delivery_exception`) synced cleanly to `orders` via trusted RPC (no Shiprocket API).
  5. `public.staff_notifications` — Recipient-scoped alerts (`task_assigned`, `order_assigned`, `support_assigned`, `permission_change`, `product_review`, etc.).
  6. `public.product_change_requests` — Pending pricing/status edits submitted by Product Managers for Super Admin approval.

## Phase 3 Triggers, Policies & Trusted `SECURITY DEFINER` RPCs
- **Triggers:** `protect_orders_financial_columns()` on `orders`, `protect_products_restricted_columns()` on `products`, `prevent_admin_only_override()` on `staff_permission_overrides`.
- **Storage Bucket:** `staff-avatars` (`public = TRUE`, 2 MB cap, `JPEG`/`PNG`/`WebP`, insert/update restricted to `auth.uid()` folder for active staff).
- **Hardened RLS:** Includes `product_reviews_anon_read` fix; tightens `activity_logs` reads to `actor_id = auth.uid()` unless `staff.monitor` / `super_admin`.
- **11 Trusted RPCs (`REVOKE ALL FROM PUBLIC, anon`; `GRANT EXECUTE TO authenticated`):**
  - `staff_get_effective_permissions()`, `staff_update_own_profile(...)`, `staff_update_task_status(...)`, `staff_update_delivery_record(...)`, `staff_submit_product_change(...)`, `staff_get_dashboard_and_report(p_days)`, `customer_create_support_ticket(...)`, `admin_manage_staff_override(...)`, `admin_assign_staff_task(...)`, `admin_review_product_change(...)`, `admin_get_staff_performance(p_days)`.


## Phase 4 Additions (`phase4_production_payments_gst_invoices.sql`)
- **Enum Extension (`public.payment_status_type`):** Added `'created'`, `'authorized'`, `'cancelled'`, `'refund_pending'`.
- **10 New RLS-Enabled Tables:**
  1. `public.indian_states` — 37 canonical Indian States/UTs ↔ 2-digit GST State Codes (`01`–`38`) + `resolve_indian_state_code(TEXT)`.
  2. `public.payment_attempts` — Per-order Razorpay Checkout order attempts & status lifecycle.
  3. `public.refunds` — Full/partial Razorpay refund records (`provider_refund_id UNIQUE`, `amount_paise`, `restock_approved`, `reason`).
  4. `public.razorpay_webhook_events` — Idempotent webhook deduplication (`event_id UNIQUE`, `payload_hash`, `processing_status`).
  5. `public.payment_reconciliation_logs` — Admin reconciliation audit trail.
  6. `public.invoice_number_sequences` — Row-locked sequential invoice number allocator per prefix.
  7. `public.invoices` — Immutable GST Tax Invoice / Non-GST Order Receipt snapshots (`invoice_number UNIQUE`, seller/buyer/items/payment JSONB, `pdf_storage_path`).
  8. `public.shipping_methods` — Configurable delivery methods & charges.
  9. `public.serviceable_pincodes` — Optional 6-digit Indian PIN code availability & remote surcharge rules.
  10. `public.email_notification_logs` — Non-secret audit log of transactional email attempts.
- **Additive Columns:** Extended `business_settings` (registered_state, Razorpay/COD/tax-rounding/shipping-tax/invoice-policy/regional/email settings), `orders` (taxable_amount, cgst/sgst/igst totals, shipping_tax_amount, razorpay_order_id, order_tax_snapshot), `payment_records` (customer_id, amount_paise, signature_verified, verified_via, failure_code/reason, refunded_amount), `product_variants` (`tax_category_id`), and `shipment_records` (`tracking_url`, `shipping_method_code`).
- **Private Storage Bucket:** `invoices` (`public = FALSE`, PDF only, owner/staff RLS).
- **Hardened RPCs:** Revoked browser `EXECUTE` on `customer_record_payment`; added `service_role`-only `internal_finalize_razorpay_payment(...)` and `internal_generate_invoice_for_order(...)`, upgraded `customer_preview_checkout` & `customer_place_order` with prorated coupon GST calculation & shipping tax, and added `admin_issue_order_invoice(UUID)`.
