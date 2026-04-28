-- Fix RLS for storage uploads (signed SJ files)
-- Run this in Supabase SQL Editor

-- Allow authenticated users to upload to signed-sj/ folder
INSERT INTO storage.policies (name, bucket_id, operation, definition)
VALUES (
  'Allow authenticated upload signed-sj',
  'purchase-docs',
  'INSERT',
  'auth.role() = ''authenticated'''
)
ON CONFLICT DO NOTHING;

-- If using policy via Supabase dashboard, run these instead:

-- Option A: Disable RLS on storage.objects for purchase-docs bucket (simplest for internal app)
-- Go to Storage > purchase-docs bucket > Policies > Add policy
-- Or run:

CREATE POLICY "Allow authenticated users to upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'purchase-docs');

CREATE POLICY "Allow authenticated users to read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'purchase-docs');

CREATE POLICY "Allow authenticated users to delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'purchase-docs');
