-- Backfill supplier name in purchase_order from material table
-- For POs where supplier is empty, lookup via material_id (= material_code)
UPDATE purchase_order po
SET supplier = m.supplier_name
FROM material m
WHERE po.material_id = m.material_code
  AND (po.supplier IS NULL OR po.supplier = '')
  AND m.supplier_name IS NOT NULL
  AND m.supplier_name != '';
