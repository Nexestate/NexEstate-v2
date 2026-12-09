-- Module privacy: RLS enabled + policies on tenant/marketing tables (read-only probe).
SELECT relname, relrowsecurity AS rls_on, policy_count
FROM (
  SELECT c.relname,
         c.relrowsecurity,
         (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname IN (
      'properties',
      'signing_links',
      'tenant_message_batches',
      'tenant_card_shares',
      'marketing_listings'
    )
) t
ORDER BY relname;