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
  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  IF NEW.broker_id IS NULL AND auth.uid() IS NOT NULL THEN
    NEW.broker_id := auth.uid();
  END IF;
  IF NEW.owner_id IS NULL AND NEW.broker_id IS NOT NULL THEN
    NEW.owner_id := NEW.broker_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS properties_set_created_by_trg ON public.properties;
CREATE TRIGGER properties_set_created_by_trg
  BEFORE INSERT ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.properties_set_created_by();