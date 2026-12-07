-- ============================================================================
-- BUYZEN E-Commerce Platform — Phase 4 (Step 8):
-- Payment Gateway (Razorpay), GST Calculation Engine, Invoices, Shipping &
-- Business Settings Migration
-- ============================================================================
-- 100% additive & idempotent. Does NOT drop or recreate existing tables.
-- Run in Supabase Dashboard -> SQL Editor on a fresh query tab.
-- ============================================================================

-- ============================================================================
-- PART 1: EXTEND payment_status_type ENUM (SAFE TOP-LEVEL ADDITIONS)
-- ============================================================================
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'created';
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'authorized';
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'refund_pending';


-- ============================================================================
-- PART 2: CANONICAL INDIAN STATES & 2-DIGIT GST STATE CODES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.indian_states (
  state_code TEXT PRIMARY KEY CHECK (state_code ~ '^[0-9]{2}$'),
  state_name TEXT NOT NULL UNIQUE,
  aliases TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_union_territory BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO public.indian_states (state_code, state_name, aliases, is_union_territory)
VALUES
  ('01', 'Jammu and Kashmir', ARRAY['jammu & kashmir', 'j&k', 'jk'], TRUE),
  ('02', 'Himachal Pradesh', ARRAY['hp'], FALSE),
  ('03', 'Punjab', ARRAY['pb'], FALSE),
  ('04', 'Chandigarh', ARRAY['ch'], TRUE),
  ('05', 'Uttarakhand', ARRAY['uttaranchal', 'uk', 'ua'], FALSE),
  ('06', 'Haryana', ARRAY['hr'], FALSE),
  ('07', 'Delhi', ARRAY['new delhi', 'nct of delhi', 'dl'], TRUE),
  ('08', 'Rajasthan', ARRAY['rj'], FALSE),
  ('09', 'Uttar Pradesh', ARRAY['up'], FALSE),
  ('10', 'Bihar', ARRAY['br'], FALSE),
  ('11', 'Sikkim', ARRAY['sk'], FALSE),
  ('12', 'Arunachal Pradesh', ARRAY['ar'], FALSE),
  ('13', 'Nagaland', ARRAY['nl'], FALSE),
  ('14', 'Manipur', ARRAY['mn'], FALSE),
  ('15', 'Mizoram', ARRAY['mz'], FALSE),
  ('16', 'Tripura', ARRAY['tr'], FALSE),
  ('17', 'Meghalaya', ARRAY['ml'], FALSE),
  ('18', 'Assam', ARRAY['as'], FALSE),
  ('19', 'West Bengal', ARRAY['wb'], FALSE),
  ('20', 'Jharkhand', ARRAY['jh'], FALSE),
  ('21', 'Odisha', ARRAY['orissa', 'od', 'or'], FALSE),
  ('22', 'Chhattisgarh', ARRAY['chattisgarh', 'cg', 'ct'], FALSE),
  ('23', 'Madhya Pradesh', ARRAY['mp'], FALSE),
  ('24', 'Gujarat', ARRAY['gj'], FALSE),
  ('26', 'Dadra and Nagar Haveli and Daman and Diu', ARRAY['daman and diu', 'dadra and nagar haveli', 'dn', 'dd'], TRUE),
  ('27', 'Maharashtra', ARRAY['mh'], FALSE),
  ('28', 'Andhra Pradesh (Old)', ARRAY[]::TEXT[], FALSE),
  ('29', 'Karnataka', ARRAY['ka'], FALSE),
  ('30', 'Goa', ARRAY['ga'], FALSE),
  ('31', 'Lakshadweep', ARRAY['ld'], TRUE),
  ('32', 'Kerala', ARRAY['kl'], FALSE),
  ('33', 'Tamil Nadu', ARRAY['tamilnadu', 'tn'], FALSE),
  ('34', 'Puducherry', ARRAY['pondicherry', 'py'], TRUE),
  ('35', 'Andaman and Nicobar Islands', ARRAY['andaman & nicobar', 'an'], TRUE),
  ('36', 'Telangana', ARRAY['ts', 'tg'], FALSE),
  ('37', 'Andhra Pradesh', ARRAY['ap'], FALSE),
  ('38', 'Ladakh', ARRAY['la'], TRUE)
ON CONFLICT (state_code) DO UPDATE
SET state_name = EXCLUDED.state_name,
    aliases = EXCLUDED.aliases,
    is_union_territory = EXCLUDED.is_union_territory;

-- Helper: Normalize any Indian state name, alias, or 2-digit code into canonical 2-digit GST code
CREATE OR REPLACE FUNCTION public.resolve_indian_state_code(p_input TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT s.state_code
  FROM public.indian_states s
  WHERE p_input IS NOT NULL
    AND trim(p_input) <> ''
    AND (
      s.state_code = lpad(regexp_replace(trim(p_input), '[^0-9]', '', 'g'), 2, '0')
      OR lower(s.state_name) = lower(trim(p_input))
      OR lower(trim(p_input)) = ANY(s.aliases)
    )
  ORDER BY CASE WHEN s.state_code = '37' THEN 0 ELSE 1 END
  LIMIT 1;
$$;


-- ============================================================================
-- PART 3: EXTEND EXISTING TABLES (NON-DESTRUCTIVE ADDITIONS)
-- ============================================================================

-- 3.1 business_settings: payment, GST, invoice, shipping-tax, regional, email settings
ALTER TABLE public.business_settings
  ADD COLUMN IF NOT EXISTS registered_state TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS razorpay_mode TEXT NOT NULL DEFAULT 'test' CHECK (razorpay_mode IN ('test', 'live')),
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enabled_payment_methods TEXT[] NOT NULL DEFAULT ARRAY['upi', 'card', 'netbanking', 'wallet', 'emi', 'paylater'],
  ADD COLUMN IF NOT EXISTS shipping_tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS shipping_tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (shipping_tax_rate >= 0 AND shipping_tax_rate <= 28),
  ADD COLUMN IF NOT EXISTS tax_rounding_mode TEXT NOT NULL DEFAULT 'half_up' CHECK (tax_rounding_mode IN ('half_up', 'floor', 'ceil')),
  ADD COLUMN IF NOT EXISTS invoice_generation_policy TEXT NOT NULL DEFAULT 'on_payment_verified' CHECK (invoice_generation_policy IN ('on_payment_verified', 'on_order_confirmed', 'manual')),
  ADD COLUMN IF NOT EXISTS cod_invoice_policy TEXT NOT NULL DEFAULT 'on_delivery' CHECK (cod_invoice_policy IN ('on_order_confirmed', 'on_delivery', 'manual')),
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS date_format TEXT NOT NULL DEFAULT 'DD MMM YYYY',
  ADD COLUMN IF NOT EXISTS country_code TEXT NOT NULL DEFAULT 'IN',
  ADD COLUMN IF NOT EXISTS email_provider TEXT NOT NULL DEFAULT 'unconfigured' CHECK (email_provider IN ('unconfigured', 'resend', 'smtp', 'supabase_auth_only')),
  ADD COLUMN IF NOT EXISTS email_sender_name TEXT DEFAULT 'BUYZEN Store',
  ADD COLUMN IF NOT EXISTS email_sender_address TEXT,
  ADD COLUMN IF NOT EXISTS email_notifications_config JSONB NOT NULL DEFAULT jsonb_build_object(
    'order_confirmation', TRUE,
    'payment_confirmation', TRUE,
    'refund_notification', TRUE,
    'invoice_notification', TRUE
  );

-- 3.2 product_variants: optional tax category override
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS tax_category_id UUID REFERENCES public.tax_categories(id) ON DELETE SET NULL;

-- 3.3 orders: structured tax & shipping tax snapshots + payment summary fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (taxable_amount >= 0),
  ADD COLUMN IF NOT EXISTS cgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cgst_total >= 0),
  ADD COLUMN IF NOT EXISTS sgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (sgst_total >= 0),
  ADD COLUMN IF NOT EXISTS igst_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (igst_total >= 0),
  ADD COLUMN IF NOT EXISTS shipping_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_tax_amount >= 0),
  ADD COLUMN IF NOT EXISTS payment_method_type TEXT DEFAULT 'razorpay',
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_tax_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3.4 payment_records: enrich for full Razorpay lifecycle & refund balance tracking
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS amount_paise BIGINT CHECK (amount_paise IS NULL OR amount_paise >= 0),
  ADD COLUMN IF NOT EXISTS signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verified_via TEXT CHECK (verified_via IS NULL OR verified_via IN ('checkout_callback', 'webhook', 'reconciliation')),
  ADD COLUMN IF NOT EXISTS failure_code TEXT,
  ADD COLUMN IF NOT EXISTS failure_reason TEXT,
  ADD COLUMN IF NOT EXISTS authorized_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_provider_payment_id
  ON public.payment_records (provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_provider_order_id
  ON public.payment_records (provider_order_id)
  WHERE provider_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_customer_status
  ON public.payment_records (customer_id, status, created_at DESC);

-- 3.5 shipment_records: add tracking_url & shipping_method_code
ALTER TABLE public.shipment_records
  ADD COLUMN IF NOT EXISTS tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS shipping_method_code TEXT;


-- ============================================================================
-- PART 4: NEW PHASE 4 TABLES (PAYMENTS, WEBHOOKS, REFUNDS, INVOICES, SHIPPING)
-- ============================================================================

-- 4.1 Payment Attempts (tracks every Razorpay order creation & retry cleanly)
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT UNIQUE,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  currency_code TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'authorized', 'paid', 'failed', 'cancelled', 'expired')),
  selected_mode TEXT,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_order ON public.payment_attempts (order_id, created_at DESC);

