# Fix BOM NULL Constraint Issue

## Problem
The database has a NOT NULL constraint on the `bom` column, but some products don't have BOM items. This causes import to fail with:
```
null value in column "bom" of relation "product_packaging" violates not-null constraint
```

## Solution
You need to run ONE of these SQL commands in your Supabase SQL Editor:

### Option 1: Allow NULL values (if you want to distinguish between "no BOM" and "empty BOM")
```sql
ALTER TABLE product_packaging 
ALTER COLUMN bom DROP NOT NULL;
```

### Option 2: Use empty array as default (RECOMMENDED)
```sql
-- Remove NOT NULL constraint
ALTER TABLE product_packaging 
ALTER COLUMN bom DROP NOT NULL;

-- Set default to empty array
ALTER TABLE product_packaging 
ALTER COLUMN bom SET DEFAULT '[]'::jsonb;

-- Update any existing NULL values to empty array
UPDATE product_packaging 
SET bom = '[]'::jsonb 
WHERE bom IS NULL;
```

## Steps to Apply
1. Go to your Supabase Dashboard
2. Navigate to SQL Editor
3. Copy and paste the SQL from Option 2 (recommended)
4. Click "Run"
5. Try importing your products again

## What Changed in Code
The import code now sends an empty array `[]` instead of `null` for products without BOM items. This matches the database constraint better.
