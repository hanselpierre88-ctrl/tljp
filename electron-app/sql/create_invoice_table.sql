CREATE TABLE IF NOT EXISTS invoice (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no TEXT NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SENT', 'PAID', 'CANCELLED')),
  customer_name TEXT NOT NULL,
  customer_address TEXT DEFAULT '',
  customer_npwp TEXT DEFAULT '',
  order_number TEXT DEFAULT '',
  sj_nos TEXT[] DEFAULT '{}',
  payment_terms TEXT DEFAULT 'TOP',
  top_days INTEGER DEFAULT 30,
  items JSONB DEFAULT '[]'::jsonb,
  subtotal NUMERIC(18,2) DEFAULT 0,
  discount NUMERIC(18,2) DEFAULT 0,
  tax NUMERIC(18,2) DEFAULT 0,
  other_charges NUMERIC(18,2) DEFAULT 0,
  total NUMERIC(18,2) DEFAULT 0,
  paid_date DATE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_invoice_no ON invoice(invoice_no);
CREATE INDEX IF NOT EXISTS idx_invoice_date ON invoice(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoice_customer ON invoice(customer_name);
CREATE INDEX IF NOT EXISTS idx_invoice_status ON invoice(status);
CREATE INDEX IF NOT EXISTS idx_invoice_order_number ON invoice(order_number);

ALTER TABLE invoice DISABLE ROW LEVEL SECURITY;
