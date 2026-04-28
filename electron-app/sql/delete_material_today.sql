-- Delete inventory_material records created today
DELETE FROM inventory_material 
WHERE DATE(updated_at) = CURRENT_DATE;

-- Delete material records created today
DELETE FROM material 
WHERE DATE(updated_at) = CURRENT_DATE;

-- Or delete by specific updated_by
-- DELETE FROM inventory_material WHERE updated_by = 'system';
-- DELETE FROM material WHERE updated_by = 'system';

-- Verify deletion
SELECT COUNT(*) as inventory_material_count FROM inventory_material;
SELECT COUNT(*) as material_count FROM material;