-- 4.2 Refunds (server-initiated Razorpay refunds + full/partial balance enforcement)
CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  payment_record_id UUID NOT NULL REFERENCES public.payment_records(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_refund_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  currency_code TEXT NOT NULL DEFAULT 'INR',
  refund_type TEXT NOT NULL DEFAULT 'full' CHECK (refund_type IN ('full', 'partial')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  restock_approved BOOLEAN NOT NULL DEFAULT FALSE,
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  safe_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refunds_order ON public.refunds (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON public.refunds (payment_record_id);

-- 4.3 Razorpay Webhook Events (strict idempotency & audit log)
CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  provider_order_id TEXT,
  provider_payment_id TEXT,
  provider_refund_id TEXT,
  payload_hash TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_rzp_webhooks_type_status ON public.razorpay_webhook_events (event_type, processing_status, received_at DESC);

-- 4.4 Payment Reconciliation Logs
CREATE TABLE IF NOT EXISTS public.payment_reconciliation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  payment_record_id UUID REFERENCES public.payment_records(id) ON DELETE SET NULL,
  provider_order_id TEXT,
  provider_payment_id TEXT,
  previous_status TEXT,
  resolved_status TEXT,
  action_taken TEXT NOT NULL,
  notes TEXT,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recon_logs_order ON public.payment_reconciliation_logs (order_id, created_at DESC);

-- 4.5 Sequential Invoice Number Allocator (Concurrency-Safe, Never Reused)
CREATE TABLE IF NOT EXISTS public.invoice_number_sequences (
  sequence_key TEXT PRIMARY KEY,
  prefix TEXT NOT NULL,
  last_number BIGINT NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.6 Invoices (Immutable Historical Financial & Tax Snapshots)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  invoice_type TEXT NOT NULL DEFAULT 'order_receipt' CHECK (invoice_type IN ('tax_invoice', 'order_receipt', 'credit_note')),
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'cancelled', 'corrected')),
  currency_code TEXT NOT NULL DEFAULT 'INR',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxable_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_gst_invoice BOOLEAN NOT NULL DEFAULT FALSE,
  seller_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  buyer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  items_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  pdf_storage_path TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_active_order
  ON public.invoices (order_id)
  WHERE status = 'issued' AND invoice_type IN ('tax_invoice', 'order_receipt');
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices (customer_id, issued_at DESC);

-- 4.7 Configurable Shipping Methods & Optional Pincode Availability
CREATE TABLE IF NOT EXISTS public.shipping_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name TEXT NOT NULL,
  description TEXT,
  charge_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (charge_inr >= 0),
  free_threshold_inr NUMERIC(12, 2) CHECK (free_threshold_inr IS NULL OR free_threshold_inr >= 0),
  estimated_days_min INTEGER CHECK (estimated_days_min IS NULL OR estimated_days_min >= 0),
  estimated_days_max INTEGER CHECK (estimated_days_max IS NULL OR estimated_days_max >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.serviceable_pincodes (
  pincode TEXT PRIMARY KEY CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  city TEXT,
  state TEXT,
  is_serviceable BOOLEAN NOT NULL DEFAULT TRUE,
  cod_available BOOLEAN NOT NULL DEFAULT FALSE,
  extra_charge_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_charge_inr >= 0),
  estimated_days INTEGER CHECK (estimated_days IS NULL OR estimated_days >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.8 Transactional Email Dispatch Audit Log (Never stores SMTP/API keys)
CREATE TABLE IF NOT EXISTS public.email_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('order_confirmation', 'payment_confirmation', 'refund_notification', 'invoice_notification')),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'log_only',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'skipped_unconfigured', 'failed')),
  provider_message_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_email_logs_order ON public.email_notification_logs (order_id, created_at DESC);


-- ============================================================================
-- PART 5: PRIVATE STORAGE BUCKET FOR INVOICE PDFs
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('invoices', 'invoices', FALSE, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "invoices_storage_staff_read" ON storage.objects;
CREATE POLICY "invoices_storage_staff_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'invoices'
    AND (
      public.has_admin_permission('orders.read')
      OR public.has_admin_permission('reports.read')
      OR public.is_super_admin()
    )
  );

DROP POLICY IF EXISTS "invoices_storage_customer_own_read" ON storage.objects;
CREATE POLICY "invoices_storage_customer_own_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'invoices'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );


-- ============================================================================
-- PART 6: UPDATED_AT TRIGGERS & RLS POLICIES FOR NEW PHASE 4 TABLES
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'payment_attempts', 'refunds', 'invoices', 'shipping_methods'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END
$$;

ALTER TABLE public.indian_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_reconciliation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_number_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.serviceable_pincodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_notification_logs ENABLE ROW LEVEL SECURITY;

-- indian_states: public read
DROP POLICY IF EXISTS "indian_states_public_read" ON public.indian_states;
CREATE POLICY "indian_states_public_read" ON public.indian_states
  FOR SELECT TO anon, authenticated USING (TRUE);

-- shipping_methods & serviceable_pincodes: public read active, staff write
DROP POLICY IF EXISTS "shipping_methods_public_read" ON public.shipping_methods;
CREATE POLICY "shipping_methods_public_read" ON public.shipping_methods
  FOR SELECT TO anon, authenticated USING (is_active = TRUE);

DROP POLICY IF EXISTS "shipping_methods_staff_all" ON public.shipping_methods;
CREATE POLICY "shipping_methods_staff_all" ON public.shipping_methods
  FOR ALL TO authenticated
  USING (public.has_admin_permission('shipping.update') OR public.is_super_admin())
  WITH CHECK (public.has_admin_permission('shipping.update') OR public.is_super_admin());

DROP POLICY IF EXISTS "serviceable_pincodes_public_read" ON public.serviceable_pincodes;
CREATE POLICY "serviceable_pincodes_public_read" ON public.serviceable_pincodes
  FOR SELECT TO anon, authenticated USING (TRUE);

DROP POLICY IF EXISTS "serviceable_pincodes_staff_all" ON public.serviceable_pincodes;
CREATE POLICY "serviceable_pincodes_staff_all" ON public.serviceable_pincodes
  FOR ALL TO authenticated
  USING (public.has_admin_permission('shipping.update') OR public.is_super_admin())
  WITH CHECK (public.has_admin_permission('shipping.update') OR public.is_super_admin());

-- payment_attempts: own read + finance/order staff read (NO direct browser writes)
DROP POLICY IF EXISTS "payment_attempts_own_read" ON public.payment_attempts;
CREATE POLICY "payment_attempts_own_read" ON public.payment_attempts
  FOR SELECT TO authenticated USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "payment_attempts_staff_read" ON public.payment_attempts;
CREATE POLICY "payment_attempts_staff_read" ON public.payment_attempts
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read') OR public.has_admin_permission('reports.read'));

-- refunds: own read + finance/order staff read (writes strictly via trusted server)
DROP POLICY IF EXISTS "refunds_own_read" ON public.refunds;
CREATE POLICY "refunds_own_read" ON public.refunds
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()));

DROP POLICY IF EXISTS "refunds_staff_read" ON public.refunds;
CREATE POLICY "refunds_staff_read" ON public.refunds
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read') OR public.has_admin_permission('reports.read'));

-- razorpay_webhook_events & payment_reconciliation_logs & email_notification_logs: authorized finance/admin read only
DROP POLICY IF EXISTS "webhooks_admin_read" ON public.razorpay_webhook_events;
CREATE POLICY "webhooks_admin_read" ON public.razorpay_webhook_events
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.has_admin_permission('reports.read'));

