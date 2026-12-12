-- Property edit access must not imply ownership. "Brokers and owners can update properties" admits holders of an
-- 'edit' share and has no WITH CHECK, so the same predicate was re-applied to the new row: an editor could set
-- owner_id / broker_id to themselves (their share still matches) and become the owner.
-- Identity columns are now immutable for every API caller except platform admins; server-side code (service role,
-- migrations) is not affected. Making a property publicly listed is limited to its owner / broker / admin; editors
-- may still edit details and may reduce exposure. The same rule is applied to the side doors an editor had:
-- publishing a marketing listing, re-pointing or deleting units. Ownership transfer needs a dedicated, audited
-- workflow; none exists yet.
-- Only triggers, policies and grants change; no rows are read or modified.

-- Invoker rights: current_user is the API role (authenticated / anon) for PostgREST callers.
CREATE OR REPLACE FUNCTION public.properties_guard_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_was_listed boolean;
  v_is_listed boolean;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.broker_id IS DISTINCT FROM OLD.broker_id
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'properties_ownership_change_forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_uid IS NULL OR (v_uid IS DISTINCT FROM OLD.broker_id AND v_uid IS DISTINCT FROM OLD.owner_id) THEN
    -- Mirrors the anon policy "Anyone can view published marketing properties".
    v_was_listed := OLD.visibility IN ('public', 'auction') AND OLD.featured IS TRUE AND OLD.status IN ('for_sale', 'for_rent');
    v_is_listed := NEW.visibility IN ('public', 'auction') AND NEW.featured IS TRUE AND NEW.status IN ('for_sale', 'for_rent');
    IF (v_is_listed AND NOT v_was_listed)
       OR (NEW.visibility IN ('public', 'auction') AND NEW.visibility IS DISTINCT FROM OLD.visibility)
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

-- Units: editors keep editing units of the shared property, but cannot move a unit to another property
-- (the policy's USING was re-applied to the new row, so a unit could be re-pointed at the editor's own
-- property) and cannot delete units.
CREATE OR REPLACE FUNCTION public.property_units_guard_property()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.property_id IS DISTINCT FROM OLD.property_id
     AND current_user IN ('authenticated', 'anon')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'property_unit_move_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.property_units_guard_property() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS property_units_guard_property ON public.property_units;
CREATE TRIGGER property_units_guard_property
  BEFORE UPDATE OF property_id ON public.property_units
  FOR EACH ROW EXECUTE FUNCTION public.property_units_guard_property();

DROP POLICY IF EXISTS "Units manageable by property owner" ON public.property_units;
DROP POLICY IF EXISTS property_units_insert_manager ON public.property_units;
DROP POLICY IF EXISTS property_units_update_manager ON public.property_units;
DROP POLICY IF EXISTS property_units_delete_owner ON public.property_units;
CREATE POLICY property_units_insert_manager ON public.property_units
  FOR INSERT TO authenticated
  WITH CHECK (public.owns_property(property_id) OR public.has_property_share(property_id, 'edit'));
CREATE POLICY property_units_update_manager ON public.property_units
  FOR UPDATE TO authenticated
  USING (public.owns_property(property_id) OR public.has_property_share(property_id, 'edit'))
  WITH CHECK (public.owns_property(property_id) OR public.has_property_share(property_id, 'edit'));
CREATE POLICY property_units_delete_owner ON public.property_units
  FOR DELETE TO authenticated
  USING (public.owns_property(property_id));

