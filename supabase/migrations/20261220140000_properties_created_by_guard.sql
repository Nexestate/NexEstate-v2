-- P0: הבטחת created_by ב-properties בהכנסה (בטוח עם auth.uid(), ללא הסרת NOT NULL)
-- Target: ynpdtbgmbunntckqmcaf

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.properties_set_created_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
  IF coalesce(auth.jwt() ->> 'role', '') = 'service_role' THEN
      IF NEW.created_by IS NULL OR NEW.broker_id IS NULL THEN
        RAISE EXCEPTION 'properties_service_role_requires_ids' USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'properties_auth_required' USING ERRCODE = 'P0001';
  END IF;

  NEW.created_by := auth.uid();

  IF NOT public.is_admin() THEN
    IF NEW.broker_id IS NOT NULL AND NEW.broker_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'properties_broker_id_forbidden' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.broker_id IS NULL THEN
      NEW.broker_id := auth.uid();
    END IF;
    IF NEW.owner_id IS NOT NULL AND NEW.owner_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'properties_owner_id_forbidden' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.owner_id IS NULL THEN
      NEW.owner_id := NEW.broker_id;
    END IF;
  ELSE
    IF NEW.broker_id IS NULL THEN
      NEW.broker_id := auth.uid();
    END IF;
    IF NEW.owner_id IS NULL AND NEW.broker_id IS NOT NULL THEN
      NEW.owner_id := NEW.broker_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS properties_set_created_by_trg ON public.properties;
CREATE TRIGGER properties_set_created_by_trg
  BEFORE INSERT ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.properties_set_created_by();