DROP POLICY IF EXISTS "recon_logs_admin_read" ON public.payment_reconciliation_logs;
CREATE POLICY "recon_logs_admin_read" ON public.payment_reconciliation_logs
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.has_admin_permission('reports.read'));

DROP POLICY IF EXISTS "email_logs_admin_read" ON public.email_notification_logs;
CREATE POLICY "email_logs_admin_read" ON public.email_notification_logs
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.has_admin_permission('orders.read'));

-- invoices: customer own read + authorized staff read (NO direct browser insert/update/delete)
DROP POLICY IF EXISTS "invoices_customer_own_read" ON public.invoices;
CREATE POLICY "invoices_customer_own_read" ON public.invoices
  FOR SELECT TO authenticated USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "invoices_staff_read" ON public.invoices;
CREATE POLICY "invoices_staff_read" ON public.invoices
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read') OR public.has_admin_permission('reports.read'));


-- ============================================================================
-- PART 7: CENTRALIZED GST CALCULATION ENGINE (PRORATED DISCOUNTS + STATE CODE)
-- ============================================================================
-- Replaces customer_preview_checkout and customer_place_order with centralized
-- prorated coupon discount allocation, variant tax override support, canonical
-- Indian State Code matching, shipping tax calculation, and COD gate enforcement.

