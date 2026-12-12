-- Property edit access must not imply ownership. "Brokers and owners can update properties" admits holders of an
-- 'edit' share and has no WITH CHECK, so the same predicate was re-applied to the new row: an editor could set
-- owner_id / broker_id to themselves (their share still matches) and become the owner.
-- Identity columns are now immutable for everyone except platform admins and server-side code without a user
-- JWT (service-role imports). Publishing (making the property public, featured or auction-consented) is limited
-- to the owner / broker / admin; editors may still edit details and may reduce exposure.
-- Ownership transfer needs a dedicated, audited workflow; none exists yet.
-- Only a trigger and grants change; no rows are read or modified.

CREATE OR REPLACE FUNCTION public.properties_guard_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.broker_id IS DISTINCT FROM OLD.broker_id
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'properties_ownership_change_forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_uid IS DISTINCT FROM OLD.broker_id AND v_uid IS DISTINCT FROM OLD.owner_id THEN
    IF (NEW.visibility IN ('public', 'auction') AND NEW.visibility IS DISTINCT FROM OLD.visibility)
       OR (NEW.featured IS TRUE AND OLD.featured IS NOT TRUE)
       OR (NEW.auction_sale_consent_at IS NOT NULL AND NEW.auction_sale_consent_at IS DISTINCT FROM OLD.auction_sale_consent_at)
       OR (NEW.auction_rent_consent_at IS NOT NULL AND NEW.auction_rent_consent_at IS DISTINCT FROM OLD.auction_rent_consent_at) THEN
      RAISE EXCEPTION 'properties_publish_forbidden' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.properties_guard_ownership() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS properties_guard_ownership ON public.properties;
CREATE TRIGGER properties_guard_ownership
  BEFORE UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.properties_guard_ownership();

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.properties FROM anon;
