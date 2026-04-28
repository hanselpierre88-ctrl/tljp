CREATE TABLE IF NOT EXISTS sj_recap (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sj_recap_no TEXT NOT NULL,
  recap_date DATE NOT NULL,
  customer TEXT NOT NULL,
  driver TEXT DEFAULT '',
  vehicle_no TEXT DEFAULT '',
  template_id INTEGER DEFAULT 1,
  items JSONB DEFAULT '[]'::jsonb,
  sj_list JSONB DEFAULT '[]'::jsonb,
  po_nos JSONB DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_sj_recap_no ON sj_recap(sj_recap_no);
CREATE INDEX IF NOT EXISTS idx_sj_recap_customer ON sj_recap(customer);
CREATE INDEX IF NOT EXISTS idx_sj_recap_date ON sj_recap(recap_date);

ALTER TABLE sj_recap DISABLE ROW LEVEL SECURITY;
