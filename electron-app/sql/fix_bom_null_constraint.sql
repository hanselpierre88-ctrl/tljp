-- Fix BOM column to allow NULL or set default to empty array
-- Option 1: Allow NULL values (if some products don't have BOM)
ALTER TABLE product_packaging 
ALTER COLUMN bom DROP NOT NULL;

-- Option 2: Set default to empty array (recommended)
ALTER TABLE product_packaging 
ALTER COLUMN bom SET DEFAULT '[]'::jsonb;

-- Update existing NULL values to empty array
UPDATE product_packaging 
SET bom = '[]'::jsonb 
WHERE bom IS NULL;
