-- Remove UNIQUE constraint on order_number
-- One PO can have multiple line items (different product codes)
ALTER TABLE sales_order DROP CONSTRAINT IF EXISTS sales_order_order_number_key;

-- Drop and recreate index as non-unique
DROP INDEX IF EXISTS idx_so_order_number;
CREATE INDEX IF NOT EXISTS idx_so_order_number ON sales_order(order_number);
