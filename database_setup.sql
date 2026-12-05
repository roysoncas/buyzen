-- ============================================================================
-- BUYZEN â€” Consolidated Supabase PostgreSQL Database Setup (Phase 1)
-- ============================================================================
-- Execution target: Supabase SQL Editor (Fresh Supabase PostgreSQL 15+ project)
-- Authoring date:   2026-12-03
-- Scope:            Admin Panel & complete Phase 1 relational foundation
--
-- IMPORTANT NOTES:
-- 1. Execute this file manually in the Supabase Dashboard -> SQL Editor.
-- 2. Designed for a fresh project. Most objects use IF NOT EXISTS / OR REPLACE
--    / ON CONFLICT DO NOTHING, but rerunning on a modified production database
--    should be reviewed carefully first.
-- 3. No fake customers, orders, suppliers, GSTINs, active tax rates, revenue,
--    or hardcoded admin passwords are seeded by this script.
-- 4. After running this script, follow Section 24 to promote your first real
--    Supabase Auth user UUID into Super Admin, then run Section 25 to verify.
-- ============================================================================


-- ============================================================================
-- SECTION 1: EXTENSIONS AND PREREQUISITES
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ============================================================================
-- SECTION 2: ENUMS AND LOOKUP TYPES
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'staff_role_code') THEN
    CREATE TYPE public.staff_role_code AS ENUM (
      'super_admin',
      'product_manager',
      'order_manager',
      'delivery_manager',
      'customer_support',
      'accountant'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_status_type') THEN
    CREATE TYPE public.account_status_type AS ENUM (
      'active',
      'suspended',
      'deactivated'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status_type') THEN
    CREATE TYPE public.product_status_type AS ENUM (
      'draft',
      'active',
      'inactive',
      'archived'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_type') THEN
    CREATE TYPE public.stock_movement_type AS ENUM (
      'stock_in',
      'manual_correction',
      'stock_out',
      'damaged',
      'order_reserved',
      'order_released',
      'return_restocked'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tax_pricing_mode_type') THEN
    CREATE TYPE public.tax_pricing_mode_type AS ENUM (
      'unconfigured',
      'tax_inclusive',
      'tax_exclusive'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'discount_type_enum') THEN
    CREATE TYPE public.discount_type_enum AS ENUM (
      'percentage',
      'fixed_amount'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status_type') THEN
    CREATE TYPE public.order_status_type AS ENUM (
      'pending',
      'confirmed',
      'processing',
      'packed',
      'shipped',
      'delivered',
      'cancelled',
      'return_requested',
      'returned',
      'refund_pending',
      'refunded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status_type') THEN
    CREATE TYPE public.payment_status_type AS ENUM (
      'unpaid',
      'pending',
      'paid',
      'failed',
      'partially_refunded',
      'refunded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipping_mode_type') THEN
    CREATE TYPE public.shipping_mode_type AS ENUM (
      'unconfigured',
      'flat_rate',
      'threshold_free'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_severity_type') THEN
    CREATE TYPE public.notification_severity_type AS ENUM (
      'info',
      'warning',
      'critical'
    );
  END IF;
END
$$;


-- ============================================================================
-- SECTION 3: USER PROFILES AND ADMIN / STAFF ROLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  account_status public.account_status_type NOT NULL DEFAULT 'active',
  is_customer BOOLEAN NOT NULL DEFAULT TRUE,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_roles (
  code public.staff_role_code PRIMARY KEY,
  display_name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  is_system_role BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_permissions (
  code TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_code public.staff_role_code NOT NULL REFERENCES public.staff_roles(code) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES public.staff_permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE IF NOT EXISTS public.staff_members (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  role_code public.staff_role_code NOT NULL REFERENCES public.staff_roles(code) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  department TEXT,
  notes TEXT,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 4: BUSINESS AND WEBSITE SETTINGS (TYPED SINGLETON TABLE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.business_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  store_name TEXT NOT NULL DEFAULT 'BUYZEN',
  tagline TEXT NOT NULL DEFAULT 'Shop Smarter. Live Better.',
  logo_url TEXT DEFAULT '/brand/buyzen-logo.png',
  favicon_url TEXT,
  support_email TEXT,
  support_phone TEXT,
  business_address TEXT,
  currency_code TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  currency_symbol TEXT NOT NULL DEFAULT 'â‚¹',
  default_language TEXT NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'hi')),
  enabled_languages TEXT[] NOT NULL DEFAULT ARRAY['en', 'hi'],
  legal_business_name TEXT,
  is_gst_registered BOOLEAN NOT NULL DEFAULT FALSE,
  gstin TEXT CHECK (gstin IS NULL OR char_length(trim(gstin)) = 15),
  state_code TEXT,
  tax_pricing_mode public.tax_pricing_mode_type NOT NULL DEFAULT 'unconfigured',
  invoice_prefix TEXT,
  invoice_footer_note TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 5: BRANDS AND CATEGORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url TEXT,
  logo_storage_path TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  name_hi TEXT,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  image_url TEXT,
  image_storage_path TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);


-- ============================================================================
-- SECTION 6: DEALERS AND SUPPLIERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  business_address TEXT,
  gstin TEXT CHECK (gstin IS NULL OR char_length(trim(gstin)) = 15),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 7: PRODUCTS AND MULTIPLE PRODUCT IMAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_description TEXT,
  description TEXT,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  tax_category_id UUID, -- FK to public.tax_categories added in Section 19
  status public.product_status_type NOT NULL DEFAULT 'draft',
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  warranty_info TEXT,
  mrp NUMERIC(12, 2) NOT NULL CHECK (mrp >= 0),
  selling_price NUMERIC(12, 2) NOT NULL CHECK (selling_price >= 0),
  discount_percent NUMERIC(5, 2) GENERATED ALWAYS AS (
    CASE
      WHEN mrp > 0 AND selling_price <= mrp THEN ROUND(((mrp - selling_price) / mrp) * 100, 2)
      ELSE 0
    END
  ) STORED,
  discount_valid_from TIMESTAMPTZ,
  discount_valid_until TIMESTAMPTZ,
  has_variants BOOLEAN NOT NULL DEFAULT FALSE,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_products_price_order CHECK (selling_price <= mrp),
  CONSTRAINT chk_products_discount_window CHECK (
    discount_valid_until IS NULL OR discount_valid_from IS NULL OR discount_valid_until >= discount_valid_from
  )
);

CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID, -- FK to public.product_variants added in Section 19
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 8: NORMALIZED PRODUCT ATTRIBUTES AND VARIANTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attribute_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name TEXT NOT NULL UNIQUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.attribute_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attribute_id UUID NOT NULL REFERENCES public.attribute_definitions(id) ON DELETE CASCADE,
  value TEXT NOT NULL,
  swatch_hex TEXT CHECK (swatch_hex IS NULL OR swatch_hex ~ '^#[0-9A-Fa-f]{6}$'),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attribute_id, value)
);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL UNIQUE,
  variant_name TEXT NOT NULL,
  mrp_override NUMERIC(12, 2) CHECK (mrp_override IS NULL OR mrp_override >= 0),
  selling_price_override NUMERIC(12, 2) CHECK (selling_price_override IS NULL OR selling_price_override >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_variant_price_order CHECK (
    mrp_override IS NULL OR selling_price_override IS NULL OR selling_price_override <= mrp_override
  )
);

CREATE TABLE IF NOT EXISTS public.product_variant_options (
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  attribute_value_id UUID NOT NULL REFERENCES public.attribute_values(id) ON DELETE RESTRICT,
  PRIMARY KEY (variant_id, attribute_value_id)
);


-- ============================================================================
-- SECTION 9: INVENTORY AND STOCK MOVEMENTS (APPEND-ONLY AUDIT LEDGER)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  movement_type public.stock_movement_type NOT NULL,
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  stock_before INTEGER NOT NULL CHECK (stock_before >= 0),
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  reference_code TEXT,
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 10: GST AND TAX CONFIGURATION (NO FABRICATED RATES SEEDED)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tax_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  hsn_sac_code TEXT,
  cgst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (cgst_rate >= 0 AND cgst_rate <= 100),
  sgst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (sgst_rate >= 0 AND sgst_rate <= 100),
  igst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (igst_rate >= 0 AND igst_rate <= 100),
  effective_from DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tax_effective_window CHECK (
    effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from
  )
);


-- ============================================================================
-- SECTION 11: COUPONS AND PROMOTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code = upper(trim(code)) AND char_length(code) >= 3),
  description TEXT,
  discount_type public.discount_type_enum NOT NULL,
  discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
  min_cart_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (min_cart_amount >= 0),
  max_discount_amount NUMERIC(12, 2) CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_coupon_percentage_cap CHECK (
    discount_type <> 'percentage' OR discount_value <= 100
  ),
  CONSTRAINT chk_coupon_window CHECK (
    ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at
  ),
  CONSTRAINT chk_coupon_usage_cap CHECK (
    usage_limit IS NULL OR usage_count <= usage_limit
  )
);


-- ============================================================================
-- SECTION 12: CUSTOMERS AND ADDRESSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  label TEXT NOT NULL DEFAULT 'Home',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  is_default_shipping BOOLEAN NOT NULL DEFAULT FALSE,
  is_default_billing BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 13: ORDERS, ORDER ITEMS (IMMUTABLE SNAPSHOTS) AND STATUS HISTORY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  order_status public.order_status_type NOT NULL DEFAULT 'pending',
  payment_status public.payment_status_type NOT NULL DEFAULT 'unpaid',
  currency_code TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
  tax_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  shipping_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_charge >= 0),
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  coupon_code_snapshot TEXT,
  billing_address_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  shipping_address_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  manual_tracking_ref TEXT,
  courier_name TEXT,
  customer_notes TEXT,
  admin_notes TEXT,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL,
  sku_snapshot TEXT NOT NULL,
  variant_snapshot JSONB,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_mrp NUMERIC(12, 2) NOT NULL CHECK (unit_mrp >= 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  cgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  tax_rate_snapshot JSONB,
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  from_status public.order_status_type,
  to_status public.order_status_type NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 14: PAYMENT RECORD PLACEHOLDERS (NO LIVE GATEWAY IN PHASE 1)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT,
  provider_payment_id TEXT,
  payment_method TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency_code TEXT NOT NULL DEFAULT 'INR',
  status public.payment_status_type NOT NULL DEFAULT 'pending',
  idempotency_key TEXT UNIQUE,
  safe_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 15: SHIPPING SETTINGS (TYPED SINGLETON TABLE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shipping_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  shipping_mode public.shipping_mode_type NOT NULL DEFAULT 'unconfigured',
  flat_rate_inr NUMERIC(12, 2) CHECK (flat_rate_inr IS NULL OR flat_rate_inr >= 0),
  free_shipping_threshold_inr NUMERIC(12, 2) CHECK (
    free_shipping_threshold_inr IS NULL OR free_shipping_threshold_inr >= 0
  ),
  handling_days_min INTEGER CHECK (handling_days_min IS NULL OR handling_days_min >= 0),
  handling_days_max INTEGER CHECK (handling_days_max IS NULL OR handling_days_max >= 0),
  shipping_notes TEXT,
  manual_tracking_instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_shipping_handling_days CHECK (
    handling_days_min IS NULL OR handling_days_max IS NULL OR handling_days_max >= handling_days_min
  )
);


-- ============================================================================
-- SECTION 16: BANNERS AND HOMEPAGE CONTENT (ADMIN CMS ONLY IN PHASE 1)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.homepage_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT NOT NULL,
  storage_path TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  destination_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_banner_window CHECK (
    ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at
  )
);


-- ============================================================================
-- SECTION 17: ADMIN NOTIFICATIONS AND ACTIVITY LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (
    category IN ('low_stock', 'out_of_stock', 'new_order', 'order_status', 'promotion_expiry', 'system')
  ),
  severity public.notification_severity_type NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- SECTION 18: FUNCTIONS AND TRIGGERS
-- ============================================================================

-- 18.1 Generic updated_at maintenance trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 18.2 Prevent cyclic category hierarchy (e.g., A -> B -> A)
CREATE OR REPLACE FUNCTION public.prevent_category_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_parent UUID := NEW.parent_id;
  v_depth INTEGER := 0;
BEGIN
  WHILE v_parent IS NOT NULL LOOP
    IF v_parent = NEW.id THEN
      RAISE EXCEPTION 'Invalid category hierarchy: cycle detected.';
    END IF;
    v_depth := v_depth + 1;
    IF v_depth > 20 THEN
      RAISE EXCEPTION 'Invalid category hierarchy: maximum nesting depth exceeded.';
    END IF;
    SELECT parent_id INTO v_parent FROM public.categories WHERE id = v_parent;
  END LOOP;
  RETURN NEW;
END;
$$;

-- 18.3 Auto-create a non-privileged user_profiles row on Supabase Auth signup.
-- NEVER grants admin or staff privileges automatically.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, is_customer)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    TRUE
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 18.4 Non-recursive RLS helper: check if current authenticated user is active staff
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = TRUE
  );
$$;

-- 18.5 Non-recursive RLS helper: check if current user is active Super Admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = TRUE
      AND sm.role_code = 'super_admin'
  );
$$;

-- 18.6 Non-recursive RLS helper: check granular RBAC permission for current staff user
CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    LEFT JOIN public.role_permissions rp
      ON rp.role_code = sm.role_code
     AND rp.permission_code = p_permission_code
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = TRUE
      AND (sm.role_code = 'super_admin' OR rp.permission_code IS NOT NULL)
  );
$$;

-- 18.7 Safe activity logger (strips sensitive keys before storing metadata)
CREATE OR REPLACE FUNCTION public.admin_log_activity(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT DEFAULT NULL,
  p_before JSONB DEFAULT NULL,
  p_after JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_clean_before JSONB;
  v_clean_after JSONB;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized: active staff role required.';
  END IF;

  v_clean_before := CASE
    WHEN p_before IS NULL THEN NULL
    ELSE p_before - 'password' - 'token' - 'secret' - 'service_role_key' - 'authorization'
  END;

  v_clean_after := CASE
    WHEN p_after IS NULL THEN NULL
    ELSE p_after - 'password' - 'token' - 'secret' - 'service_role_key' - 'authorization'
  END;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (auth.uid(), p_action, p_entity_type, p_entity_id, v_clean_before, v_clean_after)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- 18.8 Atomic stock adjustment RPC (prevents negative stock, records ledger + notifications + activity)
CREATE OR REPLACE FUNCTION public.admin_adjust_stock(
  p_product_id UUID,
  p_variant_id UUID,
  p_movement_type public.stock_movement_type,
  p_quantity_delta INTEGER,
  p_reason TEXT,
  p_reference_code TEXT DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before INTEGER;
  v_after INTEGER;
  v_threshold INTEGER;
  v_label TEXT;
  v_movement public.stock_movements;
  v_total_variant_stock INTEGER;
BEGIN
  IF NOT public.has_admin_permission('inventory.write') THEN
    RAISE EXCEPTION 'Forbidden: missing inventory.write permission.';
  END IF;

  IF p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'Quantity change must not be zero.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A reason of at least 3 characters is required for stock adjustments.';
  END IF;

  IF p_variant_id IS NOT NULL THEN
    SELECT pv.stock_quantity, pv.low_stock_threshold, p.name || ' (' || pv.variant_name || ')'
      INTO v_before, v_threshold, v_label
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = p_variant_id AND pv.product_id = p_product_id
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant not found for the specified product.';
    END IF;

    v_after := v_before + p_quantity_delta;
    IF v_after < 0 THEN
      RAISE EXCEPTION 'Negative stock is not allowed (current: %, requested change: %).', v_before, p_quantity_delta;
    END IF;

    UPDATE public.product_variants
       SET stock_quantity = v_after, updated_at = NOW()
     WHERE id = p_variant_id;

    -- Keep parent product stock_quantity synchronized with sum of active non-archived variants
    SELECT COALESCE(SUM(stock_quantity), 0)
      INTO v_total_variant_stock
    FROM public.product_variants
    WHERE product_id = p_product_id
      AND is_active = TRUE
      AND archived_at IS NULL;

    UPDATE public.products
       SET stock_quantity = v_total_variant_stock, updated_by = auth.uid(), updated_at = NOW()
     WHERE id = p_product_id;
  ELSE
    SELECT stock_quantity, low_stock_threshold, name
      INTO v_before, v_threshold, v_label
    FROM public.products
    WHERE id = p_product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found.';
    END IF;

    v_after := v_before + p_quantity_delta;
    IF v_after < 0 THEN
      RAISE EXCEPTION 'Negative stock is not allowed (current: %, requested change: %).', v_before, p_quantity_delta;
    END IF;

    UPDATE public.products
       SET stock_quantity = v_after, updated_by = auth.uid(), updated_at = NOW()
     WHERE id = p_product_id;
  END IF;

  INSERT INTO public.stock_movements (
    product_id, variant_id, movement_type, quantity_delta,
    stock_before, stock_after, reason, reference_code, actor_id
  )
  VALUES (
    p_product_id, p_variant_id, p_movement_type, p_quantity_delta,
    v_before, v_after, trim(p_reason), NULLIF(trim(COALESCE(p_reference_code, '')), ''), auth.uid()
  )
  RETURNING * INTO v_movement;

  -- Generate low-stock / out-of-stock notification if threshold crossed
  IF v_after = 0 THEN
    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    SELECT
      'out_of_stock',
      'critical',
      'Out of Stock: ' || v_label,
      v_label || ' reached 0 units after ' || p_movement_type::text || '.',
      CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
      COALESCE(p_variant_id, p_product_id)::text
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_notifications n
       WHERE n.entity_type = CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END
         AND n.entity_id = COALESCE(p_variant_id, p_product_id)::text
         AND n.category = 'out_of_stock'
         AND n.is_read = FALSE
    );
  ELSIF v_after <= v_threshold THEN
    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    SELECT
      'low_stock',
      'warning',
      'Low Stock: ' || v_label,
      v_label || ' is down to ' || v_after || ' units (threshold: ' || v_threshold || ').',
      CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
      COALESCE(p_variant_id, p_product_id)::text
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_notifications n
       WHERE n.entity_type = CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END
         AND n.entity_id = COALESCE(p_variant_id, p_product_id)::text
         AND n.category = 'low_stock'
         AND n.is_read = FALSE
    );
  END IF;

  PERFORM public.admin_log_activity(
    'stock.adjusted',
    CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
    COALESCE(p_variant_id, p_product_id)::text,
    jsonb_build_object('stock_quantity', v_before),
    jsonb_build_object('stock_quantity', v_after, 'delta', p_quantity_delta, 'movement_type', p_movement_type, 'reason', trim(p_reason))
  );

  RETURN v_movement;
