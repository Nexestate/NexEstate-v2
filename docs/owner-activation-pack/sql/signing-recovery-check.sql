-- Read only. Run after provisioning signed-contracts, before explicit recovery.
-- Return eligibility flags only, never the token, signature, personal fields or a URL.
WITH candidate AS (
  SELECT id, broker_id, signed_at, pdf_url,
         CASE WHEN jsonb_typeof(signature_data)='string' THEN signature_data #>> '{}'
              ELSE signature_data->>'image' END AS image
  FROM public.signing_links
  WHERE status='signed' AND signed_at IS NOT NULL AND pdf_url IS NULL AND signed_document_url IS NULL
), checks AS (
  SELECT count(*)=1 AS one_candidate,
         coalesce(bool_and(broker_id IS NOT NULL),false) AS has_broker,
         coalesce(bool_and(image ~ '^data:image/(png|jpeg);base64,' AND length(image)>64),false) AS image_format_ok,
         coalesce(bool_and(NOT EXISTS (
           SELECT 1 FROM storage.objects o WHERE o.bucket_id='signed-contracts'
             AND o.name=c.broker_id::text||'/'||c.id::text||'.pdf'
         )),false) AS copy_absent
  FROM candidate c
)
SELECT *, EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts' AND public IS FALSE
    AND allowed_mime_types=ARRAY['application/pdf'] AND file_size_limit=10485760) AS bucket_ready,
    EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='nex_signed_storage_only' AND permissive='RESTRICTIVE') AS guard_present
FROM checks;