-- Marketing listings: editors may prepare drafts, but publishing (public catalog) is the owner's / admin's
-- decision, and the listing is always credited to the user who created it.
CREATE OR REPLACE FUNCTION public.marketing_listings_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_unit property_units%ROWTYPE;
  v_becoming_published boolean;
  v_enforce boolean := auth.uid() IS NOT NULL AND NOT public.is_admin();
  v_volatile text[] := ARRAY['lifecycle_status', 'paused_at', 'removed_at', 'updated_at'];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.property_id IS DISTINCT FROM OLD.property_id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id THEN
      RAISE EXCEPTION 'marketing_listing_target_immutable' USING ERRCODE = 'P0001';
    END IF;
    -- Live public content is the owner's: an editor may only take a published listing down (pause / remove).
    IF v_enforce AND OLD.lifecycle_status = 'published' AND NOT public.owns_property(OLD.property_id)
       AND ((to_jsonb(NEW) - v_volatile) IS DISTINCT FROM (to_jsonb(OLD) - v_volatile)
            OR NEW.lifecycle_status NOT IN ('published', 'paused', 'removed')) THEN
      RAISE EXCEPTION 'marketing_listing_published_owner_only' USING ERRCODE = '42501';
    END IF;
    IF v_enforce AND (NEW.created_by IS DISTINCT FROM OLD.created_by
       OR (NEW.contact_profile_id IS DISTINCT FROM OLD.contact_profile_id AND NEW.contact_profile_id IS DISTINCT FROM auth.uid())) THEN
      RAISE EXCEPTION 'marketing_listing_identity_immutable' USING ERRCODE = '42501';
    END IF;
  ELSIF v_enforce THEN
    NEW.created_by := auth.uid();
    IF NEW.contact_profile_id IS NOT NULL AND NEW.contact_profile_id <> auth.uid() THEN
      RAISE EXCEPTION 'marketing_listing_identity_immutable' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.unit_id IS NOT NULL THEN
    SELECT * INTO v_unit FROM property_units WHERE id = NEW.unit_id;
    IF NOT FOUND OR v_unit.property_id <> NEW.property_id THEN
      RAISE EXCEPTION 'marketing_listing_unit_property_mismatch' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_becoming_published := NEW.lifecycle_status = 'published'
    AND (TG_OP = 'INSERT' OR OLD.lifecycle_status IS DISTINCT FROM 'published');

  IF v_becoming_published THEN
    IF v_enforce AND NOT public.owns_property(NEW.property_id) THEN
      RAISE EXCEPTION 'marketing_listing_publish_forbidden' USING ERRCODE = '42501';
    END IF;
    IF NEW.unit_id IS NULL THEN
      RAISE EXCEPTION 'marketing_listing_unit_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_unit.unit_status <> 'available' THEN
      RAISE EXCEPTION 'marketing_listing_unit_not_available' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
      SELECT 1 FROM leases l
      WHERE l.unit_id = NEW.unit_id
        AND l.is_active
        AND l.start_date <= CURRENT_DATE
        AND l.end_date >= CURRENT_DATE
    ) THEN
      RAISE EXCEPTION 'marketing_listing_unit_has_active_lease' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.title IS NULL OR length(trim(NEW.title)) < 3 THEN
      RAISE EXCEPTION 'marketing_listing_title_required' USING ERRCODE = 'P0001';
    END IF;
    NEW.published_at := now();
    NEW.paused_at := NULL;
    NEW.removed_at := NULL;
  ELSIF NEW.lifecycle_status = 'paused' AND (TG_OP = 'INSERT' OR OLD.lifecycle_status <> 'paused') THEN
    NEW.paused_at := now();
  ELSIF NEW.lifecycle_status = 'removed' AND (TG_OP = 'INSERT' OR OLD.lifecycle_status <> 'removed') THEN
    NEW.removed_at := now();
  END IF;

  IF TG_OP = 'INSERT' AND NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS marketing_listings_delete_published_owner ON public.marketing_listings;
CREATE POLICY marketing_listings_delete_published_owner ON public.marketing_listings
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (lifecycle_status <> 'published' OR public.owns_property(property_id) OR public.is_admin());

-- Auctions: any broker-staff user could manage every auction. Creators manage their own; admins keep
-- "Admins full access auctions".
DROP POLICY IF EXISTS "Creators manage auctions" ON public.auctions;
CREATE POLICY "Creators manage auctions" ON public.auctions
  FOR ALL TO authenticated
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());
