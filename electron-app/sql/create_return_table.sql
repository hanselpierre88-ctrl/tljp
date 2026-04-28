CREATE TABLE IF NOT EXISTS return_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_no TEXT NOT NULL UNIQUE,
  return_date DATE NOT NULL,
  return_type TEXT NOT NULL CHECK (return_type IN ('CUSTOMER', 'SUPPLIER')),
  reference_no TEXT DEFAULT '',
  party_name TEXT NOT NULL,
  reason TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'CANCELLED')),
  notes TEXT DEFAULT '',
  items JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_return_no ON return_order(return_no);
CREATE INDEX IF NOT EXISTS idx_return_date ON return_order(return_date);
CREATE INDEX IF NOT EXISTS idx_return_type ON return_order(return_type);
CREATE INDEX IF NOT EXISTS idx_return_party ON return_order(party_name);
CREATE INDEX IF NOT EXISTS idx_return_status ON return_order(status);

ALTER TABLE return_order DISABLE ROW LEVEL SECURITY;
