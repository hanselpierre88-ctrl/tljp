CREATE TABLE IF NOT EXISTS production_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_no TEXT NOT NULL,
  product_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  target_qty INTEGER DEFAULT 0,
  unit TEXT DEFAULT 'PCS',
  production_date DATE NOT NULL,
  shift_1 INTEGER DEFAULT 0,
  shift_2 INTEGER DEFAULT 0,
  shift_3 INTEGER DEFAULT 0,
  wip_cutting INTEGER DEFAULT 0,
  wip_slitter INTEGER DEFAULT 0,
  wip_die_cut INTEGER DEFAULT 0,
  wip_central_rotary INTEGER DEFAULT 0,
  wip_long_way INTEGER DEFAULT 0,
  wip_sablon INTEGER DEFAULT 0,
  wip_stitching INTEGER DEFAULT 0,
  result_fg INTEGER DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_production_daily_spk ON production_daily(spk_no);
CREATE INDEX IF NOT EXISTS idx_production_daily_product_code ON production_daily(product_code);
CREATE INDEX IF NOT EXISTS idx_production_daily_date ON production_daily(production_date);

ALTER TABLE production_daily DISABLE ROW LEVEL SECURITY;
