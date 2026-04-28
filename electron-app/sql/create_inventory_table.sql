-- Create inventory table for materials
CREATE TABLE IF NOT EXISTS inventory_material (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code VARCHAR(50) NOT NULL UNIQUE,
  material_name VARCHAR(255) NOT NULL,
  supplier_name VARCHAR(255),
  description TEXT,
  category VARCHAR(100),
  unit VARCHAR(50),
  price DECIMAL(15, 2) DEFAULT 0,
  stock_p1 INTEGER DEFAULT 0,
  stock_p2 INTEGER DEFAULT 0,
  receive_po_grn INTEGER DEFAULT 0,
  outgoing_production INTEGER DEFAULT 0,
  warning_stock INTEGER DEFAULT 0,
  return_stock INTEGER DEFAULT 0,
  total_stock INTEGER GENERATED ALWAYS AS (stock_p1 + stock_p2 + receive_po_grn - outgoing_production + return_stock) STORED,
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100),
  CONSTRAINT fk_material_code FOREIGN KEY (material_code) REFERENCES material(material_code) ON DELETE CASCADE
);

-- Create inventory table for products
CREATE TABLE IF NOT EXISTS inventory_product (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code VARCHAR(50) NOT NULL UNIQUE,
  product_name VARCHAR(255) NOT NULL,
  customer_name VARCHAR(255),
  description TEXT,
  category VARCHAR(100),
  unit VARCHAR(50),
  price DECIMAL(15, 2) DEFAULT 0,
  stock_p1 INTEGER DEFAULT 0,
  stock_p2 INTEGER DEFAULT 0,
  receive_po_grn INTEGER DEFAULT 0,
  outgoing_production INTEGER DEFAULT 0,
  warning_stock INTEGER DEFAULT 0,
  return_stock INTEGER DEFAULT 0,
  total_stock INTEGER GENERATED ALWAYS AS (stock_p1 + stock_p2 + receive_po_grn - outgoing_production + return_stock) STORED,
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100),
  CONSTRAINT fk_product_code FOREIGN KEY (product_code) REFERENCES product_packaging(kode) ON DELETE CASCADE
);

-- Create indexes for faster queries
CREATE INDEX idx_inventory_material_code ON inventory_material(material_code);
CREATE INDEX idx_inventory_product_code ON inventory_product(product_code);

-- Enable RLS
ALTER TABLE inventory_material ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_product ENABLE ROW LEVEL SECURITY;

-- Create RLS policies (allow all for now, adjust as needed)
CREATE POLICY "Allow all access to inventory_material" ON inventory_material FOR ALL USING (true);
CREATE POLICY "Allow all access to inventory_product" ON inventory_product FOR ALL USING (true);