CREATE OR REPLACE FUNCTION public.customer_preview_checkout(
  p_shipping_state TEXT DEFAULT NULL,
  p_coupon_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz public.business_settings;
  v_ship public.shipping_settings;
  v_coupon public.coupons;
  v_coupon_valid BOOLEAN := FALSE;
  v_coupon_message TEXT := NULL;
  v_seller_state_code TEXT;
  v_buyer_state_code TEXT;
  v_intra_state BOOLEAN := TRUE;
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := 0;
  v_taxable_total NUMERIC(12, 2) := 0;
  v_cgst_total NUMERIC(12, 2) := 0;
  v_sgst_total NUMERIC(12, 2) := 0;
  v_igst_total NUMERIC(12, 2) := 0;
  v_tax_total NUMERIC(12, 2) := 0;
  v_shipping NUMERIC(12, 2) := 0;
  v_shipping_tax NUMERIC(12, 2) := 0;
  v_shipping_cgst NUMERIC(12, 2) := 0;
  v_shipping_sgst NUMERIC(12, 2) := 0;
  v_shipping_igst NUMERIC(12, 2) := 0;
  v_grand NUMERIC(12, 2) := 0;
  v_item RECORD;
  v_unit_price NUMERIC(12, 2);
  v_avail INTEGER;
  v_line_gross NUMERIC(12, 2);
  v_line_discount NUMERIC(12, 2);
  v_line_net NUMERIC(12, 2);
  v_line_taxable NUMERIC(12, 2);
  v_line_rate NUMERIC(5, 2);
  v_line_cgst NUMERIC(12, 2);
  v_line_sgst NUMERIC(12, 2);
  v_line_igst NUMERIC(12, 2);
  v_alloc_so_far NUMERIC(12, 2) := 0;
  v_item_count INTEGER := 0;
  v_idx INTEGER := 0;
  v_unavailable JSONB := '[]'::jsonb;
  v_lines JSONB := '[]'::jsonb;
  v_gst_active BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_biz FROM public.business_settings WHERE id = TRUE;
  SELECT * INTO v_ship FROM public.shipping_settings WHERE id = TRUE;

  v_seller_state_code := COALESCE(
    public.resolve_indian_state_code(v_biz.state_code),
    public.resolve_indian_state_code(v_biz.registered_state)
  );
  v_buyer_state_code := public.resolve_indian_state_code(p_shipping_state);

  IF v_seller_state_code IS NOT NULL AND v_buyer_state_code IS NOT NULL THEN
    v_intra_state := (v_seller_state_code = v_buyer_state_code);
  ELSE
    v_intra_state := TRUE;
  END IF;

  v_gst_active := (
    COALESCE(v_biz.is_gst_registered, FALSE) = TRUE
    AND v_biz.gstin IS NOT NULL
    AND char_length(trim(v_biz.gstin)) = 15
    AND COALESCE(v_biz.tax_pricing_mode, 'unconfigured') <> 'unconfigured'
  );

  -- Pass 1: validate stock and compute pre-discount gross subtotal
  FOR v_item IN
    SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.selling_price, p.status, p.archived_at, p.stock_quantity AS product_stock,
           pv.variant_name, pv.selling_price_override, pv.is_active AS variant_active, pv.archived_at AS variant_archived,
           pv.stock_quantity AS variant_stock
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id
    WHERE ci.user_id = v_uid
    ORDER BY ci.created_at ASC
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.status <> 'active' OR v_item.archived_at IS NOT NULL THEN
      v_unavailable := v_unavailable || jsonb_build_object('product_name', v_item.product_name, 'reason', 'Product is no longer available');
      CONTINUE;
    END IF;
    IF v_item.variant_id IS NOT NULL THEN
      IF v_item.variant_active IS NOT TRUE OR v_item.variant_archived IS NOT NULL THEN
        v_unavailable := v_unavailable || jsonb_build_object('product_name', v_item.product_name, 'reason', 'Selected variant is unavailable');
        CONTINUE;
      END IF;
      v_avail := COALESCE(v_item.variant_stock, 0);
      v_unit_price := COALESCE(v_item.selling_price_override, v_item.selling_price);
    ELSE
      v_avail := COALESCE(v_item.product_stock, 0);
      v_unit_price := v_item.selling_price;
    END IF;

    IF v_avail < v_item.quantity THEN
      v_unavailable := v_unavailable || jsonb_build_object(
        'product_name', v_item.product_name,
        'reason', format('Only %s unit(s) available (requested %s)', v_avail, v_item.quantity)
      );
    END IF;

    v_subtotal := v_subtotal + ROUND(v_unit_price * v_item.quantity, 2);
  END LOOP;

  -- Coupon validation
  IF p_coupon_code IS NOT NULL AND trim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE code = upper(trim(p_coupon_code)) AND is_active = TRUE;

    IF NOT FOUND THEN
      v_coupon_message := 'Coupon code is invalid or inactive.';
    ELSIF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > NOW() THEN
      v_coupon_message := 'This coupon is not active yet.';
    ELSIF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < NOW() THEN
      v_coupon_message := 'This coupon has expired.';
    ELSIF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit THEN
      v_coupon_message := 'Coupon usage limit has been reached.';
    ELSIF v_subtotal < v_coupon.min_cart_amount THEN
      v_coupon_message := format('Minimum cart value for %s is ₹%s.', v_coupon.code, v_coupon.min_cart_amount);
    ELSE
      v_coupon_valid := TRUE;
      IF v_coupon.discount_type = 'percentage' THEN
        v_discount := ROUND((v_subtotal * v_coupon.discount_value) / 100.0, 2);
        IF v_coupon.max_discount_amount IS NOT NULL AND v_discount > v_coupon.max_discount_amount THEN
          v_discount := v_coupon.max_discount_amount;
        END IF;
      ELSE
        v_discount := LEAST(v_subtotal, v_coupon.discount_value);
      END IF;
      v_coupon_message := format('Coupon %s applied (-₹%s).', v_coupon.code, v_discount);
    END IF;
  END IF;

  -- Pass 2: Prorate order-level coupon discount across lines and compute exact GST
  FOR v_item IN
    SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.selling_price, p.status, p.archived_at,
           pv.selling_price_override,
           tc.hsn_sac_code,
           COALESCE(tc.cgst_rate, 0) AS cgst_rate,
           COALESCE(tc.sgst_rate, 0) AS sgst_rate,
           COALESCE(tc.igst_rate, 0) AS igst_rate
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id
    LEFT JOIN public.tax_categories tc
      ON tc.id = COALESCE(pv.tax_category_id, p.tax_category_id)
     AND tc.is_active = TRUE
     AND (tc.effective_from IS NULL OR tc.effective_from <= CURRENT_DATE)
     AND (tc.effective_to IS NULL OR tc.effective_to >= CURRENT_DATE)
    WHERE ci.user_id = v_uid
      AND p.status = 'active'
      AND p.archived_at IS NULL
    ORDER BY ci.created_at ASC
  LOOP
    v_idx := v_idx + 1;
    v_unit_price := COALESCE(v_item.selling_price_override, v_item.selling_price);
    v_line_gross := ROUND(v_unit_price * v_item.quantity, 2);

    IF v_discount > 0 AND v_subtotal > 0 THEN
      IF v_idx = v_item_count THEN
        v_line_discount := GREATEST(0, v_discount - v_alloc_so_far);
      ELSE
        v_line_discount := ROUND((v_line_gross / v_subtotal) * v_discount, 2);
      END IF;
      v_alloc_so_far := v_alloc_so_far + v_line_discount;
    ELSE
      v_line_discount := 0;
    END IF;

    v_line_net := GREATEST(0, v_line_gross - v_line_discount);
    v_line_rate := CASE WHEN v_gst_active THEN COALESCE(v_item.igst_rate, v_item.cgst_rate + v_item.sgst_rate, 0) ELSE 0 END;
    v_line_cgst := 0; v_line_sgst := 0; v_line_igst := 0;

    IF v_gst_active AND v_line_rate > 0 THEN
      IF v_biz.tax_pricing_mode = 'tax_inclusive' THEN
        v_line_taxable := ROUND(v_line_net / (1.0 + (v_line_rate / 100.0)), 2);
        IF v_intra_state THEN
          v_line_cgst := ROUND((v_line_net - v_line_taxable) / 2.0, 2);
          v_line_sgst := (v_line_net - v_line_taxable) - v_line_cgst;
        ELSE
          v_line_igst := v_line_net - v_line_taxable;
        END IF;
      ELSE
        v_line_taxable := v_line_net;
        IF v_intra_state THEN
          v_line_cgst := ROUND((v_line_taxable * (v_line_rate / 2.0)) / 100.0, 2);
          v_line_sgst := ROUND((v_line_taxable * (v_line_rate / 2.0)) / 100.0, 2);
        ELSE
          v_line_igst := ROUND((v_line_taxable * v_line_rate) / 100.0, 2);
        END IF;
      END IF;
    ELSE
      v_line_taxable := v_line_net;
    END IF;

    v_taxable_total := v_taxable_total + v_line_taxable;
    v_cgst_total := v_cgst_total + v_line_cgst;
    v_sgst_total := v_sgst_total + v_line_sgst;
    v_igst_total := v_igst_total + v_line_igst;

    v_lines := v_lines || jsonb_build_object(
      'product_id', v_item.product_id,
      'product_name', v_item.product_name,
      'hsn_sac_code', v_item.hsn_sac_code,
      'gst_rate', v_line_rate,
      'taxable_value', v_line_taxable,
      'cgst', v_line_cgst,
      'sgst', v_line_sgst,
      'igst', v_line_igst
    );
  END LOOP;

  -- Shipping charge & optional shipping GST
  IF v_ship.id IS NOT NULL AND v_ship.is_active = TRUE THEN
    IF v_ship.shipping_mode = 'flat_rate' THEN
      v_shipping := COALESCE(v_ship.flat_rate_inr, 0);
    ELSIF v_ship.shipping_mode = 'threshold_free' THEN
      IF v_ship.free_shipping_threshold_inr IS NOT NULL AND (v_subtotal - v_discount) >= v_ship.free_shipping_threshold_inr THEN
        v_shipping := 0;
      ELSE
        v_shipping := COALESCE(v_ship.flat_rate_inr, 0);
      END IF;
    END IF;
  END IF;

  IF v_gst_active AND COALESCE(v_biz.shipping_tax_enabled, FALSE) = TRUE AND v_shipping > 0 AND COALESCE(v_biz.shipping_tax_rate, 0) > 0 THEN
    IF v_intra_state THEN
      v_shipping_cgst := ROUND((v_shipping * (v_biz.shipping_tax_rate / 2.0)) / 100.0, 2);
      v_shipping_sgst := ROUND((v_shipping * (v_biz.shipping_tax_rate / 2.0)) / 100.0, 2);
      v_shipping_tax := v_shipping_cgst + v_shipping_sgst;
    ELSE
      v_shipping_igst := ROUND((v_shipping * v_biz.shipping_tax_rate) / 100.0, 2);
      v_shipping_tax := v_shipping_igst;
    END IF;
    v_cgst_total := v_cgst_total + v_shipping_cgst;
    v_sgst_total := v_sgst_total + v_shipping_sgst;
    v_igst_total := v_igst_total + v_shipping_igst;
  END IF;

  v_tax_total := v_cgst_total + v_sgst_total + v_igst_total;
  v_grand := GREATEST(
    0,
    (v_subtotal - v_discount)
    + v_shipping
    + CASE WHEN v_gst_active AND v_biz.tax_pricing_mode = 'tax_exclusive' THEN (v_tax_total - v_shipping_tax) ELSE 0 END
    + v_shipping_tax
  );

  RETURN jsonb_build_object(
    'item_count', v_item_count,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'taxable_amount', v_taxable_total,
    'tax_total', v_tax_total,
    'cgst_total', v_cgst_total,
    'sgst_total', v_sgst_total,
    'igst_total', v_igst_total,
    'shipping_charge', v_shipping,
    'shipping_tax_amount', v_shipping_tax,
    'grand_total', v_grand,
    'grand_total_paise', ROUND(v_grand * 100)::BIGINT,
    'is_gst_registered', v_gst_active,
    'tax_pricing_mode', COALESCE(v_biz.tax_pricing_mode::text, 'unconfigured'),
    'seller_state_code', v_seller_state_code,
    'buyer_state_code', v_buyer_state_code,
    'supply_type', CASE WHEN v_intra_state THEN 'intra_state' ELSE 'inter_state' END,
    'cod_enabled', COALESCE(v_biz.cod_enabled, FALSE),
    'razorpay_enabled', COALESCE(v_biz.razorpay_enabled, TRUE),
    'coupon_valid', v_coupon_valid,
    'coupon_message', v_coupon_message,
    'unavailable_items', v_unavailable,
    'tax_lines', v_lines
  );
END;
$$;


-- Upgrade customer_place_order to persist exact prorated GST, taxable_amount, shipping_tax, and order_tax_snapshot
CREATE OR REPLACE FUNCTION public.customer_place_order(
  p_shipping_address JSONB,
  p_billing_address JSONB DEFAULT NULL,
  p_coupon_code TEXT DEFAULT NULL,
  p_customer_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz public.business_settings;
  v_ship public.shipping_settings;
  v_coupon public.coupons;
  v_seller_state_code TEXT;
  v_buyer_state_code TEXT;
  v_intra_state BOOLEAN := TRUE;
  v_gst_active BOOLEAN := FALSE;
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := 0;
  v_taxable_total NUMERIC(12, 2) := 0;
  v_cgst_total NUMERIC(12, 2) := 0;
  v_sgst_total NUMERIC(12, 2) := 0;
  v_igst_total NUMERIC(12, 2) := 0;
  v_tax_total NUMERIC(12, 2) := 0;
  v_shipping NUMERIC(12, 2) := 0;
  v_shipping_tax NUMERIC(12, 2) := 0;
  v_shipping_cgst NUMERIC(12, 2) := 0;
  v_shipping_sgst NUMERIC(12, 2) := 0;
  v_shipping_igst NUMERIC(12, 2) := 0;
  v_grand NUMERIC(12, 2) := 0;
  v_order public.orders;
  v_order_num TEXT;
  v_item RECORD;
  v_unit_price NUMERIC(12, 2);
  v_unit_mrp NUMERIC(12, 2);
  v_sku TEXT;
  v_var_name TEXT;
  v_avail INTEGER;
  v_line_gross NUMERIC(12, 2);
  v_line_discount NUMERIC(12, 2);
  v_line_net NUMERIC(12, 2);
  v_line_taxable NUMERIC(12, 2);
  v_line_rate NUMERIC(5, 2);
  v_item_cgst NUMERIC(12, 2);
  v_item_sgst NUMERIC(12, 2);
  v_item_igst NUMERIC(12, 2);
  v_alloc_so_far NUMERIC(12, 2) := 0;
  v_item_count INTEGER := 0;
  v_idx INTEGER := 0;
  v_cart_count INTEGER;
  v_pin TEXT;
  v_pin_rule public.serviceable_pincodes;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  IF p_shipping_address IS NULL
     OR NULLIF(trim(COALESCE(p_shipping_address->>'recipient_name', '')), '') IS NULL
     OR NULLIF(trim(COALESCE(p_shipping_address->>'phone', '')), '') IS NULL
     OR NULLIF(trim(COALESCE(p_shipping_address->>'address_line1', '')), '') IS NULL
     OR NULLIF(trim(COALESCE(p_shipping_address->>'city', '')), '') IS NULL
     OR NULLIF(trim(COALESCE(p_shipping_address->>'state', '')), '') IS NULL
     OR COALESCE(p_shipping_address->>'pincode', '') !~ '^[1-9][0-9]{5}$' THEN
    RAISE EXCEPTION 'Complete Indian shipping address with a valid 6-digit PIN code is required.';
  END IF;

  -- Check optional pincode serviceability restrictions (if configured)
  v_pin := trim(p_shipping_address->>'pincode');
  SELECT * INTO v_pin_rule FROM public.serviceable_pincodes WHERE pincode = v_pin;
  IF FOUND AND v_pin_rule.is_serviceable = FALSE THEN
    RAISE EXCEPTION 'Delivery is currently unavailable for PIN code %.', v_pin;
  END IF;

  SELECT COUNT(*) INTO v_cart_count FROM public.cart_items WHERE user_id = v_uid;
  IF v_cart_count = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.';
  END IF;

  SELECT * INTO v_biz FROM public.business_settings WHERE id = TRUE;
  SELECT * INTO v_ship FROM public.shipping_settings WHERE id = TRUE;

  v_seller_state_code := COALESCE(
    public.resolve_indian_state_code(v_biz.state_code),
    public.resolve_indian_state_code(v_biz.registered_state)
  );
  v_buyer_state_code := public.resolve_indian_state_code(p_shipping_address->>'state');
  IF v_seller_state_code IS NOT NULL AND v_buyer_state_code IS NOT NULL THEN
    v_intra_state := (v_seller_state_code = v_buyer_state_code);
  ELSE
    v_intra_state := TRUE;
  END IF;

  v_gst_active := (
    COALESCE(v_biz.is_gst_registered, FALSE) = TRUE
    AND v_biz.gstin IS NOT NULL
    AND char_length(trim(v_biz.gstin)) = 15
    AND COALESCE(v_biz.tax_pricing_mode, 'unconfigured') <> 'unconfigured'
  );

  -- Pass 1: Lock inventory & compute verified pre-discount gross subtotal
  FOR v_item IN
    SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.sku AS product_sku, p.mrp, p.selling_price,
           p.status AS product_status, p.archived_at AS product_archived
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    WHERE ci.user_id = v_uid
    ORDER BY ci.created_at ASC
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.product_status <> 'active' OR v_item.product_archived IS NOT NULL THEN
      RAISE EXCEPTION 'Product "%" is no longer available.', v_item.product_name;
    END IF;

    IF v_item.variant_id IS NOT NULL THEN
      SELECT COALESCE(pv.selling_price_override, v_item.selling_price),
             COALESCE(pv.mrp_override, v_item.mrp),
             pv.sku, pv.stock_quantity
        INTO v_unit_price, v_unit_mrp, v_sku, v_avail
      FROM public.product_variants pv
      WHERE pv.id = v_item.variant_id AND pv.is_active = TRUE AND pv.archived_at IS NULL
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected variant for "%" is unavailable.', v_item.product_name;
      END IF;
    ELSE
      SELECT p.selling_price, p.mrp, p.sku, p.stock_quantity
        INTO v_unit_price, v_unit_mrp, v_sku, v_avail
      FROM public.products p WHERE p.id = v_item.product_id FOR UPDATE;
    END IF;

    IF v_avail < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for "%" (available: %, requested: %).',
        v_item.product_name, v_avail, v_item.quantity;
    END IF;

    v_subtotal := v_subtotal + ROUND(v_unit_price * v_item.quantity, 2);
  END LOOP;

  -- Validate optional coupon
  IF p_coupon_code IS NOT NULL AND trim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE code = upper(trim(p_coupon_code)) AND is_active = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Coupon "%" is invalid or inactive.', trim(p_coupon_code); END IF;
    IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > NOW() THEN RAISE EXCEPTION 'Coupon "%" is not active yet.', v_coupon.code; END IF;
    IF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < NOW() THEN RAISE EXCEPTION 'Coupon "%" has expired.', v_coupon.code; END IF;
    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit THEN RAISE EXCEPTION 'Coupon "%" usage limit reached.', v_coupon.code; END IF;
    IF v_subtotal < v_coupon.min_cart_amount THEN RAISE EXCEPTION 'Minimum cart amount for "%" is ₹%.', v_coupon.code, v_coupon.min_cart_amount; END IF;

    IF v_coupon.discount_type = 'percentage' THEN
      v_discount := ROUND((v_subtotal * v_coupon.discount_value) / 100.0, 2);
      IF v_coupon.max_discount_amount IS NOT NULL AND v_discount > v_coupon.max_discount_amount THEN
        v_discount := v_coupon.max_discount_amount;
      END IF;
    ELSE
      v_discount := LEAST(v_subtotal, v_coupon.discount_value);
    END IF;
    UPDATE public.coupons SET usage_count = usage_count + 1 WHERE id = v_coupon.id;
  END IF;

  -- Calculate shipping + optional pincode surcharge + optional shipping GST
  IF v_ship.id IS NOT NULL AND v_ship.is_active = TRUE THEN
    IF v_ship.shipping_mode = 'flat_rate' THEN
      v_shipping := COALESCE(v_ship.flat_rate_inr, 0);
    ELSIF v_ship.shipping_mode = 'threshold_free' THEN
      IF v_ship.free_shipping_threshold_inr IS NOT NULL AND (v_subtotal - v_discount) >= v_ship.free_shipping_threshold_inr THEN
        v_shipping := 0;
      ELSE
        v_shipping := COALESCE(v_ship.flat_rate_inr, 0);
      END IF;
    END IF;
  END IF;
  IF v_pin_rule.pincode IS NOT NULL AND COALESCE(v_pin_rule.extra_charge_inr, 0) > 0 THEN
    v_shipping := v_shipping + v_pin_rule.extra_charge_inr;
  END IF;

  IF v_gst_active AND COALESCE(v_biz.shipping_tax_enabled, FALSE) = TRUE AND v_shipping > 0 AND COALESCE(v_biz.shipping_tax_rate, 0) > 0 THEN
    IF v_intra_state THEN
      v_shipping_cgst := ROUND((v_shipping * (v_biz.shipping_tax_rate / 2.0)) / 100.0, 2);
      v_shipping_sgst := ROUND((v_shipping * (v_biz.shipping_tax_rate / 2.0)) / 100.0, 2);
      v_shipping_tax := v_shipping_cgst + v_shipping_sgst;
    ELSE
      v_shipping_igst := ROUND((v_shipping * v_biz.shipping_tax_rate) / 100.0, 2);
      v_shipping_tax := v_shipping_igst;
    END IF;
  END IF;

  v_order_num := 'BZ-' || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

  -- Insert order header first (totals finalized immediately after item tax loop)
  INSERT INTO public.orders (
    order_number, customer_id, order_status, payment_status, currency_code,
    subtotal, discount_total, tax_total, shipping_charge, grand_total,
    coupon_code_snapshot, billing_address_snapshot, shipping_address_snapshot, customer_notes
  )
  VALUES (
    v_order_num, v_uid, 'pending', 'pending', 'INR',
    v_subtotal, v_discount, 0, v_shipping, GREATEST(0, v_subtotal - v_discount + v_shipping),
    CASE WHEN v_coupon.id IS NOT NULL THEN v_coupon.code ELSE NULL END,
    COALESCE(p_billing_address, p_shipping_address),
    p_shipping_address,
    NULLIF(trim(COALESCE(p_customer_notes, '')), '')
  )
  RETURNING * INTO v_order;

  -- Pass 2: Write immutable order_items with prorated discount & exact GST + decrement stock
  FOR v_item IN
    SELECT ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.sku AS product_sku, p.mrp, p.selling_price,
           p.stock_quantity AS product_stock,
           tc.name AS tax_name, tc.hsn_sac_code,
           COALESCE(tc.cgst_rate, 0) AS cgst_rate,
           COALESCE(tc.sgst_rate, 0) AS sgst_rate,
           COALESCE(tc.igst_rate, 0) AS igst_rate
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id
    LEFT JOIN public.tax_categories tc
      ON tc.id = COALESCE(pv.tax_category_id, p.tax_category_id)
     AND tc.is_active = TRUE
     AND (tc.effective_from IS NULL OR tc.effective_from <= CURRENT_DATE)
     AND (tc.effective_to IS NULL OR tc.effective_to >= CURRENT_DATE)
    WHERE ci.user_id = v_uid
    ORDER BY ci.created_at ASC
  LOOP
    v_idx := v_idx + 1;
    v_var_name := NULL;
    IF v_item.variant_id IS NOT NULL THEN
      SELECT COALESCE(pv.selling_price_override, v_item.selling_price),
             COALESCE(pv.mrp_override, v_item.mrp),
             pv.sku, pv.stock_quantity, pv.variant_name
        INTO v_unit_price, v_unit_mrp, v_sku, v_avail, v_var_name
      FROM public.product_variants pv WHERE pv.id = v_item.variant_id;

      UPDATE public.product_variants SET stock_quantity = stock_quantity - v_item.quantity WHERE id = v_item.variant_id;
      UPDATE public.products
         SET stock_quantity = (
           SELECT COALESCE(SUM(stock_quantity), 0) FROM public.product_variants
           WHERE product_id = v_item.product_id AND is_active = TRUE AND archived_at IS NULL
         )
       WHERE id = v_item.product_id;
    ELSE
      v_unit_price := v_item.selling_price;
      v_unit_mrp   := v_item.mrp;
      v_sku        := v_item.product_sku;
      v_avail      := v_item.product_stock;
      UPDATE public.products SET stock_quantity = stock_quantity - v_item.quantity WHERE id = v_item.product_id;
    END IF;

    v_line_gross := ROUND(v_unit_price * v_item.quantity, 2);
    IF v_discount > 0 AND v_subtotal > 0 THEN
      IF v_idx = v_item_count THEN
        v_line_discount := GREATEST(0, v_discount - v_alloc_so_far);
      ELSE
        v_line_discount := ROUND((v_line_gross / v_subtotal) * v_discount, 2);
      END IF;
      v_alloc_so_far := v_alloc_so_far + v_line_discount;
    ELSE
      v_line_discount := 0;
    END IF;

    v_line_net := GREATEST(0, v_line_gross - v_line_discount);
    v_line_rate := CASE WHEN v_gst_active THEN COALESCE(v_item.igst_rate, v_item.cgst_rate + v_item.sgst_rate, 0) ELSE 0 END;
    v_item_cgst := 0; v_item_sgst := 0; v_item_igst := 0;

    IF v_gst_active AND v_line_rate > 0 THEN
      IF v_biz.tax_pricing_mode = 'tax_inclusive' THEN
        v_line_taxable := ROUND(v_line_net / (1.0 + (v_line_rate / 100.0)), 2);
        IF v_intra_state THEN
          v_item_cgst := ROUND((v_line_net - v_line_taxable) / 2.0, 2);
          v_item_sgst := (v_line_net - v_line_taxable) - v_item_cgst;
        ELSE
          v_item_igst := v_line_net - v_line_taxable;
        END IF;
      ELSE
        v_line_taxable := v_line_net;
        IF v_intra_state THEN
          v_item_cgst := ROUND((v_line_taxable * (v_line_rate / 2.0)) / 100.0, 2);
          v_item_sgst := ROUND((v_line_taxable * (v_line_rate / 2.0)) / 100.0, 2);
        ELSE
          v_item_igst := ROUND((v_line_taxable * v_line_rate) / 100.0, 2);
        END IF;
      END IF;
    ELSE
      v_line_taxable := v_line_net;
    END IF;

    v_taxable_total := v_taxable_total + v_line_taxable;
    v_cgst_total := v_cgst_total + v_item_cgst;
    v_sgst_total := v_sgst_total + v_item_sgst;
    v_igst_total := v_igst_total + v_item_igst;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot, variant_snapshot,
      quantity, unit_mrp, unit_price, discount_amount,
      cgst_amount, sgst_amount, igst_amount, tax_rate_snapshot, line_total
    )
    VALUES (
      v_order.id, v_item.product_id, v_item.variant_id, v_item.product_name, v_sku,
      CASE WHEN v_var_name IS NOT NULL THEN jsonb_build_object('variant_name', v_var_name) ELSE NULL END,
      v_item.quantity, v_unit_mrp, v_unit_price,
      GREATEST(0, (v_unit_mrp - v_unit_price) * v_item.quantity) + v_line_discount,
      v_item_cgst, v_item_sgst, v_item_igst,
      jsonb_build_object(
        'name', v_item.tax_name,
        'hsn_sac_code', v_item.hsn_sac_code,
        'gst_rate', v_line_rate,
        'cgst_rate', CASE WHEN v_intra_state THEN v_line_rate / 2.0 ELSE 0 END,
        'sgst_rate', CASE WHEN v_intra_state THEN v_line_rate / 2.0 ELSE 0 END,
        'igst_rate', CASE WHEN v_intra_state THEN 0 ELSE v_line_rate END,
        'taxable_value', v_line_taxable,
        'coupon_discount_share', v_line_discount
      ),
      v_line_gross
    );

    INSERT INTO public.stock_movements (
      product_id, variant_id, movement_type, quantity_delta,
      stock_before, stock_after, reason, reference_code, actor_id
    )
    VALUES (
      v_item.product_id, v_item.variant_id, 'order_reserved', -v_item.quantity,
      v_avail, v_avail - v_item.quantity,
      'Reserved for customer order ' || v_order_num, v_order_num, v_uid
    );
  END LOOP;

  v_cgst_total := v_cgst_total + v_shipping_cgst;
  v_sgst_total := v_sgst_total + v_shipping_sgst;
  v_igst_total := v_igst_total + v_shipping_igst;
  v_tax_total := v_cgst_total + v_sgst_total + v_igst_total;

  v_grand := GREATEST(
    0,
    (v_subtotal - v_discount)
    + v_shipping
    + CASE WHEN v_gst_active AND v_biz.tax_pricing_mode = 'tax_exclusive' THEN (v_tax_total - v_shipping_tax) ELSE 0 END
    + v_shipping_tax
  );

  UPDATE public.orders
     SET taxable_amount = v_taxable_total,
         cgst_total = v_cgst_total,
         sgst_total = v_sgst_total,
         igst_total = v_igst_total,
         tax_total = v_tax_total,
         shipping_tax_amount = v_shipping_tax,
         grand_total = v_grand,
         order_tax_snapshot = jsonb_build_object(
           'is_gst_registered', v_gst_active,
           'tax_pricing_mode', COALESCE(v_biz.tax_pricing_mode::text, 'unconfigured'),
           'seller_state_code', v_seller_state_code,
           'buyer_state_code', v_buyer_state_code,
           'supply_type', CASE WHEN v_intra_state THEN 'intra_state' ELSE 'inter_state' END,
           'shipping_tax_rate', COALESCE(v_biz.shipping_tax_rate, 0)
         )
   WHERE id = v_order.id
   RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (v_order.id, NULL, 'pending', 'Order placed by customer (awaiting verified payment)', v_uid);

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'new_order', 'info',
    'New Order ' || v_order_num,
    'Customer placed order ' || v_order_num || ' totaling ₹' || v_grand::text || ' (awaiting payment verification).',
    'order', v_order.id::text
  );

  DELETE FROM public.cart_items WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'subtotal', v_order.subtotal,
    'discount_total', v_order.discount_total,
    'taxable_amount', v_order.taxable_amount,
    'cgst_total', v_order.cgst_total,
    'sgst_total', v_order.sgst_total,
    'igst_total', v_order.igst_total,
    'tax_total', v_order.tax_total,
    'shipping_charge', v_order.shipping_charge,
    'shipping_tax_amount', v_order.shipping_tax_amount,
    'grand_total', v_order.grand_total,
    'grand_total_paise', ROUND(v_order.grand_total * 100)::BIGINT,
    'placed_at', v_order.placed_at
  );
