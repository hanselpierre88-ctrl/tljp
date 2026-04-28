-- Add pr_status column to work_order
ALTER TABLE work_order
  ADD COLUMN IF NOT EXISTS pr_status VARCHAR(20) DEFAULT 'UNSENT';
-- pr_status: UNSENT | SENT
