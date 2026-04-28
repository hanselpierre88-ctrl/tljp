-- Supplier Payment table
CREATE TABLE IF NOT EXISTS supplier_payment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_no TEXT NOT NULL UNIQUE,
  payment_date DATE NOT NULL,
  supplier TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'Transfer',
  total_amount NUMERIC(18,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  proof_url TEXT DEFAULT '',
  proof_name TEXT DEFAULT '',
  po_items JSONB DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_sp_payment_no ON supplier_payment(payment_no);
CREATE INDEX IF NOT EXISTS idx_sp_supplier ON supplier_payment(supplier);
CREATE INDEX IF NOT EXISTS idx_sp_date ON supplier_payment(payment_date);
CREATE INDEX IF NOT EXISTS idx_sp_status ON supplier_payment(status);

ALTER TABLE supplier_payment DISABLE ROW LEVEL SECURITY;

-- Add payment tracking columns to purchase_order
ALTER TABLE purchase_order
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(18,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'UNPAID';