END;
$$;


-- ============================================================================
-- PART 8: CONCURRENCY-SAFE ATOMIC INVOICE GENERATOR + SERVER PAYMENT FINALIZER
-- ============================================================================

-- 8.1 Atomic Invoice Generator (Safe under concurrent calls; idempotent per order)
CREATE OR REPLACE FUNCTION public.internal_generate_invoice_for_order(
  p_order_id UUID
)
RETURNS public.invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_biz public.business_settings;
  v_buyer public.user_profiles;
  v_existing public.invoices;
  v_invoice public.invoices;
  v_prefix TEXT;
  v_seq_key TEXT;
  v_next_num BIGINT;
  v_inv_number TEXT;
  v_is_gst BOOLEAN;
  v_items JSONB;
  v_payment JSONB;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for invoice generation.';
  END IF;

  -- Idempotency: return existing issued invoice without allocating another number
  SELECT * INTO v_existing
  FROM public.invoices
  WHERE order_id = p_order_id AND status = 'issued' AND invoice_type IN ('tax_invoice', 'order_receipt')
  LIMIT 1;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_biz FROM public.business_settings WHERE id = TRUE;
  SELECT * INTO v_buyer FROM public.user_profiles WHERE id = v_order.customer_id;

  v_is_gst := (
    COALESCE(v_biz.is_gst_registered, FALSE) = TRUE
    AND v_biz.gstin IS NOT NULL
    AND char_length(trim(v_biz.gstin)) = 15
    AND COALESCE(NULLIF(trim(v_biz.legal_business_name), ''), '') <> ''
  );

  v_prefix := COALESCE(NULLIF(trim(v_biz.invoice_prefix), ''), 'BZ-' || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-');
  v_seq_key := upper(v_prefix);

  INSERT INTO public.invoice_number_sequences (sequence_key, prefix, last_number)
  VALUES (v_seq_key, v_prefix, 0)
  ON CONFLICT (sequence_key) DO NOTHING;

  UPDATE public.invoice_number_sequences
     SET last_number = last_number + 1,
         updated_at = NOW()
   WHERE sequence_key = v_seq_key
   RETURNING last_number INTO v_next_num;

  v_inv_number := v_prefix || lpad(v_next_num::text, 5, '0');

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'product_id', oi.product_id,
      'product_name', oi.product_name_snapshot,
      'sku', oi.sku_snapshot,
      'variant', oi.variant_snapshot,
      'quantity', oi.quantity,
      'unit_mrp', oi.unit_mrp,
      'unit_price', oi.unit_price,
      'discount_amount', oi.discount_amount,
      'cgst_amount', oi.cgst_amount,
      'sgst_amount', oi.sgst_amount,
      'igst_amount', oi.igst_amount,
      'tax_rate_snapshot', oi.tax_rate_snapshot,
      'line_total', oi.line_total
    ) ORDER BY oi.created_at
  ), '[]'::jsonb)
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  SELECT COALESCE(jsonb_build_object(
    'provider', pr.provider,
    'provider_order_id', pr.provider_order_id,
    'provider_payment_id', pr.provider_payment_id,
    'payment_method', pr.payment_method,
    'status', pr.status,
    'captured_at', pr.captured_at
  ), jsonb_build_object('status', v_order.payment_status))
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.order_id = p_order_id
  ORDER BY pr.created_at DESC
  LIMIT 1;

  INSERT INTO public.invoices (
    invoice_number, order_id, customer_id, invoice_type, status, currency_code,
    subtotal, discount_total, taxable_amount, cgst_total, sgst_total, igst_total,
    shipping_charge, shipping_tax_amount, grand_total, is_gst_invoice,
    seller_snapshot, buyer_snapshot, items_snapshot, payment_snapshot
  )
  VALUES (
    v_inv_number,
    v_order.id,
    v_order.customer_id,
    CASE WHEN v_is_gst THEN 'tax_invoice' ELSE 'order_receipt' END,
    'issued',
    v_order.currency_code,
    v_order.subtotal,
    v_order.discount_total,
    v_order.taxable_amount,
    v_order.cgst_total,
    v_order.sgst_total,
    v_order.igst_total,
    v_order.shipping_charge,
    v_order.shipping_tax_amount,
    v_order.grand_total,
    v_is_gst,
    jsonb_build_object(
      'store_name', COALESCE(v_biz.store_name, 'BUYZEN'),
      'legal_business_name', v_biz.legal_business_name,
      'business_address', v_biz.business_address,
      'registered_state', v_biz.registered_state,
      'state_code', v_biz.state_code,
      'gstin', CASE WHEN v_is_gst THEN v_biz.gstin ELSE NULL END,
      'support_email', v_biz.support_email,
      'support_phone', v_biz.support_phone,
      'invoice_footer_note', v_biz.invoice_footer_note
    ),
    jsonb_build_object(
      'full_name', COALESCE(v_buyer.full_name, v_order.billing_address_snapshot->>'recipient_name'),
      'email', v_buyer.email,
      'phone', COALESCE(v_order.billing_address_snapshot->>'phone', v_buyer.phone),
      'billing_address', v_order.billing_address_snapshot,
      'shipping_address', v_order.shipping_address_snapshot
    ),
    v_items,
    v_payment
  )
  RETURNING * INTO v_invoice;

  RETURN v_invoice;
