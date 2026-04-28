-- Create material table
CREATE TABLE IF NOT EXISTS material (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code TEXT NOT NULL UNIQUE,
  material_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  category TEXT NOT NULL,
  supplier_name TEXT,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

-- Disable RLS for development
ALTER TABLE material DISABLE ROW LEVEL SECURITY;

-- Or enable with policy
-- ALTER TABLE material ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Enable all access for anon users" ON material FOR ALL TO anon USING (true) WITH CHECK (true);
-- CREATE POLICY "Enable all access for authenticated users" ON material FOR ALL TO authenticated USING (true) WITH CHECK (true);