END;
$$;

-- 18.9 Atomic order status update RPC with approved transition rules + audit trail
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id UUID,
  p_to_status public.order_status_type,
  p_reason TEXT,
  p_manual_tracking_ref TEXT DEFAULT NULL,
  p_courier_name TEXT DEFAULT NULL,
  p_override BOOLEAN DEFAULT FALSE
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_prev_status public.order_status_type;
  v_allowed BOOLEAN := FALSE;
BEGIN
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A reason of at least 3 characters is required when updating order status.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  v_prev_status := v_order.order_status;

  IF NOT public.has_admin_permission('orders.update') THEN
    IF NOT (
      public.has_admin_permission('shipping.update')
      AND v_prev_status IN ('packed', 'shipped')
      AND p_to_status IN ('shipped', 'delivered')
    ) THEN
      RAISE EXCEPTION 'Forbidden: insufficient permissions for this order status transition.';
    END IF;
  END IF;

  IF v_prev_status = p_to_status THEN
    RAISE EXCEPTION 'Order is already in status %.', p_to_status;
  END IF;

  v_allowed := (
    (v_prev_status = 'pending'          AND p_to_status IN ('confirmed', 'cancelled')) OR
    (v_prev_status = 'confirmed'        AND p_to_status IN ('processing', 'cancelled')) OR
    (v_prev_status = 'processing'       AND p_to_status IN ('packed', 'cancelled')) OR
    (v_prev_status = 'packed'           AND p_to_status IN ('shipped')) OR
    (v_prev_status = 'shipped'          AND p_to_status IN ('delivered')) OR
    (v_prev_status = 'delivered'        AND p_to_status IN ('return_requested')) OR
    (v_prev_status = 'return_requested' AND p_to_status IN ('returned')) OR
    (v_prev_status = 'returned'         AND p_to_status IN ('refund_pending')) OR
    (v_prev_status = 'refund_pending'   AND p_to_status IN ('refunded'))
  );

  IF NOT v_allowed THEN
    IF NOT (p_override AND public.is_super_admin()) THEN
      RAISE EXCEPTION 'Invalid status transition from % to %. Super Admin override required.', v_prev_status, p_to_status;
    END IF;
  END IF;

  UPDATE public.orders
     SET order_status = p_to_status,
         manual_tracking_ref = COALESCE(NULLIF(trim(COALESCE(p_manual_tracking_ref, '')), ''), manual_tracking_ref),
         courier_name = COALESCE(NULLIF(trim(COALESCE(p_courier_name, '')), ''), courier_name),
         updated_at = NOW()
   WHERE id = p_order_id
   RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (
    p_order_id,
    v_prev_status,
    p_to_status,
    CASE WHEN p_override THEN '[SUPER ADMIN OVERRIDE] ' || trim(p_reason) ELSE trim(p_reason) END,
    auth.uid()
  );

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'order_status',
    'info',
    'Order ' || v_order.order_number || ' updated to ' || p_to_status::text,
    'Changed from ' || v_prev_status::text || ' to ' || p_to_status::text || '. Reason: ' || trim(p_reason),
    'order',
    p_order_id::text
  );

  PERFORM public.admin_log_activity(
    'order.status_updated',
    'order',
    p_order_id::text,
    jsonb_build_object('order_status', v_prev_status),
    jsonb_build_object('order_status', p_to_status, 'reason', trim(p_reason), 'override', p_override)
  );

  RETURN v_order;
END;
$$;

-- 18.10 Real database-backed dashboard summary RPC (zero fabricated stats)
CREATE OR REPLACE FUNCTION public.admin_get_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Forbidden: active staff account required.';
  END IF;

  SELECT jsonb_build_object(
    'total_products', (SELECT COUNT(*) FROM public.products WHERE archived_at IS NULL),
    'active_products', (SELECT COUNT(*) FROM public.products WHERE status = 'active' AND archived_at IS NULL),
    'archived_products', (SELECT COUNT(*) FROM public.products WHERE archived_at IS NOT NULL),
    'total_brands', (SELECT COUNT(*) FROM public.brands),
    'active_brands', (SELECT COUNT(*) FROM public.brands WHERE is_active = TRUE),
    'total_categories', (SELECT COUNT(*) FROM public.categories),
    'active_categories', (SELECT COUNT(*) FROM public.categories WHERE is_active = TRUE),
    'low_stock_products', (
      SELECT COUNT(*) FROM public.products
      WHERE archived_at IS NULL AND stock_quantity > 0 AND stock_quantity <= low_stock_threshold
    ),
    'out_of_stock_products', (
      SELECT COUNT(*) FROM public.products
      WHERE archived_at IS NULL AND stock_quantity = 0
    ),
    'total_customers', (SELECT COUNT(*) FROM public.user_profiles WHERE is_customer = TRUE),
    'total_orders', (SELECT COUNT(*) FROM public.orders),
    'paid_orders_count', (
      SELECT COUNT(*) FROM public.orders
      WHERE payment_status = 'paid' AND order_status NOT IN ('cancelled', 'refunded')
    ),
    'paid_sales_inr', (
      SELECT COALESCE(SUM(grand_total), 0)::NUMERIC(12, 2) FROM public.orders
      WHERE payment_status = 'paid' AND order_status NOT IN ('cancelled', 'refunded')
    ),
    'orders_by_status', (
      SELECT COALESCE(jsonb_object_agg(order_status::text, cnt), '{}'::jsonb)
      FROM (
        SELECT order_status, COUNT(*) AS cnt
        FROM public.orders
        GROUP BY order_status
      ) s
    ),
    'active_coupons', (SELECT COUNT(*) FROM public.coupons WHERE is_active = TRUE),
    'unread_notifications', (SELECT COUNT(*) FROM public.admin_notifications WHERE is_read = FALSE)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Restrict RPC execute permissions explicitly
REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_admin_permission(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_log_activity(TEXT, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_adjust_stock(UUID, UUID, public.stock_movement_type, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_order_status(UUID, public.order_status_type, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_get_dashboard_stats() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_log_activity(TEXT, TEXT, TEXT, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_stock(UUID, UUID, public.stock_movement_type, INTEGER, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(UUID, public.order_status_type, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_stats() TO authenticated;

-- Attach triggers
DROP TRIGGER IF EXISTS trg_auth_user_created ON auth.users;
CREATE TRIGGER trg_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

DROP TRIGGER IF EXISTS trg_categories_prevent_cycle ON public.categories;
CREATE TRIGGER trg_categories_prevent_cycle
  BEFORE INSERT OR UPDATE OF parent_id ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.prevent_category_cycle();

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_profiles', 'staff_members', 'business_settings', 'brands',
    'categories', 'suppliers', 'products', 'product_images',
    'attribute_definitions', 'product_variants', 'tax_categories',
    'coupons', 'customer_addresses', 'orders', 'payment_records',
    'shipping_settings', 'homepage_banners'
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


-- ============================================================================
-- SECTION 19: INDEXES AND FORWARD-REFERENCED CONSTRAINTS
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_products_tax_category') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_tax_category
      FOREIGN KEY (tax_category_id) REFERENCES public.tax_categories(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_product_images_variant') THEN
    ALTER TABLE public.product_images
      ADD CONSTRAINT fk_product_images_variant
      FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;
  END IF;
END
$$;

-- Ensure at most one primary image per product
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_one_primary
  ON public.product_images (product_id)
  WHERE is_primary = TRUE;

-- Performance indexes for Admin Panel search, filtering, and dashboard queries
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles (lower(email));
CREATE INDEX IF NOT EXISTS idx_staff_members_role_active ON public.staff_members (role_code, is_active);
CREATE INDEX IF NOT EXISTS idx_categories_parent_order ON public.categories (parent_id, display_order);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products (brand_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_status_stock ON public.products (status, stock_quantity) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_product_images_product_order ON public.product_images (product_id, display_order);
CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_variant_created ON public.stock_movements (variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_placed ON public.orders (customer_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_payment ON public.orders (order_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_records_order ON public.payment_records (order_id);
CREATE INDEX IF NOT EXISTS idx_homepage_banners_active_order ON public.homepage_banners (is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_read_created ON public.admin_notifications (is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON public.activity_logs (entity_type, entity_id);


-- ============================================================================
-- SECTION 20: ENABLE ROW LEVEL SECURITY (DEFAULT-DENY ON ALL PUBLIC TABLES)
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_profiles', 'staff_roles', 'staff_permissions', 'role_permissions',
    'staff_members', 'business_settings', 'brands', 'categories', 'suppliers',
    'products', 'product_images', 'attribute_definitions', 'attribute_values',
    'product_variants', 'product_variant_options', 'stock_movements',
    'tax_categories', 'coupons', 'customer_addresses', 'orders', 'order_items',
    'order_status_history', 'payment_records', 'shipping_settings',
    'homepage_banners', 'admin_notifications', 'activity_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END
$$;


-- ============================================================================
-- SECTION 21: ROW LEVEL SECURITY POLICIES (NON-RECURSIVE, LEAST-PRIVILEGE)
-- ============================================================================

-- 21.1 user_profiles
DROP POLICY IF EXISTS "profiles_self_or_staff_read" ON public.user_profiles;
CREATE POLICY "profiles_self_or_staff_read" ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.has_admin_permission('customers.read')
    OR public.is_super_admin()
    OR (public.is_active_staff() AND is_customer = FALSE)
  );

DROP POLICY IF EXISTS "profiles_staff_update" ON public.user_profiles;
CREATE POLICY "profiles_staff_update" ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('customers.update') OR public.is_super_admin())
  WITH CHECK (public.has_admin_permission('customers.update') OR public.is_super_admin());

-- 21.2 staff_roles, staff_permissions, role_permissions, staff_members
-- Active staff can read their own staff record and role metadata; ONLY Super Admin can mutate.
DROP POLICY IF EXISTS "staff_roles_read" ON public.staff_roles;
CREATE POLICY "staff_roles_read" ON public.staff_roles
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "staff_permissions_read" ON public.staff_permissions;
CREATE POLICY "staff_permissions_read" ON public.staff_permissions
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "role_permissions_read" ON public.role_permissions;
CREATE POLICY "role_permissions_read" ON public.role_permissions
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "role_permissions_super_admin_write" ON public.role_permissions;
CREATE POLICY "role_permissions_super_admin_write" ON public.role_permissions
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "staff_members_self_or_super_admin_read" ON public.staff_members;
CREATE POLICY "staff_members_self_or_super_admin_read" ON public.staff_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "staff_members_super_admin_write" ON public.staff_members;
CREATE POLICY "staff_members_super_admin_write" ON public.staff_members
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 21.3 business_settings
DROP POLICY IF EXISTS "business_settings_staff_read" ON public.business_settings;
CREATE POLICY "business_settings_staff_read" ON public.business_settings
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('settings.read') OR public.is_active_staff());

DROP POLICY IF EXISTS "business_settings_super_admin_write" ON public.business_settings;
CREATE POLICY "business_settings_super_admin_write" ON public.business_settings
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('settings.write'))
  WITH CHECK (public.has_admin_permission('settings.write'));

-- 21.4 brands
DROP POLICY IF EXISTS "brands_staff_read" ON public.brands;
CREATE POLICY "brands_staff_read" ON public.brands
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('brands.read'));

DROP POLICY IF EXISTS "brands_staff_write" ON public.brands;
CREATE POLICY "brands_staff_write" ON public.brands
  FOR ALL TO authenticated
  USING (public.has_admin_permission('brands.write'))
  WITH CHECK (public.has_admin_permission('brands.write'));

-- 21.5 categories
DROP POLICY IF EXISTS "categories_staff_read" ON public.categories;
CREATE POLICY "categories_staff_read" ON public.categories
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('categories.read'));

DROP POLICY IF EXISTS "categories_staff_write" ON public.categories;
CREATE POLICY "categories_staff_write" ON public.categories
  FOR ALL TO authenticated
  USING (public.has_admin_permission('categories.write'))
  WITH CHECK (public.has_admin_permission('categories.write'));

-- 21.6 suppliers
DROP POLICY IF EXISTS "suppliers_staff_read" ON public.suppliers;
CREATE POLICY "suppliers_staff_read" ON public.suppliers
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('suppliers.read'));

DROP POLICY IF EXISTS "suppliers_staff_write" ON public.suppliers;
CREATE POLICY "suppliers_staff_write" ON public.suppliers
  FOR ALL TO authenticated
  USING (public.has_admin_permission('suppliers.write'))
  WITH CHECK (public.has_admin_permission('suppliers.write'));

-- 21.7 products, product_images, attributes, product_variants, product_variant_options
DROP POLICY IF EXISTS "products_staff_read" ON public.products;
CREATE POLICY "products_staff_read" ON public.products
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "products_staff_write" ON public.products;
CREATE POLICY "products_staff_write" ON public.products
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "product_images_staff_read" ON public.product_images;
CREATE POLICY "product_images_staff_read" ON public.product_images
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "product_images_staff_write" ON public.product_images;
CREATE POLICY "product_images_staff_write" ON public.product_images
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "attr_defs_staff_read" ON public.attribute_definitions;
CREATE POLICY "attr_defs_staff_read" ON public.attribute_definitions
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "attr_defs_staff_write" ON public.attribute_definitions;
CREATE POLICY "attr_defs_staff_write" ON public.attribute_definitions
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "attr_vals_staff_read" ON public.attribute_values;
CREATE POLICY "attr_vals_staff_read" ON public.attribute_values
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "attr_vals_staff_write" ON public.attribute_values;
CREATE POLICY "attr_vals_staff_write" ON public.attribute_values
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "variants_staff_read" ON public.product_variants;
CREATE POLICY "variants_staff_read" ON public.product_variants
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "variants_staff_write" ON public.product_variants;
CREATE POLICY "variants_staff_write" ON public.product_variants
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "variant_options_staff_read" ON public.product_variant_options;
CREATE POLICY "variant_options_staff_read" ON public.product_variant_options
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS "variant_options_staff_write" ON public.product_variant_options;
CREATE POLICY "variant_options_staff_write" ON public.product_variant_options
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

-- 21.8 stock_movements (append-only via admin_adjust_stock RPC; read-only for staff)
DROP POLICY IF EXISTS "stock_movements_staff_read" ON public.stock_movements;
CREATE POLICY "stock_movements_staff_read" ON public.stock_movements
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('inventory.read'));

-- 21.9 tax_categories
DROP POLICY IF EXISTS "tax_categories_staff_read" ON public.tax_categories;
CREATE POLICY "tax_categories_staff_read" ON public.tax_categories
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('taxes.read'));

DROP POLICY IF EXISTS "tax_categories_staff_write" ON public.tax_categories;
CREATE POLICY "tax_categories_staff_write" ON public.tax_categories
  FOR ALL TO authenticated
  USING (public.has_admin_permission('taxes.write'))
  WITH CHECK (public.has_admin_permission('taxes.write'));

-- 21.10 coupons
DROP POLICY IF EXISTS "coupons_staff_read" ON public.coupons;
CREATE POLICY "coupons_staff_read" ON public.coupons
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('coupons.read'));

DROP POLICY IF EXISTS "coupons_staff_write" ON public.coupons;
CREATE POLICY "coupons_staff_write" ON public.coupons
  FOR ALL TO authenticated
  USING (public.has_admin_permission('coupons.write'))
  WITH CHECK (public.has_admin_permission('coupons.write'));

-- 21.11 customer_addresses
DROP POLICY IF EXISTS "customer_addresses_staff_read" ON public.customer_addresses;
CREATE POLICY "customer_addresses_staff_read" ON public.customer_addresses
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('customers.read'));

-- 21.12 orders, order_items, order_status_history, payment_records
DROP POLICY IF EXISTS "orders_staff_read" ON public.orders;
CREATE POLICY "orders_staff_read" ON public.orders
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS "orders_staff_update_notes" ON public.orders;
CREATE POLICY "orders_staff_update_notes" ON public.orders
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('orders.update') OR public.has_admin_permission('shipping.update'))
  WITH CHECK (public.has_admin_permission('orders.update') OR public.has_admin_permission('shipping.update'));

DROP POLICY IF EXISTS "order_items_staff_read" ON public.order_items;
CREATE POLICY "order_items_staff_read" ON public.order_items
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS "order_status_history_staff_read" ON public.order_status_history;
CREATE POLICY "order_status_history_staff_read" ON public.order_status_history
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS "payment_records_staff_read" ON public.payment_records;
CREATE POLICY "payment_records_staff_read" ON public.payment_records
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

-- 21.13 shipping_settings
DROP POLICY IF EXISTS "shipping_settings_staff_read" ON public.shipping_settings;
CREATE POLICY "shipping_settings_staff_read" ON public.shipping_settings
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('shipping.read'));

DROP POLICY IF EXISTS "shipping_settings_staff_write" ON public.shipping_settings;
CREATE POLICY "shipping_settings_staff_write" ON public.shipping_settings
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('shipping.update'))
  WITH CHECK (public.has_admin_permission('shipping.update'));

-- 21.14 homepage_banners
DROP POLICY IF EXISTS "banners_staff_read" ON public.homepage_banners;
CREATE POLICY "banners_staff_read" ON public.homepage_banners
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('banners.read'));

DROP POLICY IF EXISTS "banners_staff_write" ON public.homepage_banners;
CREATE POLICY "banners_staff_write" ON public.homepage_banners
  FOR ALL TO authenticated
  USING (public.has_admin_permission('banners.write'))
  WITH CHECK (public.has_admin_permission('banners.write'));

-- 21.15 admin_notifications & activity_logs
DROP POLICY IF EXISTS "notifications_staff_read" ON public.admin_notifications;
CREATE POLICY "notifications_staff_read" ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "notifications_staff_mark_read" ON public.admin_notifications;
CREATE POLICY "notifications_staff_mark_read" ON public.admin_notifications
  FOR UPDATE TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "activity_logs_staff_read" ON public.activity_logs;
CREATE POLICY "activity_logs_staff_read" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (public.is_active_staff());


-- ============================================================================
-- SECTION 22: STORAGE BUCKETS AND OBJECT POLICIES
-- ============================================================================
-- Public read for catalogue/banner assets; admin-only upload/update/delete.
-- Allowed MIME types: JPEG, PNG, WebP. Max size: 5 MB (5242880 bytes).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images',   'product-images',   TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('brand-assets',     'brand-assets',     TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('category-assets',  'category-assets',  TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('homepage-banners', 'homepage-banners', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read on approved public media buckets
DROP POLICY IF EXISTS "buyzen_public_media_read" ON storage.objects;
CREATE POLICY "buyzen_public_media_read" ON storage.objects
  FOR SELECT
  USING (bucket_id IN ('product-images', 'brand-assets', 'category-assets', 'homepage-banners'));

