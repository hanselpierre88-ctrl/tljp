-- Sales Order table
CREATE TABLE IF NOT EXISTS sales_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(100) NOT NULL UNIQUE,
  status VARCHAR(50) DEFAULT 'OPEN', -- OPEN, CONFIRMED, CLOSED, CANCELLED
  ppic_status VARCHAR(50) DEFAULT 'PPIC CONFIRMED', -- PPIC CONFIRMED, etc
  customer_name VARCHAR(255),
  product_code VARCHAR(50),
  product_name VARCHAR(255),
  pad_code VARCHAR(100),
  quantity INTEGER DEFAULT 0,
  remaining INTEGER DEFAULT 0,
  unit VARCHAR(50),
  price DECIMAL(15, 2) DEFAULT 0,
  total DECIMAL(15, 2) GENERATED ALWAYS AS (quantity * price) STORED,
  payment_terms VARCHAR(100),
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100) DEFAULT 'system'
);

CREATE INDEX IF NOT EXISTS idx_so_order_number ON sales_order(order_number);
CREATE INDEX IF NOT EXISTS idx_so_customer ON sales_order(customer_name);
CREATE INDEX IF NOT EXISTS idx_so_status ON sales_order(status);

ALTER TABLE sales_order ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to sales_order" ON sales_order;
CREATE POLICY "Allow all access to sales_order" ON sales_order FOR ALL USING (true);

-- Trigger to auto-update updated_at and remaining
CREATE OR REPLACE FUNCTION update_sales_order_fields()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  -- remaining defaults to quantity on insert if not set
  IF TG_OP = 'INSERT' AND NEW.remaining IS NULL THEN
    NEW.remaining := NEW.quantity;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_so_fields ON sales_order;
CREATE TRIGGER trigger_update_so_fields
BEFORE INSERT OR UPDATE ON sales_order
FOR EACH ROW EXECUTE FUNCTION update_sales_order_fields();
