-- DRAFT ONLY — not in supabase/migrations/. Do not apply until business signs off.
-- Legitimate shared phones (family/office) must keep working until dedup + merge plan completes.
-- Apply only after duplicate tenant cleanup (staging/local first).
-- Partial unique index: one normalized phone per manager_id (Israeli mobiles 9+ digits).

CREATE OR REPLACE FUNCTION public.normalize_tenant_phone(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(
    regexp_replace(COALESCE(p, ''), '[^0-9]', '', 'g'),
    ''
  );
$$;

CREATE UNIQUE INDEX IF NOT EXISTS tenants_manager_phone_unique
ON public.tenants (manager_id, public.normalize_tenant_phone(phone))
WHERE public.normalize_tenant_phone(phone) IS NOT NULL
  AND length(public.normalize_tenant_phone(phone)) >= 9;