-- Product images: products.write only
DROP POLICY IF EXISTS "buyzen_product_images_admin_insert" ON storage.objects;
CREATE POLICY "buyzen_product_images_admin_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "buyzen_product_images_admin_update" ON storage.objects;
CREATE POLICY "buyzen_product_images_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS "buyzen_product_images_admin_delete" ON storage.objects;
CREATE POLICY "buyzen_product_images_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.has_admin_permission('products.write'));

-- Brand assets: brands.write only
DROP POLICY IF EXISTS "buyzen_brand_assets_admin_insert" ON storage.objects;
CREATE POLICY "buyzen_brand_assets_admin_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'brand-assets' AND public.has_admin_permission('brands.write'));

DROP POLICY IF EXISTS "buyzen_brand_assets_admin_update" ON storage.objects;
CREATE POLICY "buyzen_brand_assets_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'brand-assets' AND public.has_admin_permission('brands.write'));

DROP POLICY IF EXISTS "buyzen_brand_assets_admin_delete" ON storage.objects;
CREATE POLICY "buyzen_brand_assets_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'brand-assets' AND public.has_admin_permission('brands.write'));

-- Category assets: categories.write only
DROP POLICY IF EXISTS "buyzen_category_assets_admin_insert" ON storage.objects;
CREATE POLICY "buyzen_category_assets_admin_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'category-assets' AND public.has_admin_permission('categories.write'));

DROP POLICY IF EXISTS "buyzen_category_assets_admin_update" ON storage.objects;
CREATE POLICY "buyzen_category_assets_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'category-assets' AND public.has_admin_permission('categories.write'));

DROP POLICY IF EXISTS "buyzen_category_assets_admin_delete" ON storage.objects;
CREATE POLICY "buyzen_category_assets_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'category-assets' AND public.has_admin_permission('categories.write'));

-- Homepage banners: banners.write only
DROP POLICY IF EXISTS "buyzen_banners_admin_insert" ON storage.objects;
CREATE POLICY "buyzen_banners_admin_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'homepage-banners' AND public.has_admin_permission('banners.write'));

DROP POLICY IF EXISTS "buyzen_banners_admin_update" ON storage.objects;
CREATE POLICY "buyzen_banners_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'homepage-banners' AND public.has_admin_permission('banners.write'));

DROP POLICY IF EXISTS "buyzen_banners_admin_delete" ON storage.objects;
CREATE POLICY "buyzen_banners_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'homepage-banners' AND public.has_admin_permission('banners.write'));


-- ============================================================================
-- SECTION 23: SAFE, IDEMPOTENT INITIAL SEED DATA
-- ============================================================================
-- NOTE: Seeds ONLY system roles, approved RBAC permissions, baseline store
-- configuration (unconfigured tax/shipping), BUYZEN categories, and base
-- attribute definitions. ZERO fake users, orders, suppliers, GSTINs, or rates.

-- 23.1 Staff roles
INSERT INTO public.staff_roles (code, display_name, description)
VALUES
  ('super_admin',      'Super Admin',      'Full administrative control across all BUYZEN modules and staff roles.'),
  ('product_manager',  'Product Manager',  'Manages catalogue products, variants, brands, categories, suppliers, coupons, banners, and stock adjustments.'),
  ('order_manager',    'Order Manager',    'Manages customer orders and status updates with read access to catalogue and customers.'),
  ('delivery_manager', 'Delivery Manager', 'Manages shipping settings and delivery-stage order updates (packed -> shipped -> delivered).'),
  ('customer_support', 'Customer Support', 'Assists customers, reviews order history, and maintains support notes.'),
  ('accountant',       'Accountant',       'Manages GST tax configuration and reviews orders, pricing, suppliers, and financial records.')
ON CONFLICT (code) DO NOTHING;

-- 23.2 Granular permissions
INSERT INTO public.staff_permissions (code, module, action, description)
VALUES
  ('dashboard.read',   'dashboard',   'read',   'View admin dashboard statistics'),
  ('products.read',    'products',    'read',   'View products, images, and variants'),
  ('products.write',   'products',    'write',  'Create, edit, and archive products, images, and variants'),
  ('brands.read',      'brands',      'read',   'View brands'),
  ('brands.write',     'brands',      'write',  'Create, edit, and manage brands'),
  ('categories.read',  'categories',  'read',   'View categories and subcategories'),
  ('categories.write', 'categories',  'write',  'Create, edit, and manage categories'),
  ('suppliers.read',   'suppliers',   'read',   'View dealers and suppliers'),
  ('suppliers.write',  'suppliers',   'write',  'Create, edit, and manage suppliers'),
  ('inventory.read',   'inventory',   'read',   'View stock levels and movement history'),
  ('inventory.write',  'inventory',   'write',  'Record atomic stock adjustments'),
  ('taxes.read',       'taxes',       'read',   'View GST tax configuration'),
  ('taxes.write',      'taxes',       'write',  'Create, edit, and manage GST tax categories'),
  ('coupons.read',     'coupons',     'read',   'View coupons and promotions'),
  ('coupons.write',    'coupons',     'write',  'Create, edit, and manage coupons'),
  ('orders.read',      'orders',      'read',   'View orders, snapshots, and status history'),
  ('orders.update',    'orders',      'update', 'Update order statuses and order notes'),
  ('customers.read',   'customers',   'read',   'Search and view customer profiles'),
  ('customers.update', 'customers',   'update', 'Manage customer support notes and account status'),
  ('staff.manage',     'staff',       'manage', 'Manage staff accounts and role assignments'),
  ('banners.read',     'banners',     'read',   'View homepage banners'),
  ('banners.write',    'banners',     'write',  'Create, edit, and manage homepage banners'),
  ('shipping.read',    'shipping',    'read',   'View shipping configuration'),
  ('shipping.update',  'shipping',    'update', 'Update shipping settings and delivery-stage tracking'),
  ('settings.read',    'settings',    'read',   'View website and business settings'),
  ('settings.write',   'settings',    'write',  'Update website and business settings')
ON CONFLICT (code) DO NOTHING;

-- 23.3 Approved least-privilege role-permission matrix
INSERT INTO public.role_permissions (role_code, permission_code)
VALUES
  -- Super Admin receives every permission
  ('super_admin', 'dashboard.read'),
  ('super_admin', 'products.read'),    ('super_admin', 'products.write'),
  ('super_admin', 'brands.read'),      ('super_admin', 'brands.write'),
  ('super_admin', 'categories.read'),  ('super_admin', 'categories.write'),
  ('super_admin', 'suppliers.read'),   ('super_admin', 'suppliers.write'),
  ('super_admin', 'inventory.read'),   ('super_admin', 'inventory.write'),
  ('super_admin', 'taxes.read'),       ('super_admin', 'taxes.write'),
  ('super_admin', 'coupons.read'),     ('super_admin', 'coupons.write'),
  ('super_admin', 'orders.read'),      ('super_admin', 'orders.update'),
  ('super_admin', 'customers.read'),   ('super_admin', 'customers.update'),
  ('super_admin', 'staff.manage'),
  ('super_admin', 'banners.read'),     ('super_admin', 'banners.write'),
  ('super_admin', 'shipping.read'),    ('super_admin', 'shipping.update'),
  ('super_admin', 'settings.read'),    ('super_admin', 'settings.write'),

  -- Product Manager
  ('product_manager', 'dashboard.read'),
  ('product_manager', 'products.read'),   ('product_manager', 'products.write'),
  ('product_manager', 'brands.read'),     ('product_manager', 'brands.write'),
  ('product_manager', 'categories.read'), ('product_manager', 'categories.write'),
  ('product_manager', 'suppliers.read'),  ('product_manager', 'suppliers.write'),
  ('product_manager', 'inventory.read'),  ('product_manager', 'inventory.write'),
  ('product_manager', 'taxes.read'),
  ('product_manager', 'coupons.read'),    ('product_manager', 'coupons.write'),
  ('product_manager', 'orders.read'),
  ('product_manager', 'banners.read'),    ('product_manager', 'banners.write'),

  -- Order Manager
  ('order_manager', 'dashboard.read'),
  ('order_manager', 'products.read'),
  ('order_manager', 'brands.read'),
  ('order_manager', 'categories.read'),
  ('order_manager', 'inventory.read'),
  ('order_manager', 'taxes.read'),
  ('order_manager', 'coupons.read'),
  ('order_manager', 'orders.read'),       ('order_manager', 'orders.update'),
  ('order_manager', 'customers.read'),
  ('order_manager', 'shipping.read'),

  -- Delivery Manager
  ('delivery_manager', 'dashboard.read'),
  ('delivery_manager', 'products.read'),
  ('delivery_manager', 'brands.read'),
  ('delivery_manager', 'categories.read'),
  ('delivery_manager', 'suppliers.read'),
  ('delivery_manager', 'inventory.read'),
  ('delivery_manager', 'orders.read'),
  ('delivery_manager', 'customers.read'),
  ('delivery_manager', 'shipping.read'),  ('delivery_manager', 'shipping.update'),

  -- Customer Support
  ('customer_support', 'dashboard.read'),
  ('customer_support', 'products.read'),
  ('customer_support', 'brands.read'),
  ('customer_support', 'categories.read'),
  ('customer_support', 'inventory.read'),
  ('customer_support', 'orders.read'),
  ('customer_support', 'customers.read'), ('customer_support', 'customers.update'),
  ('customer_support', 'shipping.read'),

  -- Accountant
  ('accountant', 'dashboard.read'),
  ('accountant', 'products.read'),
  ('accountant', 'brands.read'),
  ('accountant', 'categories.read'),
  ('accountant', 'suppliers.read'),
  ('accountant', 'inventory.read'),
  ('accountant', 'taxes.read'),           ('accountant', 'taxes.write'),
  ('accountant', 'coupons.read'),
  ('accountant', 'orders.read'),
  ('accountant', 'customers.read'),
  ('accountant', 'shipping.read'),
  ('accountant', 'settings.read')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- 23.4 Baseline typed business & shipping settings (no invented tax/delivery charges)
INSERT INTO public.business_settings (
  id, store_name, tagline, logo_url, currency_code, currency_symbol,
  default_language, enabled_languages, is_gst_registered, tax_pricing_mode
)
VALUES (
  TRUE, 'BUYZEN', 'Shop Smarter. Live Better.', '/brand/buyzen-logo.png',
  'INR', 'â‚¹', 'en', ARRAY['en', 'hi'], FALSE, 'unconfigured'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.shipping_settings (id, shipping_mode, is_active)
VALUES (TRUE, 'unconfigured', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 23.5 Official BUYZEN parent categories (7) and subcategories (22)
INSERT INTO public.categories (name, name_hi, slug, description, display_order, is_active)
VALUES
  ('Mobiles',              'à¤®à¥‹à¤¬à¤¾à¤‡à¤²',             'mobiles',              'Smartphones and tablets across major electronics brands.', 1, TRUE),
  ('Computers',            'à¤•à¤‚à¤ªà¥à¤¯à¥‚à¤Ÿà¤°',            'computers',            'Laptops, desktops, and monitors for study, work, and home.', 2, TRUE),
  ('Computer Accessories', 'à¤•à¤‚à¤ªà¥à¤¯à¥‚à¤Ÿà¤° à¤à¤•à¥à¤¸à¥‡à¤¸à¤°à¥€à¤œà¤¼', 'computer-accessories', 'Essential keyboards, mice, chargers, and USB hubs.', 3, TRUE),
  ('Gaming',               'à¤—à¥‡à¤®à¤¿à¤‚à¤—',              'gaming',               'Gaming laptops, precision mice, keyboards, and controllers.', 4, TRUE),
  ('Audio',                'à¤‘à¤¡à¤¿à¤¯à¥‹',              'audio',                'Headphones, earphones, and speakers.', 5, TRUE),
  ('Smart Devices',        'à¤¸à¥à¤®à¤¾à¤°à¥à¤Ÿ à¤¡à¤¿à¤µà¤¾à¤‡à¤¸',      'smart-devices',        'Smartwatches and fitness bands.', 6, TRUE),
  ('Networking',           'à¤¨à¥‡à¤Ÿà¤µà¤°à¥à¤•à¤¿à¤‚à¤—',          'networking',           'Wi-Fi routers, network adapters, and switches.', 7, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (parent_id, name, slug, display_order, is_active)
SELECT p.id, sub.name, sub.slug, sub.ord, TRUE
FROM (
  VALUES
    ('mobiles',              'Android Phones',   'android-phones',   1),
    ('mobiles',              'iPhones',          'iphones',          2),
    ('mobiles',              'Tablets',          'tablets',          3),
    ('computers',            'Laptops',          'laptops',          1),
    ('computers',            'Desktops',         'desktops',         2),
    ('computers',            'Monitors',         'monitors',         3),
    ('computer-accessories', 'Keyboards',        'keyboards',        1),
    ('computer-accessories', 'Mouse',            'mouse',            2),
    ('computer-accessories', 'Chargers',         'chargers',         3),
    ('computer-accessories', 'USB Hubs',         'usb-hubs',         4),
    ('gaming',               'Gaming Laptops',   'gaming-laptops',   1),
    ('gaming',               'Gaming Mouse',     'gaming-mouse',     2),
    ('gaming',               'Gaming Keyboards', 'gaming-keyboards', 3),
    ('gaming',               'Controllers',      'controllers',      4),
    ('audio',                'Headphones',       'headphones',       1),
    ('audio',                'Earphones',        'earphones',        2),
    ('audio',                'Speakers',         'speakers',         3),
    ('smart-devices',        'Smartwatches',     'smartwatches',     1),
    ('smart-devices',        'Fitness Bands',    'fitness-bands',    2),
    ('networking',           'Wi-Fi Routers',    'wi-fi-routers',    1),
    ('networking',           'Network Adapters', 'network-adapters', 2),
    ('networking',           'Network Switches', 'network-switches', 3)
) AS sub(parent_slug, name, slug, ord)
JOIN public.categories p ON p.slug = sub.parent_slug
ON CONFLICT (slug) DO NOTHING;

-- 23.6 Base attribute definitions for product variants
INSERT INTO public.attribute_definitions (code, name, display_order)
VALUES
  ('colour',     'Colour',       1),
  ('ram',        'RAM',          2),
  ('storage',    'Storage',      3),
  ('model_size', 'Model / Size', 4)
ON CONFLICT (code) DO NOTHING;


-- ============================================================================
-- SECTION 24: FIRST-ADMIN BOOTSTRAP INSTRUCTIONS (MANUAL â€” DO NOT HARDCODE)
-- ============================================================================
-- Never seed hardcoded passwords or fake admin accounts.
-- Follow these steps AFTER this script succeeds:
--
-- Step 1: Open Supabase Dashboard -> Authentication -> Users -> "Add user" -> "Create new user".
-- Step 2: Enter your real admin email and a strong password, check "Auto Confirm User", and click Create.
-- Step 3: Copy the newly created User UID (UUID) from the Users list.
-- Step 4: Run ONLY the commented SQL block below in a NEW SQL Editor tab, replacing <YOUR-AUTH-USER-UUID>:
--
--   UPDATE public.user_profiles
--      SET full_name = 'Primary Super Admin', is_customer = FALSE
--    WHERE id = '<YOUR-AUTH-USER-UUID>';
--
--   INSERT INTO public.staff_members (user_id, role_code, is_active, department, notes)
--   VALUES ('<YOUR-AUTH-USER-UUID>', 'super_admin', TRUE, 'Administration', 'Initial manual Super Admin bootstrap')
--   ON CONFLICT (user_id) DO UPDATE
--   SET role_code = 'super_admin', is_active = TRUE;
--
-- Step 5: Sign in to the BUYZEN Admin Panel using that email and password.


-- ============================================================================
-- SECTION 25: VERIFICATION QUERIES (RUN AFTER EXECUTION TO CONFIRM SETUP)
-- ============================================================================
-- 1. Confirm all 27 public tables exist and have RLS enabled (rowsecurity = true):
SELECT
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Confirm total RLS policies created on public schema:
SELECT COUNT(*) AS public_rls_policy_count
FROM pg_policies
WHERE schemaname = 'public';

-- 3. Confirm 4 storage buckets created:
SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('product-images', 'brand-assets', 'category-assets', 'homepage-banners')
ORDER BY id;

-- 4. Single-row complete verification summary:
SELECT
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public')                        AS total_public_tables,
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = TRUE) AS rls_enabled_tables,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'public')                      AS public_rls_policies,
  (SELECT COUNT(*) FROM storage.buckets
    WHERE id IN ('product-images', 'brand-assets', 'category-assets', 'homepage-banners')) AS storage_buckets_count,
  (SELECT COUNT(*) FROM public.staff_roles)           AS roles_count,
  (SELECT COUNT(*) FROM public.staff_permissions)     AS permissions_count,
  (SELECT COUNT(*) FROM public.categories)            AS categories_count,
  (SELECT COUNT(*) FROM public.attribute_definitions) AS attributes_count,
  (SELECT COUNT(*) FROM public.products)              AS products_count,
  (SELECT COUNT(*) FROM public.orders)                AS orders_count,
  (SELECT COUNT(*) FROM public.tax_categories)        AS tax_categories_count;


-- ============================================================================
-- SECTION 26: PHASE 2 — CUSTOMER STOREFRONT TABLES, PUBLIC READ RLS & RPCs
-- (Synced identically with phase2_customer_migration.sql)
-- ============================================================================
-- ============================================================================
-- BUYZEN â€” Phase 2 Additive Customer Storefront Migration
-- ============================================================================
-- Target:          Existing Phase 1 Supabase PostgreSQL database
-- Safety:          100% additive & idempotent. Does NOT delete or alter any
--                  existing Phase 1 admin data, brands, categories, or products.
-- Manual execution: Paste into Supabase Dashboard -> SQL Editor and click Run.
-- ============================================================================


-- ============================================================================
-- PART 1: PHASE 2 CUSTOMER TABLES (CART, WISHLIST, REVIEWS, RECENTLY VIEWED)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_user_product_variant
  ON public.cart_items (user_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT,
  comment TEXT NOT NULL CHECK (char_length(trim(comment)) >= 3),
  is_approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.recently_viewed_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_recently_viewed_user_time
  ON public.recently_viewed_products (user_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_approved
  ON public.product_reviews (product_id, is_approved, created_at DESC);

-- Maintain updated_at
DROP TRIGGER IF EXISTS trg_cart_items_updated_at ON public.cart_items;
CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_product_reviews_updated_at ON public.product_reviews;
CREATE TRIGGER trg_product_reviews_updated_at
  BEFORE UPDATE ON public.product_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-staff customers from escalating account status or admin flags
CREATE OR REPLACE FUNCTION public.prevent_customer_profile_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_super_admin() OR public.has_admin_permission('customers.update')) THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.is_customer IS DISTINCT FROM OLD.is_customer
       OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes THEN
      RAISE EXCEPTION 'Forbidden: customers cannot modify account status or staff flags.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_customer_profile_escalation ON public.user_profiles;
CREATE TRIGGER trg_prevent_customer_profile_escalation
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_customer_profile_escalation();


-- ============================================================================
-- PART 2: ENABLE RLS & PUBLIC STOREFRONT READ-ONLY POLICIES
-- ============================================================================
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recently_viewed_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "storefront_public_brands_read" ON public.brands;
CREATE POLICY "storefront_public_brands_read" ON public.brands
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "storefront_public_categories_read" ON public.categories;
CREATE POLICY "storefront_public_categories_read" ON public.categories
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "storefront_public_products_read" ON public.products;
CREATE POLICY "storefront_public_products_read" ON public.products
  FOR SELECT TO anon, authenticated
  USING (status = 'active' AND archived_at IS NULL);

DROP POLICY IF EXISTS "storefront_public_product_images_read" ON public.product_images;
CREATE POLICY "storefront_public_product_images_read" ON public.product_images
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.status = 'active' AND p.archived_at IS NULL
    )
  );

