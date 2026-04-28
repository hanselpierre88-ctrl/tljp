CREATE TABLE IF NOT EXISTS purchase_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number VARCHAR(100) NOT NULL UNIQUE,
  supplier VARCHAR(255),
  order_number VARCHAR(100),
  spk_no VARCHAR(100),
  material_item VARCHAR(255),
  material_id VARCHAR(100),
  qty INTEGER DEFAULT 0,
  price DECIMAL(15,2) DEFAULT 0,
  total DECIMAL(15,2) GENERATED ALWAYS AS (qty * price) STORED,
  payment_terms VARCHAR(50) DEFAULT 'TOP',
  top_days INTEGER DEFAULT 30,
  status VARCHAR(50) DEFAULT 'OPEN',
  receipt_date DATE,
  purchase_reason TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100) DEFAULT 'system'
);

CREATE INDEX IF NOT EXISTS idx_po_number ON purchase_order(po_number);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON purchase_order(supplier);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_order(status);

ALTER TABLE purchase_order ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to purchase_order" ON purchase_order;
CREATE POLICY "Allow all access to purchase_order" ON purchase_order FOR ALL USING (true);
