-- STAGE 3b ROLLBACK — drops contract-fields function only.
-- Does not undo lease rows. Run unrecord-stage3b-migration.sql if version was recorded.
-- After this rollback, persist with contract_fields will fail closed.

BEGIN;

DROP FUNCTION IF EXISTS public.apply_lease_contract_fields(uuid, jsonb);

COMMIT;

SELECT exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
) AS contract_fields_rpc_exists;