DROP POLICY IF EXISTS "storefront_public_variants_read" ON public.product_variants;
CREATE POLICY "storefront_public_variants_read" ON public.product_variants
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE AND archived_at IS NULL);

DROP POLICY IF EXISTS "storefront_public_attr_defs_read" ON public.attribute_definitions;
CREATE POLICY "storefront_public_attr_defs_read" ON public.attribute_definitions
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "storefront_public_attr_vals_read" ON public.attribute_values;
CREATE POLICY "storefront_public_attr_vals_read" ON public.attribute_values
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "storefront_public_variant_opts_read" ON public.product_variant_options;
CREATE POLICY "storefront_public_variant_opts_read" ON public.product_variant_options
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "storefront_public_banners_read" ON public.homepage_banners;
CREATE POLICY "storefront_public_banners_read" ON public.homepage_banners
  FOR SELECT TO anon, authenticated
  USING (
    is_active = TRUE
    AND (starts_at IS NULL OR starts_at <= NOW())
    AND (ends_at IS NULL OR ends_at >= NOW())
  );

DROP POLICY IF EXISTS "storefront_public_coupons_read" ON public.coupons;
CREATE POLICY "storefront_public_coupons_read" ON public.coupons
  FOR SELECT TO anon, authenticated
  USING (
    is_active = TRUE
    AND (starts_at IS NULL OR starts_at <= NOW())
    AND (ends_at IS NULL OR ends_at >= NOW())
    AND (usage_limit IS NULL OR usage_count < usage_limit)
  );

DROP POLICY IF EXISTS "storefront_public_tax_categories_read" ON public.tax_categories;
CREATE POLICY "storefront_public_tax_categories_read" ON public.tax_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "storefront_public_business_settings_read" ON public.business_settings;
CREATE POLICY "storefront_public_business_settings_read" ON public.business_settings
  FOR SELECT TO anon, authenticated
  USING (id = TRUE);

DROP POLICY IF EXISTS "storefront_public_shipping_settings_read" ON public.shipping_settings;
CREATE POLICY "storefront_public_shipping_settings_read" ON public.shipping_settings
  FOR SELECT TO anon, authenticated
  USING (id = TRUE AND is_active = TRUE);


-- ============================================================================
-- PART 3: CUSTOMER OWNER-SCOPED RLS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "profiles_customer_self_update" ON public.user_profiles;
CREATE POLICY "profiles_customer_self_update" ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "customer_addresses_self_all" ON public.customer_addresses;
CREATE POLICY "customer_addresses_self_all" ON public.customer_addresses
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "cart_items_self_all" ON public.cart_items;
CREATE POLICY "cart_items_self_all" ON public.cart_items
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "wishlist_items_self_all" ON public.wishlist_items;
CREATE POLICY "wishlist_items_self_all" ON public.wishlist_items
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "recently_viewed_self_all" ON public.recently_viewed_products;
CREATE POLICY "recently_viewed_self_all" ON public.recently_viewed_products
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "product_reviews_public_read" ON public.product_reviews;
DROP POLICY IF EXISTS "product_reviews_anon_read" ON public.product_reviews;
DROP POLICY IF EXISTS "product_reviews_auth_read" ON public.product_reviews;

CREATE POLICY "product_reviews_anon_read" ON public.product_reviews
  FOR SELECT TO anon
  USING (is_approved = TRUE);

CREATE POLICY "product_reviews_auth_read" ON public.product_reviews
  FOR SELECT TO authenticated
  USING (is_approved = TRUE OR user_id = auth.uid() OR public.is_active_staff());

DROP POLICY IF EXISTS "product_reviews_self_write" ON public.product_reviews;
CREATE POLICY "product_reviews_self_write" ON public.product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "product_reviews_self_update" ON public.product_reviews;
CREATE POLICY "product_reviews_self_update" ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_active_staff())
  WITH CHECK (user_id = auth.uid() OR public.is_active_staff());

DROP POLICY IF EXISTS "product_reviews_self_delete" ON public.product_reviews;
CREATE POLICY "product_reviews_self_delete" ON public.product_reviews
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_active_staff());

-- Keep internal admin_notes private: remove broad customer SELECT on public.orders
-- Customers read their orders through customer_list_orders() & customer_get_order_detail() below.
DROP POLICY IF EXISTS "orders_customer_self_read" ON public.orders;
DROP POLICY IF EXISTS "order_items_customer_self_read" ON public.order_items;
DROP POLICY IF EXISTS "order_history_customer_self_read" ON public.order_status_history;


-- ============================================================================
-- PART 4: TRUSTED CUSTOMER RPCs (CART MERGE, CHECKOUT PREVIEW, PLACE ORDER,
--         SAFE ORDER LIST/DETAIL, CANCEL ORDER, RETURN REQUEST)
-- ============================================================================

-- 4.1 Safe Guest-Cart Merge RPC (solves expression-index upsert limitations)
CREATE OR REPLACE FUNCTION public.customer_merge_cart(p_items JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_elem JSONB;
  v_prod_id UUID;
  v_var_id UUID;
  v_qty INTEGER;
  v_avail INTEGER;
  v_existing_id UUID;
  v_existing_qty INTEGER;
  v_merged INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RETURN 0;
  END IF;

  INSERT INTO public.user_profiles (id, email, full_name, is_customer)
  SELECT u.id, COALESCE(u.email, ''), COALESCE(u.raw_user_meta_data ->> 'full_name', ''), TRUE
  FROM auth.users u WHERE u.id = v_uid
  ON CONFLICT (id) DO NOTHING;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_prod_id := NULLIF(v_elem ->> 'product_id', '')::UUID;
    v_var_id  := NULLIF(v_elem ->> 'variant_id', '')::UUID;
    v_qty     := GREATEST(1, LEAST(50, COALESCE((v_elem ->> 'quantity')::INTEGER, 1)));

    IF v_prod_id IS NULL THEN
      CONTINUE;
    END IF;

    IF v_var_id IS NOT NULL THEN
      SELECT pv.stock_quantity INTO v_avail
      FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = v_var_id AND pv.product_id = v_prod_id
        AND pv.is_active = TRUE AND pv.archived_at IS NULL
        AND p.status = 'active' AND p.archived_at IS NULL;
    ELSE
      SELECT p.stock_quantity INTO v_avail
      FROM public.products p
      WHERE p.id = v_prod_id AND p.status = 'active' AND p.archived_at IS NULL;
    END IF;

    IF v_avail IS NULL OR v_avail <= 0 THEN
      CONTINUE;
    END IF;

    SELECT id, quantity INTO v_existing_id, v_existing_qty
    FROM public.cart_items
    WHERE user_id = v_uid
      AND product_id = v_prod_id
      AND COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = COALESCE(v_var_id, '00000000-0000-0000-0000-000000000000'::uuid);

    IF v_existing_id IS NOT NULL THEN
      UPDATE public.cart_items
         SET quantity = LEAST(50, LEAST(v_avail, v_existing_qty + v_qty))
       WHERE id = v_existing_id;
    ELSE
      INSERT INTO public.cart_items (user_id, product_id, variant_id, quantity)
      VALUES (v_uid, v_prod_id, v_var_id, LEAST(50, LEAST(v_avail, v_qty)));
    END IF;
    v_merged := v_merged + 1;
  END LOOP;

  RETURN v_merged;
END;
$$;

-- 4.2 Authoritative Read-Only Checkout Preview RPC (Prices, Stock, Coupon, GST, Shipping)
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
  v_item RECORD;
  v_unit_price NUMERIC(12, 2);
  v_unit_mrp NUMERIC(12, 2);
  v_avail INTEGER;
  v_line NUMERIC(12, 2);
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := 0;
  v_shipping NUMERIC(12, 2) := 0;
  v_cgst NUMERIC(12, 2) := 0;
  v_sgst NUMERIC(12, 2) := 0;
  v_igst NUMERIC(12, 2) := 0;
  v_tax_total NUMERIC(12, 2) := 0;
  v_grand NUMERIC(12, 2) := 0;
  v_intra_state BOOLEAN := TRUE;
  v_coupon_valid BOOLEAN := FALSE;
  v_coupon_msg TEXT := NULL;
  v_unavailable JSONB := '[]'::jsonb;
  v_item_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_biz FROM public.business_settings WHERE id = TRUE;
  SELECT * INTO v_ship FROM public.shipping_settings WHERE id = TRUE;

  IF v_biz.state_code IS NOT NULL AND p_shipping_state IS NOT NULL AND trim(p_shipping_state) <> '' THEN
    v_intra_state := lower(trim(v_biz.state_code)) = lower(trim(p_shipping_state));
  END IF;

  FOR v_item IN
    SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.mrp, p.selling_price, p.stock_quantity AS product_stock,
           p.status AS product_status, p.archived_at,
           tc.cgst_rate, tc.sgst_rate, tc.igst_rate
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.tax_categories tc ON tc.id = p.tax_category_id AND tc.is_active = TRUE
    WHERE ci.user_id = v_uid
  LOOP
    v_item_count := v_item_count + 1;

    IF v_item.product_status <> 'active' OR v_item.archived_at IS NOT NULL THEN
      v_unavailable := v_unavailable || jsonb_build_object('product_name', v_item.product_name, 'reason', 'No longer available');
      CONTINUE;
    END IF;

    IF v_item.variant_id IS NOT NULL THEN
      SELECT COALESCE(pv.selling_price_override, v_item.selling_price),
             COALESCE(pv.mrp_override, v_item.mrp),
             pv.stock_quantity
        INTO v_unit_price, v_unit_mrp, v_avail
      FROM public.product_variants pv
      WHERE pv.id = v_item.variant_id AND pv.is_active = TRUE AND pv.archived_at IS NULL;
    ELSE
      v_unit_price := v_item.selling_price;
      v_unit_mrp   := v_item.mrp;
      v_avail      := v_item.product_stock;
    END IF;

    IF v_avail IS NULL OR v_avail < v_item.quantity THEN
      v_unavailable := v_unavailable || jsonb_build_object(
        'product_name', v_item.product_name,
        'reason', format('Only %s available (requested %s)', COALESCE(v_avail, 0), v_item.quantity)
      );
      CONTINUE;
    END IF;

    v_line := v_unit_price * v_item.quantity;
    v_subtotal := v_subtotal + v_line;

    -- Compute GST ONLY when business is explicitly GST-registered & product has an active tax category
    IF v_biz.is_gst_registered = TRUE AND v_biz.tax_pricing_mode <> 'unconfigured' AND v_item.igst_rate IS NOT NULL THEN
      IF v_intra_state THEN
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_cgst := v_cgst + ROUND((v_line * COALESCE(v_item.cgst_rate, 0)) / 100.0, 2);
          v_sgst := v_sgst + ROUND((v_line * COALESCE(v_item.sgst_rate, 0)) / 100.0, 2);
        ELSE
          -- Tax-inclusive extraction
          DECLARE
            v_comb NUMERIC := COALESCE(v_item.cgst_rate, 0) + COALESCE(v_item.sgst_rate, 0);
            v_incl NUMERIC := CASE WHEN v_comb > 0 THEN ROUND(v_line - (v_line / (1 + v_comb / 100.0)), 2) ELSE 0 END;
          BEGIN
            v_cgst := v_cgst + ROUND(v_incl / 2.0, 2);
            v_sgst := v_sgst + (v_incl - ROUND(v_incl / 2.0, 2));
          END;
        END IF;
      ELSE
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_igst := v_igst + ROUND((v_line * COALESCE(v_item.igst_rate, 0)) / 100.0, 2);
        ELSE
          v_igst := v_igst + CASE WHEN COALESCE(v_item.igst_rate, 0) > 0
            THEN ROUND(v_line - (v_line / (1 + v_item.igst_rate / 100.0)), 2)
            ELSE 0 END;
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- Coupon validation
  IF p_coupon_code IS NOT NULL AND trim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE code = upper(trim(p_coupon_code)) AND is_active = TRUE;

    IF NOT FOUND THEN
      v_coupon_msg := 'Coupon code is invalid or inactive.';
    ELSIF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > NOW() THEN
      v_coupon_msg := 'This coupon is not active yet.';
    ELSIF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < NOW() THEN
      v_coupon_msg := 'This coupon has expired.';
    ELSIF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit THEN
      v_coupon_msg := 'This coupon has reached its usage limit.';
    ELSIF v_subtotal < v_coupon.min_cart_amount THEN
      v_coupon_msg := format('Minimum cart value of â‚¹%s required for %s.', v_coupon.min_cart_amount, v_coupon.code);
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
      v_coupon_msg := format('Coupon %s applied (-â‚¹%s).', v_coupon.code, v_discount);
    END IF;
  END IF;

  -- Shipping
  IF v_ship.id IS NOT NULL AND v_ship.is_active = TRUE AND v_subtotal > 0 THEN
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

  v_tax_total := v_cgst + v_sgst + v_igst;
  v_grand := GREATEST(
    0,
    v_subtotal - v_discount + v_shipping
    + CASE WHEN v_biz.is_gst_registered = TRUE AND v_biz.tax_pricing_mode = 'tax_exclusive' THEN v_tax_total ELSE 0 END
  );

  RETURN jsonb_build_object(
    'item_count', v_item_count,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'coupon_valid', v_coupon_valid,
    'coupon_message', v_coupon_msg,
    'is_gst_registered', COALESCE(v_biz.is_gst_registered, FALSE),
    'tax_pricing_mode', COALESCE(v_biz.tax_pricing_mode::text, 'unconfigured'),
    'cgst_total', v_cgst,
    'sgst_total', v_sgst,
    'igst_total', v_igst,
    'tax_total', v_tax_total,
    'shipping_charge', v_shipping,
    'grand_total', v_grand,
    'unavailable_items', v_unavailable
  );
END;
$$;

-- 4.3 Upgrade customer_place_order with authoritative GST + Variant Snapshot support
DROP FUNCTION IF EXISTS public.customer_place_order(JSONB, JSONB, TEXT, TEXT);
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
  v_order public.orders;
  v_order_num TEXT;
  v_cart_count INTEGER;
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := 0;
  v_shipping NUMERIC(12, 2) := 0;
  v_tax_total NUMERIC(12, 2) := 0;
  v_grand NUMERIC(12, 2) := 0;
  v_intra_state BOOLEAN := TRUE;
  v_item RECORD;
  v_unit_price NUMERIC(12, 2);
  v_unit_mrp NUMERIC(12, 2);
  v_sku TEXT;
  v_avail INTEGER;
  v_var_name TEXT;
  v_line NUMERIC(12, 2);
  v_item_cgst NUMERIC(12, 2);
  v_item_sgst NUMERIC(12, 2);
  v_item_igst NUMERIC(12, 2);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  IF p_shipping_address IS NULL OR COALESCE(trim(p_shipping_address ->> 'address_line1'), '') = '' THEN
    RAISE EXCEPTION 'A complete shipping address is required.';
  END IF;

  INSERT INTO public.user_profiles (id, email, full_name, is_customer)
  SELECT u.id, COALESCE(u.email, ''), COALESCE(u.raw_user_meta_data ->> 'full_name', ''), TRUE
  FROM auth.users u WHERE u.id = v_uid
  ON CONFLICT (id) DO NOTHING;

  SELECT COUNT(*) INTO v_cart_count FROM public.cart_items WHERE user_id = v_uid;
  IF v_cart_count = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.';
  END IF;

  SELECT * INTO v_biz FROM public.business_settings WHERE id = TRUE;
  SELECT * INTO v_ship FROM public.shipping_settings WHERE id = TRUE;

  IF v_biz.state_code IS NOT NULL AND COALESCE(trim(p_shipping_address ->> 'state'), '') <> '' THEN
    v_intra_state := lower(trim(v_biz.state_code)) = lower(trim(p_shipping_address ->> 'state'));
  END IF;

  -- First pass: lock rows, validate stock & accumulate authoritative subtotal + tax
  FOR v_item IN
    SELECT ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.sku AS product_sku, p.mrp, p.selling_price,
           p.stock_quantity AS product_stock, p.status AS product_status, p.archived_at,
           tc.cgst_rate, tc.sgst_rate, tc.igst_rate
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.tax_categories tc ON tc.id = p.tax_category_id AND tc.is_active = TRUE
    WHERE ci.user_id = v_uid
    ORDER BY ci.created_at
  LOOP
    IF v_item.product_status <> 'active' OR v_item.archived_at IS NOT NULL THEN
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

    v_line := v_unit_price * v_item.quantity;
    v_subtotal := v_subtotal + v_line;

    IF v_biz.is_gst_registered = TRUE AND v_biz.tax_pricing_mode <> 'unconfigured' AND v_item.igst_rate IS NOT NULL THEN
      IF v_intra_state THEN
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_tax_total := v_tax_total + ROUND((v_line * (COALESCE(v_item.cgst_rate, 0) + COALESCE(v_item.sgst_rate, 0))) / 100.0, 2);
        ELSE
          v_tax_total := v_tax_total + ROUND(v_line - (v_line / (1 + (COALESCE(v_item.cgst_rate, 0) + COALESCE(v_item.sgst_rate, 0)) / 100.0)), 2);
        END IF;
      ELSE
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_tax_total := v_tax_total + ROUND((v_line * COALESCE(v_item.igst_rate, 0)) / 100.0, 2);
        ELSE
          v_tax_total := v_tax_total + ROUND(v_line - (v_line / (1 + COALESCE(v_item.igst_rate, 0) / 100.0)), 2);
        END IF;
      END IF;
    END IF;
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
    IF v_subtotal < v_coupon.min_cart_amount THEN RAISE EXCEPTION 'Minimum cart amount for "%" is â‚¹%.', v_coupon.code, v_coupon.min_cart_amount; END IF;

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

  -- Calculate shipping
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

  v_grand := GREATEST(
    0,
    v_subtotal - v_discount + v_shipping
    + CASE WHEN v_biz.is_gst_registered = TRUE AND v_biz.tax_pricing_mode = 'tax_exclusive' THEN v_tax_total ELSE 0 END
  );
  v_order_num := 'BZ-' || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number, customer_id, order_status, payment_status, currency_code,
    subtotal, discount_total, tax_total, shipping_charge, grand_total,
    coupon_code_snapshot, billing_address_snapshot, shipping_address_snapshot, customer_notes
  )
  VALUES (
    v_order_num, v_uid, 'pending', 'unpaid', 'INR',
    v_subtotal, v_discount, v_tax_total, v_shipping, v_grand,
    CASE WHEN v_coupon.id IS NOT NULL THEN v_coupon.code ELSE NULL END,
    COALESCE(p_billing_address, p_shipping_address),
    p_shipping_address,
    NULLIF(trim(COALESCE(p_customer_notes, '')), '')
  )
  RETURNING * INTO v_order;

  -- Second pass: write immutable snapshots & decrement stock atomically
  FOR v_item IN
    SELECT ci.product_id, ci.variant_id, ci.quantity,
           p.name AS product_name, p.sku AS product_sku, p.mrp, p.selling_price,
           p.stock_quantity AS product_stock,
           tc.name AS tax_name, tc.hsn_sac_code, tc.cgst_rate, tc.sgst_rate, tc.igst_rate
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.tax_categories tc ON tc.id = p.tax_category_id AND tc.is_active = TRUE
    WHERE ci.user_id = v_uid
  LOOP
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

    v_line := v_unit_price * v_item.quantity;
    v_item_cgst := 0; v_item_sgst := 0; v_item_igst := 0;

    IF v_biz.is_gst_registered = TRUE AND v_biz.tax_pricing_mode <> 'unconfigured' AND v_item.igst_rate IS NOT NULL THEN
      IF v_intra_state THEN
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_item_cgst := ROUND((v_line * COALESCE(v_item.cgst_rate, 0)) / 100.0, 2);
          v_item_sgst := ROUND((v_line * COALESCE(v_item.sgst_rate, 0)) / 100.0, 2);
        ELSE
          v_item_cgst := ROUND((v_line - (v_line / (1 + (COALESCE(v_item.cgst_rate, 0) + COALESCE(v_item.sgst_rate, 0)) / 100.0))) / 2.0, 2);
          v_item_sgst := v_item_cgst;
        END IF;
      ELSE
        IF v_biz.tax_pricing_mode = 'tax_exclusive' THEN
          v_item_igst := ROUND((v_line * COALESCE(v_item.igst_rate, 0)) / 100.0, 2);
        ELSE
          v_item_igst := ROUND(v_line - (v_line / (1 + COALESCE(v_item.igst_rate, 0) / 100.0)), 2);
        END IF;
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot, variant_snapshot,
      quantity, unit_mrp, unit_price, discount_amount,
      cgst_amount, sgst_amount, igst_amount, tax_rate_snapshot, line_total
    )
    VALUES (
      v_order.id, v_item.product_id, v_item.variant_id, v_item.product_name, v_sku,
      CASE WHEN v_var_name IS NOT NULL THEN jsonb_build_object('variant_name', v_var_name) ELSE NULL END,
      v_item.quantity, v_unit_mrp, v_unit_price,
      GREATEST(0, (v_unit_mrp - v_unit_price) * v_item.quantity),
      v_item_cgst, v_item_sgst, v_item_igst,
      CASE WHEN v_item.tax_name IS NOT NULL THEN jsonb_build_object(
        'name', v_item.tax_name, 'hsn_sac_code', v_item.hsn_sac_code,
        'cgst_rate', v_item.cgst_rate, 'sgst_rate', v_item.sgst_rate, 'igst_rate', v_item.igst_rate
      ) ELSE NULL END,
      v_line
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

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (v_order.id, NULL, 'pending', 'Order placed by customer (pending payment confirmation)', v_uid);

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'new_order', 'info',
    'New Order ' || v_order_num,
    'Customer placed order ' || v_order_num || ' totaling â‚¹' || v_grand::text || ' (unpaid).',
    'order', v_order.id::text
  );

  DELETE FROM public.cart_items WHERE user_id = v_uid;

  -- Return safe customer order JSON (omitting admin_notes)
  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'subtotal', v_order.subtotal,
    'discount_total', v_order.discount_total,
    'tax_total', v_order.tax_total,
    'shipping_charge', v_order.shipping_charge,
    'grand_total', v_order.grand_total,
    'placed_at', v_order.placed_at
  );
