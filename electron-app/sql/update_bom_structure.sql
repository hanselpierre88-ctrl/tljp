-- Update BOM column to JSONB for storing array of materials
ALTER TABLE product_packaging 
ALTER COLUMN bom TYPE JSONB USING bom::jsonb;

-- Example BOM structure:
-- [
--   {
--     "kode": "MTRL-00109",
--     "material_kode": "MTRL-00109",
--     "nama_material": "SHEET 224 X 133 CM K150/M125/K150 C/F SCOORE 29,9 + 103,1",
--     "ratio": "2"
--   }
-- ]
