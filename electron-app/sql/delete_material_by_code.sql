-- Delete specific material codes (example)
-- Replace with your actual material codes

-- Delete from inventory_material first (child table)
DELETE FROM inventory_material 
WHERE material_code IN ('MTRL05311', 'MTRL2083', 'MTRL2082');

-- Then delete from material (parent table)
DELETE FROM material 
WHERE material_code IN ('MTRL05311', 'MTRL2083', 'MTRL2082');

-- Or delete by pattern (all materials starting with MTRL)
-- DELETE FROM inventory_material WHERE material_code LIKE 'MTRL%';
-- DELETE FROM material WHERE material_code LIKE 'MTRL%';

-- Verify deletion
SELECT COUNT(*) as inventory_material_count FROM inventory_material;
SELECT COUNT(*) as material_count FROM material;
