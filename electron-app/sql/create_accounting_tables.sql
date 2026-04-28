-- ── Chart of Accounts ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,          -- e.g. '1100'
  name TEXT NOT NULL,                 -- e.g. 'Kas & Bank'
  type TEXT NOT NULL CHECK (type IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
  category TEXT NOT NULL DEFAULT '',  -- e.g. 'Aset Lancar', 'Pendapatan Usaha'
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed standard Indonesian CoA
INSERT INTO chart_of_accounts (code, name, type, category) VALUES
-- ASET
('1100', 'Kas & Bank',                    'ASSET',     'Aset Lancar'),
('1200', 'Piutang Usaha',                 'ASSET',     'Aset Lancar'),
('1210', 'Piutang Lain-lain',             'ASSET',     'Aset Lancar'),
('1300', 'PPN Masukan',                   'ASSET',     'Aset Lancar'),
('1400', 'Persediaan Bahan Baku',         'ASSET',     'Aset Lancar'),
('1500', 'Biaya Dibayar Dimuka',          'ASSET',     'Aset Lancar'),
('1600', 'Aset Tetap',                    'ASSET',     'Aset Tidak Lancar'),
-- LIABILITAS
('2100', 'Hutang Usaha',                  'LIABILITY', 'Liabilitas Lancar'),
('2200', 'PPN Keluaran',                  'LIABILITY', 'Liabilitas Lancar'),
('2210', 'PPh 23 Terutang',              'LIABILITY', 'Liabilitas Lancar'),
('2300', 'Hutang Lain-lain',             'LIABILITY', 'Liabilitas Lancar'),
-- EKUITAS
('3100', 'Modal Disetor',                 'EQUITY',    'Ekuitas'),
('3200', 'Laba Ditahan',                  'EQUITY',    'Ekuitas'),
('3300', 'Laba/Rugi Tahun Berjalan',      'EQUITY',    'Ekuitas'),
-- PENDAPATAN
('4000', 'Pendapatan Penjualan',          'REVENUE',   'Pendapatan Usaha'),
('4100', 'Pendapatan Lain-lain',          'REVENUE',   'Pendapatan Lain'),
-- BEBAN
('5000', 'Harga Pokok Penjualan',         'EXPENSE',   'Beban Pokok'),
('6100', 'Beban Operasional',             'EXPENSE',   'Beban Usaha'),
('6110', 'Beban Transport',               'EXPENSE',   'Beban Usaha'),
('6120', 'Beban ATK',                     'EXPENSE',   'Beban Usaha'),
('6130', 'Beban Makan & Minum',           'EXPENSE',   'Beban Usaha'),
('6140', 'Beban Utilitas',                'EXPENSE',   'Beban Usaha'),
('6150', 'Beban Maintenance',             'EXPENSE',   'Beban Usaha'),
('6160', 'Beban Komunikasi',              'EXPENSE',   'Beban Usaha'),
('6200', 'Beban Lain-lain',               'EXPENSE',   'Beban Lain')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE chart_of_accounts DISABLE ROW LEVEL SECURITY;

-- ── Journal Entries ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS journal_entry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_date DATE NOT NULL,
  entry_no TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  source_type TEXT DEFAULT '',   -- 'invoice' | 'invoice_payment' | 'supplier_payment' | 'expense' | 'manual'
  source_id TEXT DEFAULT '',     -- id of source record
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- lines: [{ account_code, account_name, debit, credit, description }]
  total_debit NUMERIC(18,2) DEFAULT 0,
  total_credit NUMERIC(18,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_je_date ON journal_entry(entry_date);
CREATE INDEX IF NOT EXISTS idx_je_source ON journal_entry(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_je_no ON journal_entry(entry_no);

ALTER TABLE journal_entry DISABLE ROW LEVEL SECURITY;
