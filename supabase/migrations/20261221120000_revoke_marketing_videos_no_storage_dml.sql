-- Revoke public video rows without direct storage.objects DML (blocked on newer Supabase local/prod).
-- Private bucket objects may remain until broker deletes via Storage API; public views hide immediately.
CREATE OR REPLACE FUNCTION public.revoke_marketing_listing_videos(p_listing_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_manage_marketing_listing(p_listing_id) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  DELETE FROM marketing_listing_videos WHERE listing_id = p_listing_id;
END;
$$;