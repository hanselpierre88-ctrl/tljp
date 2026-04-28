-- Add signed SJ file upload to delivery_note
ALTER TABLE delivery_note
  ADD COLUMN IF NOT EXISTS signed_file_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS signed_file_name TEXT DEFAULT '';
