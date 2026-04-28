-- Add sj_file_url column to purchase_order table for storing SJ document uploads
ALTER TABLE purchase_order ADD COLUMN IF NOT EXISTS sj_file_url TEXT;
