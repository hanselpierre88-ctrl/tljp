-- Create customer table
CREATE TABLE IF NOT EXISTS customer (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  tax_id TEXT,
  address TEXT,
  phone TEXT,
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

-- Create supplier table
CREATE TABLE IF NOT EXISTS supplier (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  tax_id TEXT,
  address TEXT,
  phone TEXT,
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

-- Disable RLS for development
ALTER TABLE customer DISABLE ROW LEVEL SECURITY;
ALTER TABLE supplier DISABLE ROW LEVEL SECURITY;
