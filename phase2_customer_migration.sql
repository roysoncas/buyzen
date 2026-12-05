-- ============================================================================
-- BUYZEN — Phase 2 Additive Customer Storefront Migration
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
      v_coupon_msg := format('Minimum cart value of ₹%s required for %s.', v_coupon.min_cart_amount, v_coupon.code);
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
      v_coupon_msg := format('Coupon %s applied (-₹%s).', v_coupon.code, v_discount);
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
    'Customer placed order ' || v_order_num || ' totaling ₹' || v_grand::text || ' (unpaid).',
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
