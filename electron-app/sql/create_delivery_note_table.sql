CREATE TABLE IF NOT EXISTS delivery_note (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sj_no TEXT NOT NULL,
  delivery_date DATE NOT NULL,
  order_number TEXT DEFAULT '',
  customer TEXT DEFAULT '',
  product_code TEXT DEFAULT '',
  product_name TEXT DEFAULT '',
  qty INTEGER DEFAULT 0,
  unit TEXT DEFAULT 'PCS',
  spk_no TEXT DEFAULT '',
  driver TEXT DEFAULT '',
  vehicle_no TEXT DEFAULT '',
  status TEXT DEFAULT 'OPEN',
  signed_doc BOOLEAN DEFAULT false,
  received_date DATE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_dn_sj_no ON delivery_note(sj_no);
CREATE INDEX IF NOT EXISTS idx_dn_order_number ON delivery_note(order_number);
CREATE INDEX IF NOT EXISTS idx_dn_customer ON delivery_note(customer);
CREATE INDEX IF NOT EXISTS idx_dn_delivery_date ON delivery_note(delivery_date);
CREATE INDEX IF NOT EXISTS idx_dn_status ON delivery_note(status);

ALTER TABLE delivery_note DISABLE ROW LEVEL SECURITY;
