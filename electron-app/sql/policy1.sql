-- Drop existing policy if any
DROP POLICY IF EXISTS "Allow all operations" ON product_packaging;

-- Create policy to allow all operations (for development)
CREATE POLICY "Enable all access for anon users" 
ON product_packaging 
FOR ALL 
TO anon 
USING (true) 
WITH CHECK (true);

-- Also for authenticated users
CREATE POLICY "Enable all access for authenticated users" 
ON product_packaging 
FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);
