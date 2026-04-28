-- Allow public access to purchase-docs storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('purchase-docs', 'purchase-docs', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Allow anon to upload
CREATE POLICY "Allow anon upload purchase-docs"
ON storage.objects FOR INSERT TO anon
WITH CHECK (bucket_id = 'purchase-docs');

-- Allow anon to read
CREATE POLICY "Allow anon read purchase-docs"
ON storage.objects FOR SELECT TO anon
USING (bucket_id = 'purchase-docs');

-- Allow anon to update/upsert
CREATE POLICY "Allow anon update purchase-docs"
ON storage.objects FOR UPDATE TO anon
USING (bucket_id = 'purchase-docs');

-- Allow anon to delete
CREATE POLICY "Allow anon delete purchase-docs"
ON storage.objects FOR DELETE TO anon
USING (bucket_id = 'purchase-docs');
