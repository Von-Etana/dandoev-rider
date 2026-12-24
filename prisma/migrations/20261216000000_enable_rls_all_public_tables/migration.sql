-- Supabase exposes the public schema to anon/authenticated clients.
-- Application data is accessed through authenticated server APIs and Prisma.
-- Enable RLS on every application table so a leaked public client key cannot
-- read, modify, or delete rows directly. The database owner/service role used
-- by the server continues to bypass RLS.
DO $$
DECLARE
  table_record record;
BEGIN
  FOR table_record IN
    SELECT tablename
    FROM pg_catalog.pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_record.tablename);
  END LOOP;
END $$;
