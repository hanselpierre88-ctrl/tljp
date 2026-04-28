-- Fix RLS policies for material, customer, and supplier tables

-- Material table policies
DROP POLICY IF EXISTS "Enable read access for all users" ON material;
DROP POLICY IF EXISTS "Enable insert for all users" ON material;
DROP POLICY IF EXISTS "Enable update for all users" ON material;
DROP POLICY IF EXISTS "Enable delete for all users" ON material;

CREATE POLICY "Enable read access for all users" ON material
  FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users" ON material
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for all users" ON material
  FOR UPDATE USING (true);

CREATE POLICY "Enable delete for all users" ON material
  FOR DELETE USING (true);

-- Customer table policies
DROP POLICY IF EXISTS "Enable read access for all users" ON customer;
DROP POLICY IF EXISTS "Enable insert for all users" ON customer;
DROP POLICY IF EXISTS "Enable update for all users" ON customer;
DROP POLICY IF EXISTS "Enable delete for all users" ON customer;

CREATE POLICY "Enable read access for all users" ON customer
  FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users" ON customer
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for all users" ON customer
  FOR UPDATE USING (true);

CREATE POLICY "Enable delete for all users" ON customer
  FOR DELETE USING (true);

-- Supplier table policies
DROP POLICY IF EXISTS "Enable read access for all users" ON supplier;
DROP POLICY IF EXISTS "Enable insert for all users" ON supplier;
DROP POLICY IF EXISTS "Enable update for all users" ON supplier;
DROP POLICY IF EXISTS "Enable delete for all users" ON supplier;

CREATE POLICY "Enable read access for all users" ON supplier
  FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users" ON supplier
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for all users" ON supplier
  FOR UPDATE USING (true);

CREATE POLICY "Enable delete for all users" ON supplier
  FOR DELETE USING (true);

-- Verify RLS is enabled
ALTER TABLE material ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier ENABLE ROW LEVEL SECURITY;
