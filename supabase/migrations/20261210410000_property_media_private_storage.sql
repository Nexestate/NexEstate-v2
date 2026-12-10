-- Phase 9 P0: תמונות נכס פנימיות — bucket פרטי + RLS (legacy property-images נשאר לתאימות)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-media-private',
  'property-media-private',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

CREATE OR REPLACE FUNCTION public.can_write_property_media(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.properties p
    WHERE p.id = p_property_id
      AND (
        p.broker_id = auth.uid()
        OR p.owner_id = auth.uid()
        OR public.is_admin()
        OR public.has_property_share(p.id, 'edit')
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_write_property_media(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_write_property_media(uuid) TO authenticated;

DROP POLICY IF EXISTS "property_media_private_select" ON storage.objects;
DROP POLICY IF EXISTS "property_media_private_insert" ON storage.objects;
DROP POLICY IF EXISTS "property_media_private_update" ON storage.objects;
DROP POLICY IF EXISTS "property_media_private_delete" ON storage.objects;

CREATE POLICY "property_media_private_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'property-media-private'
  AND public.can_read_property(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "property_media_private_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'property-media-private'
  AND public.can_write_property_media(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "property_media_private_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'property-media-private'
  AND public.can_write_property_media(((storage.foldername(name))[1])::uuid)
)
WITH CHECK (
  bucket_id = 'property-media-private'
  AND public.can_write_property_media(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "property_media_private_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'property-media-private'
  AND public.can_write_property_media(((storage.foldername(name))[1])::uuid)
);

-- מודעות מפורסמות בלבד תחת published/ (bucket ציבורי קיים — נתיבים ישנים נשארים)
DROP POLICY IF EXISTS "Public read published property images" ON storage.objects;
CREATE POLICY "Public read published property images"
ON storage.objects FOR SELECT TO public
USING (
  bucket_id = 'property-images'
  AND (storage.foldername(name))[1] = 'published'
);