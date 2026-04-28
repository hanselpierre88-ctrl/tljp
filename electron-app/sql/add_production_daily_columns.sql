ALTER TABLE production_daily ADD COLUMN IF NOT EXISTS start_prod DATE;
ALTER TABLE production_daily ADD COLUMN IF NOT EXISTS end_prod DATE;
ALTER TABLE production_daily ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'OPEN';
ALTER TABLE production_daily ADD COLUMN IF NOT EXISTS result_file_url TEXT;
