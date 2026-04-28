CREATE TABLE IF NOT EXISTS work_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_number VARCHAR(100) NOT NULL UNIQUE,
  order_number VARCHAR(100),
  status VARCHAR(50) DEFAULT 'OPEN',
  customer_name VARCHAR(255),
  product_code VARCHAR(50),
  product_name VARCHAR(255),
  pad_code VARCHAR(100),
  quantity INTEGER DEFAULT 0,
  progress INTEGER DEFAULT 0,
  schedule_pr VARCHAR(100),
  schedule_start DATE,
  schedule_end DATE,
  schedule_delivery DATE,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100) DEFAULT 'system'
);

CREATE INDEX IF NOT EXISTS idx_wo_number ON work_order(work_order_number);
CREATE INDEX IF NOT EXISTS idx_wo_status ON work_order(status);
CREATE INDEX IF NOT EXISTS idx_wo_customer ON work_order(customer_name);

ALTER TABLE work_order ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to work_order" ON work_order;
CREATE POLICY "Allow all access to work_order" ON work_order FOR ALL USING (true);