END;
$$;

-- 4.4 Safe Customer Order List RPC (excludes internal admin_notes)
CREATE OR REPLACE FUNCTION public.customer_list_orders()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'order_status', o.order_status,
        'payment_status', o.payment_status,
        'currency_code', o.currency_code,
        'subtotal', o.subtotal,
        'discount_total', o.discount_total,
        'tax_total', o.tax_total,
        'shipping_charge', o.shipping_charge,
        'grand_total', o.grand_total,
        'coupon_code_snapshot', o.coupon_code_snapshot,
        'shipping_address_snapshot', o.shipping_address_snapshot,
        'manual_tracking_ref', o.manual_tracking_ref,
        'courier_name', o.courier_name,
        'placed_at', o.placed_at,
        'items', (
          SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
              'id', oi.id,
              'product_id', oi.product_id,
              'product_name_snapshot', oi.product_name_snapshot,
              'sku_snapshot', oi.sku_snapshot,
              'variant_snapshot', oi.variant_snapshot,
              'quantity', oi.quantity,
              'unit_price', oi.unit_price,
              'line_total', oi.line_total
            ) ORDER BY oi.created_at
          ), '[]'::jsonb)
          FROM public.order_items oi WHERE oi.order_id = o.id
        )
      ) ORDER BY o.placed_at DESC
    ),
    '[]'::jsonb
  )
  FROM public.orders o
  WHERE o.customer_id = auth.uid();
$$;

-- 4.5 Safe Customer Order Detail RPC (with status timeline, excludes admin_notes)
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
    'currency_code', o.currency_code,
    'subtotal', o.subtotal,
    'discount_total', o.discount_total,
    'tax_total', o.tax_total,
    'shipping_charge', o.shipping_charge,
    'grand_total', o.grand_total,
    'coupon_code_snapshot', o.coupon_code_snapshot,
    'billing_address_snapshot', o.billing_address_snapshot,
    'shipping_address_snapshot', o.shipping_address_snapshot,
    'manual_tracking_ref', o.manual_tracking_ref,
    'courier_name', o.courier_name,
    'customer_notes', o.customer_notes,
    'placed_at', o.placed_at,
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

  RETURN v_result;
END;
$$;

