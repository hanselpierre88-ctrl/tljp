-- Add order_date column to sales_order if not exists
ALTER TABLE sales_order ADD COLUMN IF NOT EXISTS order_date DATE DEFAULT CURRENT_DATE;

-- Update existing rows to use created_at date
UPDATE sales_order SET order_date = created_at::DATE WHERE order_date IS NULL;