END;
$$;

-- 8.2 Trusted Server-Only Payment Finalizer RPC (ONLY callable by service_role backend!)
CREATE OR REPLACE FUNCTION public.internal_finalize_razorpay_payment(
  p_order_id UUID,
  p_provider_order_id TEXT,
  p_provider_payment_id TEXT,
  p_payment_method TEXT,
  p_amount_paise BIGINT,
  p_payment_status public.payment_status_type,
  p_verified_via TEXT,
  p_failure_code TEXT DEFAULT NULL,
  p_failure_reason TEXT DEFAULT NULL,
  p_safe_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_prev_status public.order_status_type;
  v_expected_paise BIGINT;
  v_record public.payment_records;
  v_invoice public.invoices;
  v_clean_method TEXT := lower(COALESCE(NULLIF(trim(p_payment_method), ''), 'razorpay'));
  v_idem TEXT;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Internal order not found.';
  END IF;

  v_expected_paise := ROUND(v_order.grand_total * 100)::BIGINT;
  IF p_payment_status = 'paid' AND p_amount_paise IS NOT NULL AND p_amount_paise <> v_expected_paise THEN
    RAISE EXCEPTION 'Amount mismatch: expected % paise, received % paise.', v_expected_paise, p_amount_paise;
  END IF;

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

  v_idem := CASE
    WHEN NULLIF(trim(COALESCE(p_provider_payment_id, '')), '') IS NOT NULL THEN 'rzp:' || trim(p_provider_payment_id)
    ELSE 'rzp-ord:' || COALESCE(NULLIF(trim(COALESCE(p_provider_order_id, '')), ''), v_order.id::text) || ':' || p_payment_status::text
  END;

  INSERT INTO public.payment_records (
    order_id, customer_id, provider, provider_order_id, provider_payment_id,
    payment_method, amount, amount_paise, currency_code, status,
    idempotency_key, signature_verified, verified_via,
    failure_code, failure_reason,
    authorized_at, captured_at, safe_metadata
  )
  VALUES (
    v_order.id, v_order.customer_id, 'razorpay',
    NULLIF(trim(COALESCE(p_provider_order_id, '')), ''),
    NULLIF(trim(COALESCE(p_provider_payment_id, '')), ''),
    v_clean_method, v_order.grand_total, COALESCE(p_amount_paise, v_expected_paise),
    v_order.currency_code, p_payment_status, v_idem,
    (p_payment_status IN ('paid', 'authorized')),
    p_verified_via,
    p_failure_code, p_failure_reason,
    CASE WHEN p_payment_status IN ('authorized', 'paid') THEN NOW() ELSE NULL END,
    CASE WHEN p_payment_status = 'paid' THEN NOW() ELSE NULL END,
    COALESCE(p_safe_metadata, '{}'::jsonb)
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET status = CASE
          WHEN public.payment_records.status = 'paid' THEN 'paid'::public.payment_status_type
          ELSE EXCLUDED.status
        END,
        payment_method = COALESCE(EXCLUDED.payment_method, public.payment_records.payment_method),
        signature_verified = public.payment_records.signature_verified OR EXCLUDED.signature_verified,
        verified_via = COALESCE(EXCLUDED.verified_via, public.payment_records.verified_via),
        captured_at = COALESCE(public.payment_records.captured_at, EXCLUDED.captured_at),
        failure_code = COALESCE(EXCLUDED.failure_code, public.payment_records.failure_code),
        failure_reason = COALESCE(EXCLUDED.failure_reason, public.payment_records.failure_reason),
        safe_metadata = public.payment_records.safe_metadata || EXCLUDED.safe_metadata,
        updated_at = NOW()
  RETURNING * INTO v_record;

  -- Keep payment_attempts synced
  IF NULLIF(trim(COALESCE(p_provider_order_id, '')), '') IS NOT NULL THEN
    UPDATE public.payment_attempts
       SET status = p_payment_status::text,
           failure_reason = COALESCE(p_failure_reason, failure_reason),
           updated_at = NOW()
     WHERE provider_order_id = trim(p_provider_order_id);
  END IF;

  -- Never downgrade an already-paid order
  IF v_order.payment_status = 'paid' THEN
    SELECT * INTO v_invoice FROM public.invoices WHERE order_id = v_order.id AND status = 'issued' LIMIT 1;
    RETURN jsonb_build_object(
      'id', v_order.id,
      'order_number', v_order.order_number,
      'order_status', v_order.order_status,
      'payment_status', v_order.payment_status,
      'provider_payment_id', v_record.provider_payment_id,
      'payment_method', v_record.payment_method,
      'invoice_id', v_invoice.id,
      'invoice_number', v_invoice.invoice_number,
      'already_paid', TRUE
    );
  END IF;

  IF p_payment_status = 'paid' THEN
    v_prev_status := v_order.order_status;
    UPDATE public.orders
       SET payment_status = 'paid',
           payment_method_type = v_clean_method,
           razorpay_order_id = COALESCE(NULLIF(trim(COALESCE(p_provider_order_id, '')), ''), razorpay_order_id),
           order_status = CASE WHEN order_status = 'pending' THEN 'confirmed'::public.order_status_type ELSE order_status END,
           updated_at = NOW()
     WHERE id = v_order.id
     RETURNING * INTO v_order;

    IF v_prev_status = 'pending' AND v_order.order_status = 'confirmed' THEN
      INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
      VALUES (
        v_order.id, 'pending', 'confirmed',
        'Verified Razorpay payment captured (' || upper(v_clean_method) || ' · ' || COALESCE(v_record.provider_payment_id, 'verified') || ' via ' || COALESCE(p_verified_via, 'backend') || ')',
        v_order.customer_id
      );
    END IF;

    -- Auto-generate sequential immutable invoice on verified payment
    v_invoice := public.internal_generate_invoice_for_order(v_order.id);

    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    VALUES (
      'order_status', 'info',
      'Payment Verified: ' || v_order.order_number,
      'Razorpay payment ' || COALESCE(v_record.provider_payment_id, '') || ' (' || upper(v_clean_method) || ') verified for ₹' || v_order.grand_total::text || '. Invoice ' || v_invoice.invoice_number || ' issued.',
      'order', v_order.id::text
    );
  ELSE
    UPDATE public.orders
       SET payment_status = p_payment_status,
           razorpay_order_id = COALESCE(NULLIF(trim(COALESCE(p_provider_order_id, '')), ''), razorpay_order_id),
           updated_at = NOW()
     WHERE id = v_order.id
     RETURNING * INTO v_order;

    IF p_payment_status = 'failed' THEN
      INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
      VALUES (
        'order_status', 'warning',
        'Payment Failed: ' || v_order.order_number,
        'Razorpay payment failed (' || COALESCE(p_failure_reason, 'unknown reason') || ') for ₹' || v_order.grand_total::text || '.',
        'order', v_order.id::text
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'provider_payment_id', v_record.provider_payment_id,
    'payment_method', v_record.payment_method,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'already_paid', FALSE
  );
END;
$$;

-- 8.3 Update customer_get_order_detail to include invoice summary + tax breakdown
CREATE OR REPLACE FUNCTION public.customer_get_order_detail(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT jsonb_build_object(
    'id', o.id,
    'order_number', o.order_number,
    'order_status', o.order_status,
    'payment_status', o.payment_status,
    'payment_method_type', o.payment_method_type,
    'currency_code', o.currency_code,
    'subtotal', o.subtotal,
    'discount_total', o.discount_total,
    'taxable_amount', o.taxable_amount,
    'cgst_total', o.cgst_total,
    'sgst_total', o.sgst_total,
    'igst_total', o.igst_total,
    'tax_total', o.tax_total,
    'shipping_charge', o.shipping_charge,
    'shipping_tax_amount', o.shipping_tax_amount,
    'grand_total', o.grand_total,
    'coupon_code_snapshot', o.coupon_code_snapshot,
    'billing_address_snapshot', o.billing_address_snapshot,
    'shipping_address_snapshot', o.shipping_address_snapshot,
    'manual_tracking_ref', o.manual_tracking_ref,
    'courier_name', o.courier_name,
    'customer_notes', o.customer_notes,
    'placed_at', o.placed_at,
    'shipment', (
      SELECT jsonb_build_object(
        'dispatch_status', sr.dispatch_status,
        'courier_name', sr.courier_name,
        'tracking_ref', sr.tracking_ref,
        'tracking_url', sr.tracking_url,
        'dispatched_at', sr.dispatched_at,
        'delivered_at', sr.delivered_at
      )
      FROM public.shipment_records sr
      WHERE sr.order_id = o.id
      LIMIT 1
    ),
    'latest_payment', (
      SELECT jsonb_build_object(
        'provider', pr.provider,
        'provider_order_id', pr.provider_order_id,
        'provider_payment_id', pr.provider_payment_id,
        'payment_method', pr.payment_method,
        'status', pr.status,
        'signature_verified', pr.signature_verified,
        'refunded_amount', pr.refunded_amount,
        'captured_at', pr.captured_at,
        'created_at', pr.created_at
      )
      FROM public.payment_records pr
      WHERE pr.order_id = o.id
      ORDER BY pr.created_at DESC
      LIMIT 1
    ),
    'invoice', (
      SELECT jsonb_build_object(
        'id', inv.id,
        'invoice_number', inv.invoice_number,
        'invoice_type', inv.invoice_type,
        'status', inv.status,
        'is_gst_invoice', inv.is_gst_invoice,
        'issued_at', inv.issued_at,
        'pdf_storage_path', inv.pdf_storage_path
      )
      FROM public.invoices inv
      WHERE inv.order_id = o.id AND inv.status = 'issued'
      ORDER BY inv.issued_at DESC
      LIMIT 1
    ),
    'items', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'product_name_snapshot', oi.product_name_snapshot,
          'sku_snapshot', oi.sku_snapshot,
          'variant_snapshot', oi.variant_snapshot,
          'quantity', oi.quantity,
          'unit_mrp', oi.unit_mrp,
          'unit_price', oi.unit_price,
          'discount_amount', oi.discount_amount,
          'cgst_amount', oi.cgst_amount,
          'sgst_amount', oi.sgst_amount,
          'igst_amount', oi.igst_amount,
          'tax_rate_snapshot', oi.tax_rate_snapshot,
          'line_total', oi.line_total
        ) ORDER BY oi.created_at
      ), '[]'::jsonb)
      FROM public.order_items oi WHERE oi.order_id = o.id
    ),
    'history', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', h.id,
          'from_status', h.from_status,
          'to_status', h.to_status,
          'reason', h.reason,
          'created_at', h.created_at
        ) ORDER BY h.created_at DESC
      ), '[]'::jsonb)
      FROM public.order_status_history h WHERE h.order_id = o.id
    )
  )
  INTO v_result
  FROM public.orders o
  WHERE o.id = p_order_id AND o.customer_id = auth.uid();

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;
  RETURN v_result;