-- 4.6 Customer Cancel Order RPC (own pending/confirmed orders + atomic restock)
DROP FUNCTION IF EXISTS public.customer_cancel_order(UUID, TEXT);
CREATE OR REPLACE FUNCTION public.customer_cancel_order(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'Cancelled by customer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_prev public.order_status_type;
  v_item RECORD;
  v_before INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND customer_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF v_order.order_status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Orders in status "%" cannot be self-cancelled. Please contact support.', v_order.order_status;
  END IF;

  v_prev := v_order.order_status;
  UPDATE public.orders SET order_status = 'cancelled', updated_at = NOW()
   WHERE id = p_order_id RETURNING * INTO v_order;

  FOR v_item IN SELECT * FROM public.order_items WHERE order_id = p_order_id LOOP
    IF v_item.variant_id IS NOT NULL THEN
      SELECT stock_quantity INTO v_before FROM public.product_variants WHERE id = v_item.variant_id FOR UPDATE;
      UPDATE public.product_variants SET stock_quantity = stock_quantity + v_item.quantity WHERE id = v_item.variant_id;
      UPDATE public.products
         SET stock_quantity = (
           SELECT COALESCE(SUM(stock_quantity), 0) FROM public.product_variants
           WHERE product_id = v_item.product_id AND is_active = TRUE AND archived_at IS NULL
         )
       WHERE id = v_item.product_id;
    ELSE
      SELECT stock_quantity INTO v_before FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      UPDATE public.products SET stock_quantity = stock_quantity + v_item.quantity WHERE id = v_item.product_id;
    END IF;

    INSERT INTO public.stock_movements (
      product_id, variant_id, movement_type, quantity_delta,
      stock_before, stock_after, reason, reference_code, actor_id
    )
    VALUES (
      v_item.product_id, v_item.variant_id, 'order_released', v_item.quantity,
      v_before, v_before + v_item.quantity,
      'Released from cancelled order ' || v_order.order_number, v_order.order_number, v_uid
    );
  END LOOP;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (p_order_id, v_prev, 'cancelled', COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled by customer'), v_uid);

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'order_status', 'warning',
    'Order ' || v_order.order_number || ' cancelled by customer',
    'Stock released automatically. Reason: ' || COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled by customer'),
    'order', p_order_id::text
  );

  RETURN jsonb_build_object('id', v_order.id, 'order_status', v_order.order_status);
END;
$$;

-- 4.7 Customer Return Request RPC (own delivered orders only)
CREATE OR REPLACE FUNCTION public.customer_request_return(
  p_order_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'Please provide a return reason (at least 5 characters).';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND customer_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF v_order.order_status <> 'delivered' THEN
    RAISE EXCEPTION 'Return requests can only be submitted for delivered orders.';
  END IF;

  UPDATE public.orders SET order_status = 'return_requested', updated_at = NOW()
   WHERE id = p_order_id RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (p_order_id, 'delivered', 'return_requested', 'Customer return request: ' || trim(p_reason), v_uid);

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'order_status', 'warning',
    'Return Requested: ' || v_order.order_number,
    'Customer requested return. Reason: ' || trim(p_reason),
    'order', p_order_id::text
  );

  RETURN jsonb_build_object('id', v_order.id, 'order_status', v_order.order_status);
END;
$$;

-- Restrict RPC execute permissions explicitly
REVOKE ALL ON FUNCTION public.customer_merge_cart(JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_preview_checkout(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_place_order(JSONB, JSONB, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_list_orders() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_get_order_detail(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_cancel_order(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_request_return(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.customer_merge_cart(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_preview_checkout(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_place_order(JSONB, JSONB, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_list_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_get_order_detail(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_request_return(UUID, TEXT) TO authenticated;


-- ============================================================================
-- PART 5: VERIFICATION SUMMARY QUERY
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('cart_items', 'wishlist_items', 'product_reviews', 'recently_viewed_products')) AS phase2_tables_ready,
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = TRUE) AS total_rls_tables,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'public' AND policyname LIKE 'storefront_public_%') AS public_read_policies,
  (SELECT COUNT(*) FROM public.products WHERE status = 'active' AND archived_at IS NULL) AS active_products_count;

-- ============================================================================
-- SECTION 27: PHASE 3 — STAFF PANEL, RBAC OVERRIDES, TASKS, SUPPORT & DELIVERY
-- (Synced identically with phase3_staff_migration.sql)
-- ============================================================================
-- ============================================================================
-- BUYZEN — Phase 3 Additive Staff Panel & Management System Migration
-- ============================================================================
-- Target:          Existing Phase 1 & Phase 2 Supabase PostgreSQL database
-- Safety:          100% additive & idempotent. Preserves all Phase 1 Admin
--                  and Phase 2 Customer tables, products, images, and orders.
-- Manual execution: Paste into Supabase Dashboard -> SQL Editor and click Run.
-- ============================================================================


-- ============================================================================
-- PART 1: PHASE 2 REVIEW ANON POLICY FIX + ADDITIVE STAFF COLUMNS
-- ============================================================================
-- Fix anon SELECT on product_reviews so logged-out visitors never evaluate is_active_staff()
DROP POLICY IF EXISTS "product_reviews_public_read" ON public.product_reviews;
DROP POLICY IF EXISTS "product_reviews_anon_read" ON public.product_reviews;
DROP POLICY IF EXISTS "product_reviews_auth_read" ON public.product_reviews;

CREATE POLICY "product_reviews_anon_read" ON public.product_reviews
  FOR SELECT TO anon
  USING (is_approved = TRUE);

CREATE POLICY "product_reviews_auth_read" ON public.product_reviews
  FOR SELECT TO authenticated
  USING (is_approved = TRUE OR user_id = auth.uid() OR public.is_active_staff());

-- Additive columns on user_profiles, staff_members, and orders
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS avatar_storage_path TEXT;

ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS staff_code TEXT,
  ADD COLUMN IF NOT EXISTS hired_at DATE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_members_staff_code
  ON public.staff_members (staff_code)
  WHERE staff_code IS NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS assigned_staff_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_notes TEXT;


-- ============================================================================
-- PART 2: NEW PHASE 3 TABLES (ALL RLS ENABLED)
-- ============================================================================

-- 2.1 Individual Staff Permission Overrides (Explicit Grant / Deny)
CREATE TABLE IF NOT EXISTS public.staff_permission_overrides (
  user_id UUID NOT NULL REFERENCES public.staff_members(user_id) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES public.staff_permissions(code) ON DELETE CASCADE,
  effect TEXT NOT NULL CHECK (effect IN ('grant', 'deny')),
  reason TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, permission_code)
);

-- 2.2 Staff Tasks & Assignment History
CREATE TABLE IF NOT EXISTS public.staff_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  module TEXT NOT NULL DEFAULT 'general' CHECK (module IN ('general', 'orders', 'products', 'inventory', 'delivery', 'support', 'finance')),
  related_entity_id TEXT,
  assigned_to UUID NOT NULL REFERENCES public.staff_members(user_id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  work_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_task_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.staff_tasks(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  assigned_to_before UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_to_after UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  note TEXT,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 Customer Support Cases & Notes
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES public.staff_members(user_id) ON DELETE SET NULL,
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) >= 3),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 5),
  category TEXT NOT NULL DEFAULT 'order_issue' CHECK (category IN ('order_issue', 'delivery', 'product_query', 'return_refund', 'account', 'other')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_ticket_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  note TEXT NOT NULL CHECK (char_length(trim(note)) >= 2),
  is_internal BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.4 Shipment & Delivery Operations Records (Manual tracking, no Shiprocket API)
CREATE TABLE IF NOT EXISTS public.shipment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  assigned_to UUID REFERENCES public.staff_members(user_id) ON DELETE SET NULL,
  courier_name TEXT,
  tracking_ref TEXT,
  dispatch_status TEXT NOT NULL DEFAULT 'ready_to_pack' CHECK (
    dispatch_status IN ('ready_to_pack', 'packed', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'delivery_exception')
  ),
  exception_reason TEXT,
  delivery_notes TEXT,
  dispatched_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.5 Recipient-Targeted Staff Notifications
CREATE TABLE IF NOT EXISTS public.staff_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.staff_members(user_id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN ('task_assigned', 'task_due', 'order_assigned', 'support_assigned', 'delivery_update', 'permission_change', 'product_review', 'system')
  ),
  severity public.notification_severity_type NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.6 Product Change Approval Requests (Pricing / Archive changes submitted by Product Manager)
CREATE TABLE IF NOT EXISTS public.product_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES public.staff_members(user_id) ON DELETE RESTRICT,
  proposed_changes JSONB NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_staff_tasks_assignee_status ON public.staff_tasks (assigned_to, status, due_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_customer_status ON public.support_tickets (customer_id, status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assignee_status ON public.support_tickets (assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_shipment_records_status ON public.shipment_records (dispatch_status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_notifications_recipient_unread ON public.staff_notifications (recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_change_requests_status ON public.product_change_requests (status, created_at DESC);

-- Maintain updated_at
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'staff_permission_overrides', 'staff_tasks', 'support_tickets',
    'shipment_records', 'product_change_requests'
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


-- ============================================================================
-- PART 3: GRANULAR PHASE 3 PERMISSIONS SEED & LEAST-PRIVILEGE ROLE DEFAULTS
-- ============================================================================
INSERT INTO public.staff_permissions (code, module, action, description)
VALUES
  ('tasks.view_assigned',   'tasks',    'view',    'View own assigned tasks and task history'),
  ('tasks.update_assigned', 'tasks',    'update',  'Update progress and work notes on own assigned tasks'),
  ('tasks.manage',          'tasks',    'manage',  'Create, assign, and reassign staff tasks (Admin only)'),
  ('activity.view_own',     'activity', 'view',    'View own staff activity logs and work summary'),
  ('staff.monitor',         'staff',    'monitor', 'Monitor all staff activity logs and work performance reports (Admin only)'),
  ('orders.assign',         'orders',   'assign',  'Assign orders to staff members'),
  ('orders.override',       'orders',   'override','Override standard order status workflow (Super Admin only)'),
  ('delivery.view',         'delivery', 'view',    'View dispatch queue and shipment records'),
  ('delivery.update',       'delivery', 'update',  'Update shipment tracking and delivery progress'),
  ('delivery.dispatch',     'delivery', 'dispatch','Mark packed orders as dispatched/shipped'),
  ('shipments.manage',      'delivery', 'manage',  'Manage manual shipment records and delivery exceptions'),
  ('products.pricing',      'products', 'pricing', 'Directly alter product MRP, selling price, or tax category (Admin only)'),
  ('products.archive',      'products', 'archive', 'Archive or restore products (Admin only)'),
  ('products.submit_review','products', 'submit',  'Submit product pricing/status change requests for Admin approval'),
  ('support.view',          'support',  'view',    'View customer support tickets'),
  ('support.manage',        'support',  'manage',  'Respond to, assign, and update customer support cases'),
  ('finance.view',          'finance',  'view',    'View financial summaries, taxes, and refund status records'),
  ('reports.view',          'reports',  'view',    'View operational and financial reports'),
  ('reports.export',        'reports',  'export',  'Export permitted operational or financial summaries')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_code, permission_code)
VALUES
  -- Super Admin receives every permission
  ('super_admin', 'tasks.view_assigned'), ('super_admin', 'tasks.update_assigned'), ('super_admin', 'tasks.manage'),
  ('super_admin', 'activity.view_own'),   ('super_admin', 'staff.monitor'),
  ('super_admin', 'orders.assign'),       ('super_admin', 'orders.override'),
  ('super_admin', 'delivery.view'),       ('super_admin', 'delivery.update'), ('super_admin', 'delivery.dispatch'), ('super_admin', 'shipments.manage'),
  ('super_admin', 'products.pricing'),    ('super_admin', 'products.archive'), ('super_admin', 'products.submit_review'),
  ('super_admin', 'support.view'),        ('super_admin', 'support.manage'),
  ('super_admin', 'finance.view'),        ('super_admin', 'reports.view'), ('super_admin', 'reports.export'),

  -- Product Manager (details, specs, images, stock + submit pricing changes for approval)
  ('product_manager', 'tasks.view_assigned'), ('product_manager', 'tasks.update_assigned'),
  ('product_manager', 'activity.view_own'),   ('product_manager', 'products.submit_review'),

  -- Order Manager
  ('order_manager', 'tasks.view_assigned'), ('order_manager', 'tasks.update_assigned'),
  ('order_manager', 'activity.view_own'),   ('order_manager', 'delivery.view'),

  -- Delivery Manager
  ('delivery_manager', 'tasks.view_assigned'), ('delivery_manager', 'tasks.update_assigned'),
  ('delivery_manager', 'activity.view_own'),   ('delivery_manager', 'orders.read'),
  ('delivery_manager', 'delivery.view'),       ('delivery_manager', 'delivery.update'),
  ('delivery_manager', 'delivery.dispatch'),   ('delivery_manager', 'shipments.manage'),

  -- Customer Support
  ('customer_support', 'tasks.view_assigned'), ('customer_support', 'tasks.update_assigned'),
  ('customer_support', 'activity.view_own'),   ('customer_support', 'orders.read'),
  ('customer_support', 'support.view'),        ('customer_support', 'support.manage'),

  -- Accountant (read-only finance, tax, order financials, reports)
  ('accountant', 'tasks.view_assigned'), ('accountant', 'tasks.update_assigned'),
  ('accountant', 'activity.view_own'),   ('accountant', 'finance.view'),
  ('accountant', 'reports.view'),        ('accountant', 'reports.export')
ON CONFLICT (role_code, permission_code) DO NOTHING;


-- ============================================================================
-- PART 4: HARDENED RBAC PRECEDENCE ENGINE & COLUMN-PROTECTION TRIGGERS
-- ============================================================================

-- 4.1 Hardened is_active_staff: requires active staff_members AND active user_profiles
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    JOIN public.user_profiles up ON up.id = sm.user_id
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = TRUE
      AND up.account_status = 'active'
  );
$$;

-- 4.2 Hardened is_super_admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    JOIN public.user_profiles up ON up.id = sm.user_id
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = TRUE
      AND up.account_status = 'active'
      AND sm.role_code = 'super_admin'
  );
$$;

-- 4.3 Granular Permission Check with Precedence:
--     1. Disabled/inactive -> FALSE
--     2. Super Admin -> TRUE
--     3. Admin-only lockout -> FALSE for non-super-admin
--     4. Individual DENY -> FALSE
--     5. Individual GRANT -> TRUE
--     6. Role default -> TRUE/FALSE
CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.staff_role_code;
  v_override TEXT;
  v_has_role_perm BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT sm.role_code INTO v_role
  FROM public.staff_members sm
  JOIN public.user_profiles up ON up.id = sm.user_id
  WHERE sm.user_id = auth.uid()
    AND sm.is_active = TRUE
    AND up.account_status = 'active';

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF v_role = 'super_admin' THEN
    RETURN TRUE;
  END IF;

  -- Admin-only capabilities cannot be delegated to ordinary staff
  IF p_permission_code IN (
    'staff.manage', 'staff.monitor', 'tasks.manage',
    'settings.write', 'taxes.write', 'orders.override'
  ) THEN
    RETURN FALSE;
  END IF;

  SELECT effect INTO v_override
  FROM public.staff_permission_overrides
  WHERE user_id = auth.uid() AND permission_code = p_permission_code;

  IF v_override = 'deny' THEN
    RETURN FALSE;
  END IF;

  IF v_override = 'grant' THEN
    RETURN TRUE;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.role_permissions
    WHERE role_code = v_role AND permission_code = p_permission_code
  ) INTO v_has_role_perm;

  RETURN v_has_role_perm;
END;
$$;

-- 4.4 Block granting Admin-Only overrides at table constraint level
CREATE OR REPLACE FUNCTION public.prevent_admin_only_override()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_role public.staff_role_code;
BEGIN
  SELECT role_code INTO v_target_role FROM public.staff_members WHERE user_id = NEW.user_id;
  IF v_target_role <> 'super_admin'
     AND NEW.effect = 'grant'
     AND NEW.permission_code IN (
       'staff.manage', 'staff.monitor', 'tasks.manage',
       'settings.write', 'taxes.write', 'orders.override'
     ) THEN
    RAISE EXCEPTION 'Forbidden: administrator-only permission "%" cannot be granted to ordinary staff.', NEW.permission_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_only_override ON public.staff_permission_overrides;
CREATE TRIGGER trg_prevent_admin_only_override
  BEFORE INSERT OR UPDATE ON public.staff_permission_overrides
  FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_only_override();

-- 4.5 Column-Protection Trigger on public.orders (Blocks financial/payment tampering via direct REST)
CREATE OR REPLACE FUNCTION public.protect_orders_financial_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('buyzen.trusted_rpc', TRUE) = 'on' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.order_number IS DISTINCT FROM OLD.order_number
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
     OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
     OR NEW.discount_total IS DISTINCT FROM OLD.discount_total
     OR NEW.tax_total IS DISTINCT FROM OLD.tax_total
     OR NEW.shipping_charge IS DISTINCT FROM OLD.shipping_charge
     OR NEW.grand_total IS DISTINCT FROM OLD.grand_total
     OR NEW.billing_address_snapshot IS DISTINCT FROM OLD.billing_address_snapshot
     OR NEW.shipping_address_snapshot IS DISTINCT FROM OLD.shipping_address_snapshot
     OR NEW.order_status IS DISTINCT FROM OLD.order_status THEN
    RAISE EXCEPTION 'Forbidden: financial snapshots, payment_status, and order_status must only be changed through authorized workflows.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_orders_financial_columns ON public.orders;
CREATE TRIGGER trg_protect_orders_financial_columns
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_orders_financial_columns();

-- 4.6 Column-Protection Trigger on public.products (Protects MRP/price/GST/archive unless Super Admin or explicit permission)
CREATE OR REPLACE FUNCTION public.protect_products_restricted_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('buyzen.trusted_rpc', TRUE) = 'on' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  IF (NEW.mrp IS DISTINCT FROM OLD.mrp
      OR NEW.selling_price IS DISTINCT FROM OLD.selling_price
      OR NEW.tax_category_id IS DISTINCT FROM OLD.tax_category_id)
     AND NOT public.has_admin_permission('products.pricing') THEN
    RAISE EXCEPTION 'Forbidden: direct pricing/tax edits require products.pricing permission. Submit a change request for Admin review.';
  END IF;

  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at
     AND NOT public.has_admin_permission('products.archive') THEN
    RAISE EXCEPTION 'Forbidden: archiving or restoring products requires products.archive permission.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_products_restricted_columns ON public.products;
CREATE TRIGGER trg_protect_products_restricted_columns
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.protect_products_restricted_columns();

-- Patch existing Phase 1 & Phase 2 RPCs to set local trusted_rpc flag where needed
CREATE OR REPLACE FUNCTION public.admin_adjust_stock(
  p_product_id UUID,
  p_variant_id UUID,
  p_movement_type public.stock_movement_type,
  p_quantity_delta INTEGER,
  p_reason TEXT,
  p_reference_code TEXT DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before INTEGER;
  v_after INTEGER;
  v_threshold INTEGER;
  v_label TEXT;
  v_movement public.stock_movements;
  v_total_variant_stock INTEGER;
BEGIN
  IF NOT public.has_admin_permission('inventory.write') THEN
    RAISE EXCEPTION 'Forbidden: missing inventory.write permission.';
  END IF;
  IF p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'Quantity change must not be zero.';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A reason of at least 3 characters is required for stock adjustments.';
  END IF;

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

  IF p_variant_id IS NOT NULL THEN
    SELECT pv.stock_quantity, pv.low_stock_threshold, p.name || ' (' || pv.variant_name || ')'
      INTO v_before, v_threshold, v_label
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = p_variant_id AND pv.product_id = p_product_id
    FOR UPDATE OF pv;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product variant not found.'; END IF;

    v_after := v_before + p_quantity_delta;
    IF v_after < 0 THEN RAISE EXCEPTION 'Negative stock is not allowed (current: %).', v_before; END IF;

    UPDATE public.product_variants SET stock_quantity = v_after, updated_at = NOW() WHERE id = p_variant_id;
    SELECT COALESCE(SUM(stock_quantity), 0) INTO v_total_variant_stock
    FROM public.product_variants WHERE product_id = p_product_id AND is_active = TRUE AND archived_at IS NULL;
    UPDATE public.products SET stock_quantity = v_total_variant_stock, updated_by = auth.uid(), updated_at = NOW() WHERE id = p_product_id;
  ELSE
    SELECT stock_quantity, low_stock_threshold, name INTO v_before, v_threshold, v_label
    FROM public.products WHERE id = p_product_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product not found.'; END IF;

    v_after := v_before + p_quantity_delta;
    IF v_after < 0 THEN RAISE EXCEPTION 'Negative stock is not allowed (current: %).', v_before; END IF;

    UPDATE public.products SET stock_quantity = v_after, updated_by = auth.uid(), updated_at = NOW() WHERE id = p_product_id;
  END IF;

  INSERT INTO public.stock_movements (
    product_id, variant_id, movement_type, quantity_delta,
    stock_before, stock_after, reason, reference_code, actor_id
  )
  VALUES (
    p_product_id, p_variant_id, p_movement_type, p_quantity_delta,
    v_before, v_after, trim(p_reason), NULLIF(trim(COALESCE(p_reference_code, '')), ''), auth.uid()
  )
  RETURNING * INTO v_movement;

  IF v_after = 0 THEN
    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    SELECT 'out_of_stock', 'critical', 'Out of Stock: ' || v_label, v_label || ' reached 0 units.',
           CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
           COALESCE(p_variant_id, p_product_id)::text
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_notifications n
       WHERE n.entity_type = CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END
         AND n.entity_id = COALESCE(p_variant_id, p_product_id)::text
         AND n.category = 'out_of_stock'
         AND n.is_read = FALSE
    );
  ELSIF v_after <= v_threshold THEN
    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    SELECT 'low_stock', 'warning', 'Low Stock: ' || v_label, v_label || ' is down to ' || v_after || ' units.',
           CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
           COALESCE(p_variant_id, p_product_id)::text
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_notifications n
       WHERE n.entity_type = CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END
         AND n.entity_id = COALESCE(p_variant_id, p_product_id)::text
         AND n.category = 'low_stock'
         AND n.is_read = FALSE
    );
  END IF;

  PERFORM public.admin_log_activity(
    'stock.adjusted',
    CASE WHEN p_variant_id IS NOT NULL THEN 'product_variant' ELSE 'product' END,
    COALESCE(p_variant_id, p_product_id)::text,
    jsonb_build_object('stock_quantity', v_before),
    jsonb_build_object('stock_quantity', v_after, 'delta', p_quantity_delta, 'movement_type', p_movement_type, 'reason', trim(p_reason))
  );

  RETURN v_movement;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id UUID,
  p_to_status public.order_status_type,
  p_reason TEXT,
  p_manual_tracking_ref TEXT DEFAULT NULL,
  p_courier_name TEXT DEFAULT NULL,
  p_override BOOLEAN DEFAULT FALSE
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_prev_status public.order_status_type;
  v_allowed BOOLEAN := FALSE;
BEGIN
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A reason of at least 3 characters is required when updating order status.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  v_prev_status := v_order.order_status;

  IF NOT public.has_admin_permission('orders.update') THEN
    IF NOT (
      (public.has_admin_permission('shipping.update') OR public.has_admin_permission('delivery.dispatch') OR public.has_admin_permission('delivery.update'))
      AND v_prev_status IN ('packed', 'shipped')
      AND p_to_status IN ('shipped', 'delivered')
    ) THEN
      RAISE EXCEPTION 'Forbidden: insufficient permissions for this order status transition.';
    END IF;
  END IF;

  IF v_prev_status = p_to_status THEN
    RAISE EXCEPTION 'Order is already in status %.', p_to_status;
  END IF;

  v_allowed := (
    (v_prev_status = 'pending'          AND p_to_status IN ('confirmed', 'cancelled')) OR
    (v_prev_status = 'confirmed'        AND p_to_status IN ('processing', 'cancelled')) OR
    (v_prev_status = 'processing'       AND p_to_status IN ('packed', 'cancelled')) OR
    (v_prev_status = 'packed'           AND p_to_status IN ('shipped')) OR
    (v_prev_status = 'shipped'          AND p_to_status IN ('delivered')) OR
    (v_prev_status = 'delivered'        AND p_to_status IN ('return_requested')) OR
    (v_prev_status = 'return_requested' AND p_to_status IN ('returned')) OR
    (v_prev_status = 'returned'         AND p_to_status IN ('refund_pending')) OR
    (v_prev_status = 'refund_pending'   AND p_to_status IN ('refunded'))
  );

  IF NOT v_allowed THEN
    IF NOT (p_override AND public.is_super_admin()) THEN
      RAISE EXCEPTION 'Invalid status transition from % to %. Super Admin override required.', v_prev_status, p_to_status;
    END IF;
  END IF;

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

  UPDATE public.orders
     SET order_status = p_to_status,
         manual_tracking_ref = COALESCE(NULLIF(trim(COALESCE(p_manual_tracking_ref, '')), ''), manual_tracking_ref),
         courier_name = COALESCE(NULLIF(trim(COALESCE(p_courier_name, '')), ''), courier_name),
         updated_at = NOW()
   WHERE id = p_order_id
   RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
  VALUES (
    p_order_id, v_prev_status, p_to_status,
    CASE WHEN p_override THEN '[SUPER ADMIN OVERRIDE] ' || trim(p_reason) ELSE trim(p_reason) END,
    auth.uid()
  );

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'order_status', 'info',
    'Order ' || v_order.order_number || ' updated to ' || p_to_status::text,
    'Changed from ' || v_prev_status::text || ' to ' || p_to_status::text || '. Reason: ' || trim(p_reason),
    'order', p_order_id::text
  );

  PERFORM public.admin_log_activity(
    'order.status_updated', 'order', p_order_id::text,
    jsonb_build_object('order_status', v_prev_status),
    jsonb_build_object('order_status', p_to_status, 'reason', trim(p_reason), 'override', p_override)
  );

  RETURN v_order;
END;
$$;


-- ============================================================================
-- PART 5: ENABLE RLS & LEAST-PRIVILEGE POLICIES FOR PHASE 3 TABLES + STORAGE
-- ============================================================================
ALTER TABLE public.staff_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_task_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_change_requests ENABLE ROW LEVEL SECURITY;

-- staff_permission_overrides: staff read own; Super Admin manage all
DROP POLICY IF EXISTS "overrides_self_or_admin_read" ON public.staff_permission_overrides;
CREATE POLICY "overrides_self_or_admin_read" ON public.staff_permission_overrides
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "overrides_super_admin_write" ON public.staff_permission_overrides;
CREATE POLICY "overrides_super_admin_write" ON public.staff_permission_overrides
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- staff_tasks & staff_task_history: staff see own assigned tasks; Admin sees & manages all
DROP POLICY IF EXISTS "staff_tasks_scoped_read" ON public.staff_tasks;
CREATE POLICY "staff_tasks_scoped_read" ON public.staff_tasks
  FOR SELECT TO authenticated
  USING (
    (assigned_to = auth.uid() AND public.is_active_staff())
    OR public.has_admin_permission('tasks.manage')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "staff_tasks_admin_write" ON public.staff_tasks;
CREATE POLICY "staff_tasks_admin_write" ON public.staff_tasks
  FOR ALL TO authenticated
  USING (public.has_admin_permission('tasks.manage') OR public.is_super_admin())
  WITH CHECK (public.has_admin_permission('tasks.manage') OR public.is_super_admin());

DROP POLICY IF EXISTS "staff_task_history_scoped_read" ON public.staff_task_history;
CREATE POLICY "staff_task_history_scoped_read" ON public.staff_task_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.staff_tasks t
      WHERE t.id = task_id
        AND ((t.assigned_to = auth.uid() AND public.is_active_staff()) OR public.is_super_admin())
    )
  );

-- support_tickets: customer sees/creates own; support staff sees & manages
DROP POLICY IF EXISTS "support_tickets_scoped_read" ON public.support_tickets;
CREATE POLICY "support_tickets_scoped_read" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.has_admin_permission('support.view')
    OR public.has_admin_permission('support.manage')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "support_tickets_staff_update" ON public.support_tickets;
CREATE POLICY "support_tickets_staff_update" ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('support.manage') OR public.is_super_admin())
  WITH CHECK (public.has_admin_permission('support.manage') OR public.is_super_admin());

-- support_ticket_notes: internal notes strictly hidden from customers
DROP POLICY IF EXISTS "support_notes_scoped_read" ON public.support_ticket_notes;
CREATE POLICY "support_notes_scoped_read" ON public.support_ticket_notes
  FOR SELECT TO authenticated
  USING (
    public.has_admin_permission('support.view')
    OR public.has_admin_permission('support.manage')
    OR public.is_super_admin()
    OR (
      is_internal = FALSE
      AND EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_id AND st.customer_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "support_notes_write" ON public.support_ticket_notes;
CREATE POLICY "support_notes_write" ON public.support_ticket_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND (
      public.has_admin_permission('support.manage')
      OR public.is_super_admin()
      OR (
        is_internal = FALSE
        AND EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_id AND st.customer_id = auth.uid())
      )
    )
  );

-- shipment_records: delivery/order staff read; delivery/shipping staff write via RPC or scoped policy
DROP POLICY IF EXISTS "shipment_records_staff_read" ON public.shipment_records;
CREATE POLICY "shipment_records_staff_read" ON public.shipment_records
  FOR SELECT TO authenticated
  USING (
    public.has_admin_permission('delivery.view')
    OR public.has_admin_permission('shipping.read')
    OR public.has_admin_permission('orders.read')
  );

-- staff_notifications: STRICTLY recipient-scoped (plus Super Admin read)
DROP POLICY IF EXISTS "staff_notifications_self_read" ON public.staff_notifications;
CREATE POLICY "staff_notifications_self_read" ON public.staff_notifications
  FOR SELECT TO authenticated
  USING ((recipient_id = auth.uid() AND public.is_active_staff()) OR public.is_super_admin());

DROP POLICY IF EXISTS "staff_notifications_self_update" ON public.staff_notifications;
CREATE POLICY "staff_notifications_self_update" ON public.staff_notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid() AND public.is_active_staff())
  WITH CHECK (recipient_id = auth.uid() AND public.is_active_staff());

-- product_change_requests: requester reads own; Super Admin reads & updates all
DROP POLICY IF EXISTS "product_change_req_scoped_read" ON public.product_change_requests;
CREATE POLICY "product_change_req_scoped_read" ON public.product_change_requests
  FOR SELECT TO authenticated
  USING ((requested_by = auth.uid() AND public.is_active_staff()) OR public.is_super_admin());

-- Tighten activity_logs SELECT: staff see ONLY their own logs unless staff.monitor / super_admin
DROP POLICY IF EXISTS "activity_logs_staff_read" ON public.activity_logs;
DROP POLICY IF EXISTS "activity_logs_scoped_read" ON public.activity_logs;
CREATE POLICY "activity_logs_scoped_read" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    (actor_id = auth.uid() AND public.is_active_staff())
    OR public.has_admin_permission('staff.monitor')
    OR public.is_super_admin()
  );

-- Staff Avatars Storage Bucket (self-folder upload + public read)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('staff-avatars', 'staff-avatars', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "buyzen_staff_avatars_public_read" ON storage.objects;
CREATE POLICY "buyzen_staff_avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'staff-avatars');

DROP POLICY IF EXISTS "buyzen_staff_avatars_self_insert" ON storage.objects;
CREATE POLICY "buyzen_staff_avatars_self_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'staff-avatars'
    AND public.is_active_staff()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "buyzen_staff_avatars_self_update" ON storage.objects;
CREATE POLICY "buyzen_staff_avatars_self_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'staff-avatars'
    AND public.is_active_staff()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );


-- ============================================================================
-- PART 6: TRUSTED STAFF & ADMIN MONITORING RPCs (SECURITY DEFINER)
-- ============================================================================

-- 6.1 Effective Permissions & Staff Context RPC
CREATE OR REPLACE FUNCTION public.staff_get_effective_permissions()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_staff RECORD;
  v_perms TEXT[];
  v_overrides JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('is_active_staff', FALSE, 'permissions', '[]'::jsonb);
  END IF;

  SELECT sm.user_id, sm.role_code, sm.is_active, sm.department, sm.staff_code, sm.hired_at,
         sr.display_name AS role_display_name, up.account_status
    INTO v_staff
  FROM public.staff_members sm
  JOIN public.staff_roles sr ON sr.code = sm.role_code
  JOIN public.user_profiles up ON up.id = sm.user_id
  WHERE sm.user_id = v_uid;

  IF NOT FOUND OR v_staff.is_active = FALSE OR v_staff.account_status <> 'active' THEN
    RETURN jsonb_build_object('is_active_staff', FALSE, 'permissions', '[]'::jsonb);
  END IF;

  IF v_staff.role_code = 'super_admin' THEN
    SELECT array_agg(code ORDER BY code) INTO v_perms FROM public.staff_permissions;
  ELSE
    SELECT array_agg(sp.code ORDER BY sp.code)
      INTO v_perms
    FROM public.staff_permissions sp
    WHERE public.has_admin_permission(sp.code) = TRUE;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'permission_code', spo.permission_code,
    'effect', spo.effect,
    'reason', spo.reason
  )), '[]'::jsonb)
  INTO v_overrides
  FROM public.staff_permission_overrides spo
  WHERE spo.user_id = v_uid;

  RETURN jsonb_build_object(
    'is_active_staff', TRUE,
    'user_id', v_staff.user_id,
    'role_code', v_staff.role_code,
    'role_display_name', v_staff.role_display_name,
    'department', v_staff.department,
    'staff_code', v_staff.staff_code,
    'hired_at', v_staff.hired_at,
    'overrides', v_overrides,
    'permissions', to_jsonb(COALESCE(v_perms, ARRAY[]::TEXT[]))
  );
