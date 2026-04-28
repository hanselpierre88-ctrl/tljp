-- Quotation table
CREATE TABLE IF NOT EXISTS quotation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number VARCHAR(100) NOT NULL UNIQUE,
  customer_name VARCHAR(255),
  payment_terms VARCHAR(100),
  matched_so VARCHAR(100),
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by VARCHAR(100) DEFAULT 'system'
);

CREATE INDEX IF NOT EXISTS idx_quotation_number ON quotation(quotation_number);
CREATE INDEX IF NOT EXISTS idx_quotation_customer ON quotation(customer_name);

ALTER TABLE quotation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to quotation" ON quotation;
CREATE POLICY "Allow all access to quotation" ON quotation FOR ALL USING (true);
