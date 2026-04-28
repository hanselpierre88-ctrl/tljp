-- Add email column to customer table
ALTER TABLE customer 
ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- Add email column to supplier table
ALTER TABLE supplier 
ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- Optional: Add index for faster email searches
CREATE INDEX IF NOT EXISTS idx_customer_email ON customer(email);
CREATE INDEX IF NOT EXISTS idx_supplier_email ON supplier(email);
