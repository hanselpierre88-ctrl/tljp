-- Delete all data from inventory_material table
DELETE FROM inventory_material;

-- Delete all data from material table
DELETE FROM material;

-- Optional: Reset auto-increment sequences if needed
-- (Supabase uses UUID so this is not needed, but included for reference)

-- Verify deletion
SELECT COUNT(*) as inventory_material_count FROM inventory_material;
SELECT COUNT(*) as material_count FROM material;
