-- Fix RLS for sj_recap table
ALTER TABLE sj_recap DISABLE ROW LEVEL SECURITY;

-- Or if you prefer to keep RLS enabled, allow all operations for anon/authenticated:
-- ALTER TABLE sj_recap ENABLE ROW LEVEL SECURITY;
-- DROP POLICY IF EXISTS "allow_all_sj_recap" ON sj_recap;
-- CREATE POLICY "allow_all_sj_recap" ON sj_recap FOR ALL USING (true) WITH CHECK (true);
