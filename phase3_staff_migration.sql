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
-- Fires when products are created/imported directly or edited in /admin/products
-- so low-stock and out-of-stock products generate admin_notifications without duplicates.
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

-- Idempotent backfill for existing active products currently at low or zero stock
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