END;
$$;

-- 6.2 Staff Self Profile Update RPC (Restricted strictly to safe personal fields)
CREATE OR REPLACE FUNCTION public.staff_update_own_profile(
  p_full_name TEXT,
  p_phone TEXT DEFAULT NULL,
  p_preferred_language TEXT DEFAULT 'en',
  p_avatar_url TEXT DEFAULT NULL,
  p_avatar_storage_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lang TEXT := CASE WHEN p_preferred_language = 'hi' THEN 'hi' ELSE 'en' END;
  v_old_name TEXT;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Forbidden: active staff account required.';
  END IF;
  IF p_full_name IS NULL OR char_length(trim(p_full_name)) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters.';
  END IF;

  SELECT full_name INTO v_old_name FROM public.user_profiles WHERE id = v_uid;

  UPDATE public.user_profiles
     SET full_name = trim(p_full_name),
         phone = NULLIF(trim(COALESCE(p_phone, '')), ''),
         preferred_language = v_lang,
         avatar_url = COALESCE(NULLIF(trim(COALESCE(p_avatar_url, '')), ''), avatar_url),
         avatar_storage_path = COALESCE(NULLIF(trim(COALESCE(p_avatar_storage_path, '')), ''), avatar_storage_path),
         updated_at = NOW()
   WHERE id = v_uid;

  PERFORM public.admin_log_activity(
    'staff.profile_updated', 'user_profile', v_uid::text,
    jsonb_build_object('full_name', v_old_name),
    jsonb_build_object('full_name', trim(p_full_name), 'preferred_language', v_lang)
  );

  RETURN jsonb_build_object('success', TRUE, 'full_name', trim(p_full_name), 'preferred_language', v_lang);
END;
$$;

-- 6.3 Staff Update Assigned Task Progress RPC
CREATE OR REPLACE FUNCTION public.staff_update_task_status(
  p_task_id UUID,
  p_status TEXT,
  p_work_notes TEXT DEFAULT NULL
)
RETURNS public.staff_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_task public.staff_tasks;
  v_prev TEXT;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Forbidden: active staff account required.';
  END IF;
  IF p_status NOT IN ('pending', 'in_progress', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid task status.';
  END IF;

  SELECT * INTO v_task FROM public.staff_tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found.'; END IF;

  IF v_task.assigned_to <> v_uid AND NOT public.has_admin_permission('tasks.manage') THEN
    RAISE EXCEPTION 'Forbidden: you can only update tasks assigned to you.';
  END IF;
  IF v_task.assigned_to = v_uid AND NOT public.has_admin_permission('tasks.update_assigned') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: missing tasks.update_assigned permission.';
  END IF;

  v_prev := v_task.status;
  UPDATE public.staff_tasks
     SET status = p_status,
         work_notes = COALESCE(NULLIF(trim(COALESCE(p_work_notes, '')), ''), work_notes),
         completed_at = CASE WHEN p_status = 'completed' THEN COALESCE(completed_at, NOW()) ELSE NULL END,
         updated_at = NOW()
   WHERE id = p_task_id
   RETURNING * INTO v_task;

  INSERT INTO public.staff_task_history (task_id, from_status, to_status, note, actor_id)
  VALUES (p_task_id, v_prev, p_status, NULLIF(trim(COALESCE(p_work_notes, '')), ''), v_uid);

  IF v_task.assigned_by IS NOT NULL AND v_task.assigned_by <> v_uid AND p_status IN ('completed', 'cancelled') THEN
    INSERT INTO public.staff_notifications (recipient_id, category, severity, title, message, entity_type, entity_id)
    VALUES (
      v_task.assigned_by, 'task_assigned', 'info',
      'Task ' || p_status || ': ' || v_task.title,
      COALESCE(NULLIF(trim(COALESCE(p_work_notes, '')), ''), 'Updated by staff member.'),
      'staff_task', p_task_id::text
    );
  END IF;

  PERFORM public.admin_log_activity(
    'task.status_updated', 'staff_task', p_task_id::text,
    jsonb_build_object('status', v_prev),
    jsonb_build_object('status', p_status)
  );

  RETURN v_task;
END;
$$;

-- 6.4 Staff Delivery & Shipment Record Update RPC
CREATE OR REPLACE FUNCTION public.staff_update_delivery_record(
  p_order_id UUID,
  p_dispatch_status TEXT,
  p_courier_name TEXT DEFAULT NULL,
  p_tracking_ref TEXT DEFAULT NULL,
  p_delivery_notes TEXT DEFAULT NULL,
  p_exception_reason TEXT DEFAULT NULL
)
RETURNS public.shipment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_ship public.shipment_records;
  v_prev_ship TEXT;
BEGIN
  IF NOT (
    public.has_admin_permission('delivery.update')
    OR public.has_admin_permission('delivery.dispatch')
    OR public.has_admin_permission('shipments.manage')
    OR public.has_admin_permission('shipping.update')
  ) THEN
    RAISE EXCEPTION 'Forbidden: delivery permissions required.';
  END IF;

  IF p_dispatch_status NOT IN ('ready_to_pack', 'packed', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'delivery_exception') THEN
    RAISE EXCEPTION 'Invalid dispatch status.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  SELECT dispatch_status INTO v_prev_ship FROM public.shipment_records WHERE order_id = p_order_id;

  INSERT INTO public.shipment_records (
    order_id, assigned_to, courier_name, tracking_ref, dispatch_status,
    exception_reason, delivery_notes,
    dispatched_at, delivered_at, updated_by
  )
  VALUES (
    p_order_id, v_uid,
    NULLIF(trim(COALESCE(p_courier_name, '')), ''),
    NULLIF(trim(COALESCE(p_tracking_ref, '')), ''),
    p_dispatch_status,
    NULLIF(trim(COALESCE(p_exception_reason, '')), ''),
    NULLIF(trim(COALESCE(p_delivery_notes, '')), ''),
    CASE WHEN p_dispatch_status IN ('dispatched', 'in_transit', 'out_for_delivery') THEN NOW() ELSE NULL END,
    CASE WHEN p_dispatch_status = 'delivered' THEN NOW() ELSE NULL END,
    v_uid
  )
  ON CONFLICT (order_id) DO UPDATE
  SET courier_name = COALESCE(NULLIF(trim(COALESCE(p_courier_name, '')), ''), public.shipment_records.courier_name),
      tracking_ref = COALESCE(NULLIF(trim(COALESCE(p_tracking_ref, '')), ''), public.shipment_records.tracking_ref),
      dispatch_status = p_dispatch_status,
      exception_reason = CASE WHEN p_dispatch_status = 'delivery_exception' THEN NULLIF(trim(COALESCE(p_exception_reason, '')), '') ELSE NULL END,
      delivery_notes = COALESCE(NULLIF(trim(COALESCE(p_delivery_notes, '')), ''), public.shipment_records.delivery_notes),
      dispatched_at = CASE WHEN p_dispatch_status IN ('dispatched', 'in_transit', 'out_for_delivery') THEN COALESCE(public.shipment_records.dispatched_at, NOW()) ELSE public.shipment_records.dispatched_at END,
      delivered_at = CASE WHEN p_dispatch_status = 'delivered' THEN COALESCE(public.shipment_records.delivered_at, NOW()) ELSE public.shipment_records.delivered_at END,
      updated_by = v_uid
  RETURNING * INTO v_ship;

  -- Keep orders.manual_tracking_ref / courier_name / permitted stage synced safely
  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);
  UPDATE public.orders
     SET manual_tracking_ref = COALESCE(v_ship.tracking_ref, manual_tracking_ref),
         courier_name = COALESCE(v_ship.courier_name, courier_name),
         delivery_notes = COALESCE(v_ship.delivery_notes, delivery_notes),
         updated_at = NOW()
   WHERE id = p_order_id;

  IF p_dispatch_status = 'dispatched' AND v_order.order_status = 'packed' THEN
    PERFORM public.admin_update_order_status(
      p_order_id, 'shipped',
      COALESCE(NULLIF(trim(COALESCE(p_delivery_notes, '')), ''), 'Dispatched via Delivery workspace'),
      v_ship.tracking_ref, v_ship.courier_name, FALSE
    );
  ELSIF p_dispatch_status = 'delivered' AND v_order.order_status = 'shipped' THEN
    PERFORM public.admin_update_order_status(
      p_order_id, 'delivered',
      COALESCE(NULLIF(trim(COALESCE(p_delivery_notes, '')), ''), 'Delivered to customer'),
      v_ship.tracking_ref, v_ship.courier_name, FALSE
    );
  END IF;

  PERFORM public.admin_log_activity(
    'shipment.updated', 'shipment_record', v_ship.id::text,
    jsonb_build_object('dispatch_status', v_prev_ship),
    jsonb_build_object('dispatch_status', p_dispatch_status, 'tracking_ref', v_ship.tracking_ref)
  );

  RETURN v_ship;
END;
$$;

-- 6.5 Staff Submit Product Pricing / Archive Change Request RPC
CREATE OR REPLACE FUNCTION public.staff_submit_product_change(
  p_product_id UUID,
  p_proposed_changes JSONB,
  p_reason TEXT
)
RETURNS public.product_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.product_change_requests;
  v_prod_name TEXT;
BEGIN
  IF NOT (public.has_admin_permission('products.submit_review') OR public.has_admin_permission('products.write')) THEN
    RAISE EXCEPTION 'Forbidden: product review submission permission required.';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Reason of at least 3 characters is required.';
  END IF;

  SELECT name INTO v_prod_name FROM public.products WHERE id = p_product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product not found.'; END IF;

  INSERT INTO public.product_change_requests (product_id, requested_by, proposed_changes, reason)
  VALUES (p_product_id, v_uid, p_proposed_changes, trim(p_reason))
  RETURNING * INTO v_req;

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  VALUES (
    'system', 'info',
    'Product change request: ' || v_prod_name,
    'Staff requested update for review. Reason: ' || trim(p_reason),
    'product_change_request', v_req.id::text
  );

  PERFORM public.admin_log_activity(
    'product.change_requested', 'product', p_product_id::text, NULL,
    jsonb_build_object('request_id', v_req.id, 'changes', p_proposed_changes)
  );

  RETURN v_req;
END;
$$;

-- 6.6 Staff Dashboard & Own Work Summary RPC (100% Real DB Records)
CREATE OR REPLACE FUNCTION public.staff_get_dashboard_and_report(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_since TIMESTAMPTZ := NOW() - make_interval(days => GREATEST(1, LEAST(365, COALESCE(p_days, 30))));
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Forbidden: active staff account required.';
  END IF;

  RETURN jsonb_build_object(
    'period_days', GREATEST(1, LEAST(365, COALESCE(p_days, 30))),
    'period_start', v_since,
    'tasks_total', (SELECT COUNT(*) FROM public.staff_tasks WHERE assigned_to = v_uid),
    'tasks_pending', (SELECT COUNT(*) FROM public.staff_tasks WHERE assigned_to = v_uid AND status = 'pending'),
    'tasks_in_progress', (SELECT COUNT(*) FROM public.staff_tasks WHERE assigned_to = v_uid AND status = 'in_progress'),
    'tasks_completed', (SELECT COUNT(*) FROM public.staff_tasks WHERE assigned_to = v_uid AND status = 'completed' AND completed_at >= v_since),
    'tasks_overdue', (SELECT COUNT(*) FROM public.staff_tasks WHERE assigned_to = v_uid AND status IN ('pending', 'in_progress') AND due_at IS NOT NULL AND due_at < NOW()),
    'unread_notifications', (SELECT COUNT(*) FROM public.staff_notifications WHERE recipient_id = v_uid AND is_read = FALSE),
    'orders_updated_by_me', (SELECT COUNT(*) FROM public.order_status_history WHERE actor_id = v_uid AND created_at >= v_since),
    'inventory_adjustments_by_me', (SELECT COUNT(*) FROM public.stock_movements WHERE actor_id = v_uid AND created_at >= v_since),
    'deliveries_handled_by_me', (SELECT COUNT(*) FROM public.shipment_records WHERE (assigned_to = v_uid OR updated_by = v_uid) AND updated_at >= v_since),
    'support_tickets_assigned', (SELECT COUNT(*) FROM public.support_tickets WHERE assigned_to = v_uid AND status IN ('open', 'in_progress', 'waiting_customer')),
    'support_tickets_resolved_by_me', (SELECT COUNT(*) FROM public.support_tickets WHERE assigned_to = v_uid AND status IN ('resolved', 'closed') AND resolved_at >= v_since),
    'my_activity_count', (SELECT COUNT(*) FROM public.activity_logs WHERE actor_id = v_uid AND created_at >= v_since)
  );
END;
$$;

-- 6.7 Customer Create Support Ticket RPC (Powers real support cases from storefront /support)
CREATE OR REPLACE FUNCTION public.customer_create_support_ticket(
  p_subject TEXT,
  p_description TEXT,
  p_category TEXT DEFAULT 'order_issue',
  p_order_id UUID DEFAULT NULL
)
RETURNS public.support_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_ticket public.support_tickets;
  v_num TEXT;
  v_sup RECORD;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_subject IS NULL OR char_length(trim(p_subject)) < 3 THEN RAISE EXCEPTION 'Subject must be at least 3 characters.'; END IF;
  IF p_description IS NULL OR char_length(trim(p_description)) < 5 THEN RAISE EXCEPTION 'Description must be at least 5 characters.'; END IF;

  IF p_order_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id = p_order_id AND customer_id = v_uid) THEN
      RAISE EXCEPTION 'Selected order does not belong to your account.';
    END IF;
  END IF;

  v_num := 'TKT-' || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  INSERT INTO public.support_tickets (ticket_number, customer_id, order_id, subject, description, category)
  VALUES (v_num, v_uid, p_order_id, trim(p_subject), trim(p_description), p_category)
  RETURNING * INTO v_ticket;

  -- Notify active customer_support staff
  FOR v_sup IN
    SELECT user_id FROM public.staff_members WHERE role_code = 'customer_support' AND is_active = TRUE
  LOOP
    INSERT INTO public.staff_notifications (recipient_id, category, severity, title, message, entity_type, entity_id)
    VALUES (v_sup.user_id, 'support_assigned', 'info', 'New Support Ticket ' || v_num, trim(p_subject), 'support_ticket', v_ticket.id::text);
  END LOOP;

  RETURN v_ticket;
END;
$$;

-- 6.8 Admin Manage Individual Permission Overrides RPC
CREATE OR REPLACE FUNCTION public.admin_manage_staff_override(
  p_user_id UUID,
  p_permission_code TEXT,
  p_effect TEXT, -- 'grant' | 'deny' | 'clear'
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.';
  END IF;

  IF p_effect = 'clear' THEN
    DELETE FROM public.staff_permission_overrides
     WHERE user_id = p_user_id AND permission_code = p_permission_code;
  ELSE
    INSERT INTO public.staff_permission_overrides (user_id, permission_code, effect, reason, updated_by)
    VALUES (p_user_id, p_permission_code, p_effect, NULLIF(trim(COALESCE(p_reason, '')), ''), auth.uid())
    ON CONFLICT (user_id, permission_code) DO UPDATE
    SET effect = EXCLUDED.effect, reason = EXCLUDED.reason, updated_by = auth.uid(), updated_at = NOW();
  END IF;

  INSERT INTO public.staff_notifications (recipient_id, category, severity, title, message, entity_type, entity_id)
  VALUES (
    p_user_id, 'permission_change', 'info',
    'Permissions updated (' || p_permission_code || ')',
    'Super Admin set override "' || p_effect || '" on ' || p_permission_code || '.',
    'staff_member', p_user_id::text
  );

  PERFORM public.admin_log_activity(
    'staff.permission_override', 'staff_member', p_user_id::text, NULL,
    jsonb_build_object('permission_code', p_permission_code, 'effect', p_effect, 'reason', p_reason)
  );

  RETURN jsonb_build_object('success', TRUE, 'permission_code', p_permission_code, 'effect', p_effect);
END;
$$;

-- 6.9 Admin Assign Staff Task RPC
CREATE OR REPLACE FUNCTION public.admin_assign_staff_task(
  p_title TEXT,
  p_description TEXT,
  p_priority TEXT,
  p_module TEXT,
  p_related_entity_id TEXT,
  p_assigned_to UUID,
  p_due_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS public.staff_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task public.staff_tasks;
BEGIN
  IF NOT (public.has_admin_permission('tasks.manage') OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Forbidden: task management permission required.';
  END IF;

  INSERT INTO public.staff_tasks (
    title, description, priority, module, related_entity_id, assigned_to, assigned_by, due_at
  )
  VALUES (
    trim(p_title), NULLIF(trim(COALESCE(p_description, '')), ''),
    COALESCE(p_priority, 'medium'), COALESCE(p_module, 'general'),
    NULLIF(trim(COALESCE(p_related_entity_id, '')), ''),
    p_assigned_to, auth.uid(), p_due_at
  )
  RETURNING * INTO v_task;

  INSERT INTO public.staff_task_history (task_id, from_status, to_status, assigned_to_after, note, actor_id)
  VALUES (v_task.id, NULL, 'pending', p_assigned_to, 'Task assigned by Admin', auth.uid());

  INSERT INTO public.staff_notifications (recipient_id, category, severity, title, message, entity_type, entity_id)
  VALUES (
    p_assigned_to, 'task_assigned',
    CASE WHEN p_priority IN ('high', 'urgent') THEN 'warning' ELSE 'info' END,
    'New Task: ' || trim(p_title),
    COALESCE(NULLIF(trim(COALESCE(p_description, '')), ''), 'Assigned by Admin.'),
    'staff_task', v_task.id::text
  );

  PERFORM public.admin_log_activity(
    'task.assigned', 'staff_task', v_task.id::text, NULL,
    jsonb_build_object('title', v_task.title, 'assigned_to', p_assigned_to, 'priority', v_task.priority)
  );

  RETURN v_task;
END;
$$;

-- 6.10 Admin Review Product Pricing/Status Change Request RPC
CREATE OR REPLACE FUNCTION public.admin_review_product_change(
  p_request_id UUID,
  p_decision TEXT, -- 'approved' | 'rejected'
  p_review_notes TEXT DEFAULT NULL
)
RETURNS public.product_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.product_change_requests;
  v_changes JSONB;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: only Super Admin can approve or reject product change requests.';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.';
  END IF;

  SELECT * INTO v_req FROM public.product_change_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change request not found.'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'This request was already reviewed.'; END IF;

  v_changes := v_req.proposed_changes;

  IF p_decision = 'approved' THEN
    PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);
    UPDATE public.products
       SET mrp = COALESCE((v_changes ->> 'mrp')::NUMERIC, mrp),
           selling_price = COALESCE((v_changes ->> 'selling_price')::NUMERIC, selling_price),
           status = COALESCE((v_changes ->> 'status')::public.product_status_type, status),
           updated_by = auth.uid(),
           updated_at = NOW()
     WHERE id = v_req.product_id;
  END IF;

  UPDATE public.product_change_requests
     SET status = p_decision,
         reviewed_by = auth.uid(),
         review_notes = NULLIF(trim(COALESCE(p_review_notes, '')), ''),
         reviewed_at = NOW()
   WHERE id = p_request_id
   RETURNING * INTO v_req;

  INSERT INTO public.staff_notifications (recipient_id, category, severity, title, message, entity_type, entity_id)
  VALUES (
    v_req.requested_by, 'product_review', 'info',
    'Product change request ' || p_decision,
    COALESCE(NULLIF(trim(COALESCE(p_review_notes, '')), ''), 'Reviewed by Super Admin.'),
    'product_change_request', v_req.id::text
  );

  PERFORM public.admin_log_activity(
    'product.change_' || p_decision, 'product', v_req.product_id::text, NULL,
    jsonb_build_object('request_id', v_req.id, 'changes', v_changes)
  );

  RETURN v_req;
END;
$$;

-- 6.11 Admin Per-Staff Work Performance Summary RPC (Real metrics only)
CREATE OR REPLACE FUNCTION public.admin_get_staff_performance(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days INTEGER := GREATEST(1, LEAST(365, COALESCE(p_days, 30)));
  v_since TIMESTAMPTZ := NOW() - make_interval(days => v_days);
BEGIN
  IF NOT (public.is_super_admin() OR public.has_admin_permission('staff.monitor')) THEN
    RAISE EXCEPTION 'Forbidden: Super Admin or staff.monitor permission required.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'user_id', sm.user_id,
      'staff_code', sm.staff_code,
      'full_name', up.full_name,
      'email', up.email,
      'role_code', sm.role_code,
      'role_name', sr.display_name,
      'is_active', sm.is_active,
      'tasks_assigned', (SELECT COUNT(*) FROM public.staff_tasks st WHERE st.assigned_to = sm.user_id),
      'tasks_completed', (SELECT COUNT(*) FROM public.staff_tasks st WHERE st.assigned_to = sm.user_id AND st.status = 'completed' AND st.completed_at >= v_since),
      'tasks_pending', (SELECT COUNT(*) FROM public.staff_tasks st WHERE st.assigned_to = sm.user_id AND st.status IN ('pending', 'in_progress')),
      'orders_updated', (SELECT COUNT(*) FROM public.order_status_history osh WHERE osh.actor_id = sm.user_id AND osh.created_at >= v_since),
      'stock_adjustments', (SELECT COUNT(*) FROM public.stock_movements mv WHERE mv.actor_id = sm.user_id AND mv.created_at >= v_since),
      'deliveries_handled', (SELECT COUNT(*) FROM public.shipment_records sh WHERE (sh.assigned_to = sm.user_id OR sh.updated_by = sm.user_id) AND sh.updated_at >= v_since),
      'tickets_resolved', (SELECT COUNT(*) FROM public.support_tickets tk WHERE tk.assigned_to = sm.user_id AND tk.status IN ('resolved', 'closed') AND tk.resolved_at >= v_since),
      'activity_events', (SELECT COUNT(*) FROM public.activity_logs al WHERE al.actor_id = sm.user_id AND al.created_at >= v_since)
    ) ORDER BY sr.code, up.full_name)
    FROM public.staff_members sm
    JOIN public.staff_roles sr ON sr.code = sm.role_code
    JOIN public.user_profiles up ON up.id = sm.user_id
  ), '[]'::jsonb);
