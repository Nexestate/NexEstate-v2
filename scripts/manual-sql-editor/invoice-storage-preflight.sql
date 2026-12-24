-- INVOICE STORAGE PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Independent of lease persist. Does not delete Storage objects.

SELECT 'invoice_bucket_exists' AS check_name,
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports')::text AS actual,
       'false' AS expected
UNION ALL
SELECT 'lease_bucket_exists',
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-lease-imports')::text,
       'true'
UNION ALL
SELECT 'invoice_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224150000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
