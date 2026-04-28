ALTER TABLE delivery_note ADD COLUMN IF NOT EXISTS dn_items JSONB DEFAULT '[]'::jsonb;
