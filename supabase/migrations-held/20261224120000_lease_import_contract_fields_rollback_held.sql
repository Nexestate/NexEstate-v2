-- HELD rollback. Drops the contract-fields helper only. Does not erase saved lease values.
DROP FUNCTION IF EXISTS public.apply_lease_contract_fields(uuid, jsonb);
