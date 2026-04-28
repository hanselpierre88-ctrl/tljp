-- Fix BOM JSONB key: rename 'material_kode' → 'material_code' for consistency
-- This updates all existing BOM items in product_packaging table

UPDATE product_packaging
SET bom = (
  SELECT jsonb_agg(
    CASE
      WHEN item ? 'material_kode' THEN
        (item - 'material_kode') || jsonb_build_object('material_code', item->>'material_kode')
      ELSE item
    END
  )
  FROM jsonb_array_elements(bom) AS item
)
WHERE bom IS NOT NULL
  AND bom != 'null'::jsonb
  AND jsonb_array_length(bom) > 0
  AND bom @> '[{"material_kode": ""}]'::jsonb = false
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(bom) AS item WHERE item ? 'material_kode'
  );
