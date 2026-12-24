-- Supabase exposes the public schema to anon/authenticated clients.
-- This app accesses application data through authenticated server APIs and
-- Prisma, so no direct public-table policies are required here.
-- Keep RLS enabled without FORCE so the server/database owner and service
-- role can continue to operate the application.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users',
    'bikes',
    'vehicle_assets',
    'vehicle_assignments',
    'vehicle_positions',
    'swap_stations',
    'orders',
    'loans',
    'mono_financial_assessments',
    'repayments',
    'guarantors',
    'recovery_cases',
    'recovery_activities',
    'kyc_documents',
    'audit_logs',
    'notifications',
    'refresh_tokens',
    'idempotency_keys',
    'webhook_events',
    'payment_transactions',
    'daily_savings',
    'wallets',
    'ledger_entries',
    'system_configs',
    'settlements',
    'reconciliation_logs',
    'accessories',
    'order_accessories'
  ] LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    END IF;
  END LOOP;
END $$;