END;
$$;

-- 8.4 Admin Manual Invoice Issuance RPC (e.g., for COD delivered orders if COD is ever enabled)
CREATE OR REPLACE FUNCTION public.admin_issue_order_invoice(p_order_id UUID)
RETURNS public.invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.has_admin_permission('orders.update') OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Forbidden: insufficient permissions to issue invoice.';
  END IF;
  RETURN public.internal_generate_invoice_for_order(p_order_id);
END;
$$;


-- ============================================================================
-- PART 9: STRICT RPC PERMISSIONS (BLOCK BROWSER FROM MARKING ORDERS PAID!)
-- ============================================================================
-- CRITICAL SECURITY FIX: Revoke authenticated browser access to customer_record_payment
-- so NO browser request can mark an order as paid without server-side HMAC verification!
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname = 'customer_record_payment'
  ) THEN
    REVOKE ALL ON FUNCTION public.customer_record_payment(UUID, TEXT, TEXT, TEXT, TEXT, public.payment_status_type, JSONB) FROM PUBLIC, anon, authenticated;
  END IF;
END
$$;

REVOKE ALL ON FUNCTION public.internal_generate_invoice_for_order(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.internal_finalize_razorpay_payment(UUID, TEXT, TEXT, TEXT, BIGINT, public.payment_status_type, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.internal_generate_invoice_for_order(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.internal_finalize_razorpay_payment(UUID, TEXT, TEXT, TEXT, BIGINT, public.payment_status_type, TEXT, TEXT, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.admin_issue_order_invoice(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_order_invoice(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.customer_preview_checkout(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_place_order(JSONB, JSONB, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_get_order_detail(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_preview_checkout(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_place_order(JSONB, JSONB, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_get_order_detail(UUID) TO authenticated;

GRANT EXECUTE ON FUNCTION public.resolve_indian_state_code(TEXT) TO anon, authenticated, service_role;


-- ============================================================================
-- PART 10: VERIFICATION SUMMARY QUERY
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND tablename IN (
    'indian_states', 'payment_attempts', 'refunds', 'razorpay_webhook_events',
    'payment_reconciliation_logs', 'invoice_number_sequences', 'invoices',
    'shipping_methods', 'serviceable_pincodes', 'email_notification_logs'
  )) AS phase4_tables_ready,
  (SELECT COUNT(*) FROM public.indian_states) AS indian_states_seeded,
  (SELECT COUNT(*) FROM storage.buckets WHERE id = 'invoices' AND public = FALSE) AS private_invoices_bucket_ready,
  (SELECT COUNT(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN (
    'internal_finalize_razorpay_payment', 'internal_generate_invoice_for_order', 'admin_issue_order_invoice', 'resolve_indian_state_code'
  )) AS phase4_rpcs_ready;
