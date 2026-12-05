-- ============================================================================
-- BUYZEN E-Commerce Platform — Phase 4: Razorpay Payments (All Modes) Migration
-- ============================================================================
-- 100% additive & idempotent PostgreSQL migration for existing BUYZEN databases.
-- Run this in Supabase Dashboard -> SQL Editor on a fresh query tab.
-- ============================================================================

-- ============================================================================
-- PART 1: RLS POLICIES ON public.payment_records
-- ============================================================================
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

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


-- ============================================================================
-- PART 2: CUSTOMER PAYMENT RECORDING RPC (RAZORPAY ALL MODES)
-- ============================================================================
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

  -- Idempotency check for repeated handler callbacks on an already-paid order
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
    v_order.id,
    'razorpay',
    v_clean_provider_order,
    v_clean_payment_id,
    v_clean_method,
    v_order.grand_total,
    v_order.currency_code,
    p_payment_status,
    v_idempotency_key,
    v_meta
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
      VALUES (
        v_order.id,
        'pending',
        'confirmed',
        'Razorpay payment captured (' || upper(v_clean_method) || ' · ' || v_clean_payment_id || ')',
        v_uid
      );
    END IF;

    INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
    VALUES (
      'order_status',
      'info',
      'Payment Received: ' || v_order.order_number,
      'Razorpay payment ' || v_clean_payment_id || ' (' || upper(v_clean_method) || ') captured for ₹' || v_order.grand_total::text || '.',
      'order',
      v_order.id::text
    );
  ELSE
    UPDATE public.orders
       SET payment_status = p_payment_status,
           updated_at = NOW()
     WHERE id = v_order.id
     RETURNING * INTO v_order;

    IF p_payment_status = 'failed' THEN
      INSERT INTO public.admin_notifications (category, severity, title, message, entity_type, entity_id)
      VALUES (
        'order_status',
        'warning',
        'Payment Failed: ' || v_order.order_number,
        'Customer Razorpay payment attempt (' || upper(v_clean_method) || ') failed for ₹' || v_order.grand_total::text || '.',
        'order',
        v_order.id::text
      );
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


-- ============================================================================
-- PART 3: UPGRADE SAFE CUSTOMER ORDER RPCs (INCLUDE PAYMENT DETAILS + TRUSTED CANCEL/RETURN)
-- ============================================================================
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
        'latest_payment', (
          SELECT jsonb_build_object(
            'provider', pr.provider,
            'provider_payment_id', pr.provider_payment_id,
            'payment_method', pr.payment_method,
            'status', pr.status,
            'created_at', pr.created_at
          )
          FROM public.payment_records pr
          WHERE pr.order_id = o.id
          ORDER BY pr.created_at DESC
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
    'latest_payment', (
      SELECT jsonb_build_object(
        'provider', pr.provider,
        'provider_order_id', pr.provider_order_id,
        'provider_payment_id', pr.provider_payment_id,
        'payment_method', pr.payment_method,
        'status', pr.status,
        'safe_metadata', pr.safe_metadata,
        'created_at', pr.created_at
      )
      FROM public.payment_records pr
      WHERE pr.order_id = o.id
      ORDER BY pr.created_at DESC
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

-- Ensure customer_cancel_order & customer_request_return work smoothly under trg_protect_orders_financial_columns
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

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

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

  PERFORM set_config('buyzen.trusted_rpc', 'on', TRUE);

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

REVOKE ALL ON FUNCTION public.customer_record_payment(UUID, TEXT, TEXT, TEXT, TEXT, public.payment_status_type, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_record_payment(UUID, TEXT, TEXT, TEXT, TEXT, public.payment_status_type, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.customer_list_orders() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_get_order_detail(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_cancel_order(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_request_return(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.customer_list_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_get_order_detail(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_request_return(UUID, TEXT) TO authenticated;

-- ============================================================================
-- PART 4: VERIFICATION SUMMARY QUERY
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'customer_record_payment') AS razorpay_rpc_ready,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'payment_records') AS payment_record_policies;
