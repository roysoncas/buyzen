BEGIN;

SET LOCAL buyzen.trusted_rpc = 'on';

CREATE TABLE IF NOT EXISTS public.products_price_backup_pre50k (
  product_id UUID PRIMARY KEY,
  sku TEXT,
  original_mrp NUMERIC(12, 2) NOT NULL,
  original_selling_price NUMERIC(12, 2) NOT NULL,
  backed_up_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.products_price_backup_pre50k ENABLE ROW LEVEL SECURITY;

INSERT INTO public.products_price_backup_pre50k (product_id, sku, original_mrp, original_selling_price)
SELECT id, sku, mrp, selling_price
FROM public.products
WHERE selling_price >= 50000
ON CONFLICT (product_id) DO NOTHING;

UPDATE public.products AS p
SET mrp = v.new_mrp, selling_price = v.new_selling_price
FROM (VALUES
  ('BZ-COM-007', 59990.00, 49900.00),
  ('BZ-GAM-007', 56990.00, 48990.00),
  ('BZ-MOB-010', 54990.00, 47990.00),
  ('BZ-GAM-001', 52990.00, 46990.00),
  ('BZ-MOB-002', 51990.00, 45990.00),
  ('BZ-COM-003', 49990.00, 44900.00),
  ('BZ-GAM-009', 49990.00, 43990.00),
  ('BZ-COM-006', 48990.00, 42990.00),
  ('BZ-SMT-004', 46990.00, 41900.00),
  ('BZ-MOB-001', 44990.00, 39999.00),
  ('BZ-MOB-009', 44900.00, 39900.00),
  ('BZ-MOB-004', 42900.00, 37999.00),
  ('BZ-COM-001', 41990.00, 36990.00),
  ('BZ-MOB-008', 39999.00, 34999.00),
  ('BZ-MOB-006', 38900.00, 33900.00),
  ('BZ-MOB-005', 37999.00, 32999.00),
  ('BZ-COM-004', 36900.00, 31900.00)
) AS v(sku, new_mrp, new_selling_price)
WHERE p.sku = v.sku;

UPDATE public.products
SET
  mrp = GREATEST(49990.00, ROUND((mrp / NULLIF(selling_price, 0)) * 49900.00, 0)),
  selling_price = 49900.00
WHERE selling_price >= 50000;

COMMIT;

SELECT
  COUNT(*) FILTER (WHERE selling_price >= 50000) AS products_still_ge_50k,
  COUNT(*) AS total_products,
  MAX(selling_price) AS max_selling_price
FROM public.products;