END;
$$;

-- Restrict RPC execute permissions explicitly
REVOKE ALL ON FUNCTION public.staff_get_effective_permissions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_update_own_profile(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_update_task_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_update_delivery_record(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_submit_product_change(UUID, JSONB, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_get_dashboard_and_report(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_create_support_ticket(TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_manage_staff_override(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_assign_staff_task(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_review_product_change(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_get_staff_performance(INTEGER) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.staff_get_effective_permissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_update_own_profile(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_update_task_status(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_update_delivery_record(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_submit_product_change(UUID, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_get_dashboard_and_report(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_create_support_ticket(TEXT, TEXT, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_manage_staff_override(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_staff_task(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_product_change(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_staff_performance(INTEGER) TO authenticated;


-- ============================================================================
-- PART 6B: AUTOMATIC LOW-STOCK / OUT-OF-STOCK PRODUCT ALERT TRIGGER & BACKFILL
-- ============================================================================
CREATE OR REPLACE FUNCTION public.notify_product_stock_threshold()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_category TEXT;
  v_severity public.notification_severity_type;
  v_title TEXT;
  v_message TEXT;
BEGIN
  IF NEW.archived_at IS NOT NULL OR NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.stock_quantity IS NOT DISTINCT FROM NEW.stock_quantity
     AND OLD.low_stock_threshold IS NOT DISTINCT FROM NEW.low_stock_threshold
     AND OLD.status IS NOT DISTINCT FROM NEW.status
     AND OLD.archived_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.stock_quantity = 0 THEN
    v_category := 'out_of_stock';
    v_severity := 'critical';
    v_title := 'Out of Stock: ' || NEW.name;
    v_message := NEW.name || ' (' || NEW.sku || ') is currently at 0 units.';
  ELSIF NEW.stock_quantity <= NEW.low_stock_threshold THEN
    v_category := 'low_stock';
    v_severity := 'warning';
    v_title := 'Low Stock: ' || NEW.name;
    v_message := NEW.name || ' (' || NEW.sku || ') has only ' || NEW.stock_quantity || ' units left (threshold: ' || NEW.low_stock_threshold || ').';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
  SELECT v_category, v_severity, v_title, v_message, 'product', NEW.id::text
  WHERE NOT EXISTS (
    SELECT 1
      FROM public.admin_notifications n
     WHERE n.entity_type = 'product'
       AND n.entity_id = NEW.id::text
       AND n.category = v_category
       AND n.is_read = FALSE
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_stock_alert ON public.products;
CREATE TRIGGER trg_products_stock_alert
  AFTER INSERT OR UPDATE OF stock_quantity, low_stock_threshold, status, archived_at
  ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_product_stock_threshold();

INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
SELECT
  CASE WHEN p.stock_quantity = 0 THEN 'out_of_stock' ELSE 'low_stock' END,
  CASE WHEN p.stock_quantity = 0 THEN 'critical'::public.notification_severity_type ELSE 'warning'::public.notification_severity_type END,
  CASE WHEN p.stock_quantity = 0 THEN 'Out of Stock: ' || p.name ELSE 'Low Stock: ' || p.name END,
  CASE WHEN p.stock_quantity = 0
       THEN p.name || ' (' || p.sku || ') is currently at 0 units.'
       ELSE p.name || ' (' || p.sku || ') has only ' || p.stock_quantity || ' units left (threshold: ' || p.low_stock_threshold || ').'
  END,
  'product',
  p.id::text
FROM public.products p
WHERE p.archived_at IS NULL
  AND p.status = 'active'
  AND p.stock_quantity <= p.low_stock_threshold
  AND NOT EXISTS (
    SELECT 1
      FROM public.admin_notifications n
     WHERE n.entity_type = 'product'
       AND n.entity_id = p.id::text
       AND n.category = CASE WHEN p.stock_quantity = 0 THEN 'out_of_stock' ELSE 'low_stock' END
       AND n.is_read = FALSE
  );


-- ============================================================================
-- PART 7: VERIFICATION SUMMARY QUERY
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND tablename IN (
    'staff_permission_overrides', 'staff_tasks', 'staff_task_history',
    'support_tickets', 'support_ticket_notes', 'shipment_records',
    'staff_notifications', 'product_change_requests'
  )) AS phase3_tables_ready,
  (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = TRUE) AS total_rls_tables,
  (SELECT COUNT(*) FROM public.staff_permissions) AS total_permissions_seeded,
  (SELECT COUNT(*) FROM storage.buckets WHERE id = 'staff-avatars') AS staff_avatar_bucket_ready;



-- ============================================================================
-- SECTION 28: RAZORPAY PAYMENTS INTEGRATION (ALL PAYMENT MODES)
-- ============================================================================
DROP POLICY IF EXISTS "payment_records_customer_own_read" ON public.payment_records;
CREATE POLICY "payment_records_customer_own_read" ON public.payment_records
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
        FROM public.orders o
       WHERE o.id = order_id
         AND o.customer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "payment_records_finance_read" ON public.payment_records;
CREATE POLICY "payment_records_finance_read" ON public.payment_records
  FOR SELECT TO authenticated
  USING (
    public.has_admin_permission('orders.read')
    OR public.has_admin_permission('reports.read')
  );

CREATE OR REPLACE FUNCTION public.customer_record_payment(
  p_order_id UUID,
  p_provider_payment_id TEXT DEFAULT NULL,
  p_provider_order_id TEXT DEFAULT NULL,
  p_payment_signature TEXT DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'razorpay',
  p_payment_status public.payment_status_type DEFAULT 'paid',
  p_safe_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_prev_order_status public.order_status_type;
  v_clean_method TEXT := lower(COALESCE(NULLIF(trim(p_payment_method), ''), 'razorpay'));
  v_clean_payment_id TEXT := NULLIF(trim(COALESCE(p_provider_payment_id, '')), '');
  v_clean_provider_order TEXT := NULLIF(trim(COALESCE(p_provider_order_id, '')), '');
  v_idempotency_key TEXT;
  v_meta JSONB;
  v_record public.payment_records;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to record payment.';
  END IF;
  IF p_payment_status NOT IN ('paid', 'failed', 'pending') THEN
    RAISE EXCEPTION 'Invalid customer payment status update.';
  END IF;
  IF p_payment_status = 'paid' AND v_clean_payment_id IS NULL THEN
    RAISE EXCEPTION 'A valid Razorpay payment ID is required to confirm payment.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND customer_id = v_uid
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for your account.';
  END IF;
  IF v_order.order_status IN ('cancelled', 'returned', 'refunded') THEN
    RAISE EXCEPTION 'Cannot record payment for a cancelled or refunded order.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    SELECT * INTO v_record
    FROM public.payment_records
    WHERE order_id = p_order_id
    ORDER BY created_at DESC
    LIMIT 1;
    RETURN jsonb_build_object(
      'id', v_order.id,
      'order_number', v_order.order_number,
      'order_status', v_order.order_status,
      'payment_status', v_order.payment_status,
      'payment_method', COALESCE(v_record.payment_method, v_clean_method),
      'provider_payment_id', COALESCE(v_record.provider_payment_id, v_clean_payment_id)
    );
  END IF;

  IF length(v_clean_method) > 40 THEN
    v_clean_method := substr(v_clean_method, 1, 40);
  END IF;

  v_meta := COALESCE(p_safe_metadata, '{}'::jsonb) || jsonb_build_object(
    'has_signature', (p_payment_signature IS NOT NULL AND trim(p_payment_signature) <> ''),
    'recorded_at', NOW()
  );
  v_idempotency_key := CASE
    WHEN v_clean_payment_id IS NOT NULL THEN 'rzp:' || v_clean_payment_id
    ELSE 'rzp-attempt:' || v_order.id::text || ':' || extract(epoch FROM clock_timestamp())::text
  END;

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

  INSERT INTO public.payment_records (
    order_id, provider, provider_order_id, provider_payment_id,
    payment_method, amount, currency_code, status, idempotency_key, safe_metadata
  )
  VALUES (
    v_order.id, 'razorpay', v_clean_provider_order, v_clean_payment_id,
    v_clean_method, v_order.grand_total, v_order.currency_code, p_payment_status, v_idempotency_key, v_meta
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET status = EXCLUDED.status,
        payment_method = EXCLUDED.payment_method,
        safe_metadata = EXCLUDED.safe_metadata,
        updated_at = NOW()
  RETURNING * INTO v_record;

  IF p_payment_status = 'paid' THEN
    v_prev_order_status := v_order.order_status;
    UPDATE public.orders
       SET payment_status = 'paid',
           order_status = CASE WHEN order_status = 'pending' THEN 'confirmed'::public.order_status_type ELSE order_status END,
           updated_at = NOW()
     WHERE id = v_order.id
     RETURNING * INTO v_order;

    IF v_prev_order_status = 'pending' AND v_order.order_status = 'confirmed' THEN
      INSERT INTO public.order_status_history (order_id, from_status, to_status, reason, actor_id)
      VALUES (v_order.id, 'pending', 'confirmed', 'Razorpay payment captured (' || upper(v_clean_method) || ' · ' || v_clean_payment_id || ')', v_uid);
    END IF;

    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    VALUES ('order_status', 'info', 'Payment Received: ' || v_order.order_number, 'Razorpay payment ' || v_clean_payment_id || ' (' || upper(v_clean_method) || ') captured for ₹' || v_order.grand_total::text || '.', 'order', v_order.id::text);
  ELSE
    UPDATE public.orders SET payment_status = p_payment_status, updated_at = NOW() WHERE id = v_order.id RETURNING * INTO v_order;
    IF p_payment_status = 'failed' THEN
      INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
      VALUES ('order_status', 'warning', 'Payment Failed: ' || v_order.order_number, 'Customer Razorpay payment attempt (' || upper(v_clean_method) || ') failed for ₹' || v_order.grand_total::text || '.', 'order', v_order.id::text);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'payment_method', v_record.payment_method,
    'provider_payment_id', v_record.provider_payment_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.customer_record_payment(UUID, TEXT, TEXT, TEXT, TEXT, public.payment_status_type, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_record_payment(UUID, TEXT, TEXT, TEXT, TEXT, public.payment_status_type, JSONB) TO authenticated;
