-- Simplify invoice status to OPEN/CLOSED and add payments JSONB
ALTER TABLE invoice
  DROP CONSTRAINT IF EXISTS invoice_status_check;

ALTER TABLE invoice
  ADD CONSTRAINT invoice_status_check
  CHECK (status IN ('OPEN', 'CLOSED'));

-- Update existing non-OPEN/CLOSED statuses
UPDATE invoice SET status = 'OPEN' WHERE status IN ('DRAFT', 'SENT');
UPDATE invoice SET status = 'CLOSED' WHERE status = 'PAID';
UPDATE invoice SET status = 'OPEN' WHERE status = 'CANCELLED';

-- Add payments column (array of payment records)
ALTER TABLE invoice
  ADD COLUMN IF NOT EXISTS payments JSONB DEFAULT '[]'::jsonb;

-- Add paid_amount computed helper column
ALTER TABLE invoice
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(18,2) DEFAULT 0;
