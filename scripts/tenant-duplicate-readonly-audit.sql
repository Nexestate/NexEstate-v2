-- NexEstate READ-ONLY duplicate tenant audit (staging or production via read-only role).
-- Target project: ynpdtbgmbunntckqmcaf — run only with read-only credentials.

-- 1) Same normalized phone
WITH norm AS (
  SELECT
    id,
    created_at,
    left(full_name, 2) || '…' AS name_hint,
    regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') AS phone_digits,
    CASE WHEN email IS NOT NULL THEN lower(trim(email)) END AS email_norm,
    id_number,
    company_number,
    manager_id,
    broker_id
  FROM public.tenants
),
phone_dupes AS (
  SELECT phone_digits, count(*) AS cnt, array_agg(id ORDER BY created_at) AS tenant_ids
  FROM norm
  WHERE length(phone_digits) >= 9
  GROUP BY phone_digits
  HAVING count(*) > 1
)
SELECT 'phone' AS match_type, phone_digits AS key, cnt, tenant_ids FROM phone_dupes;

-- 2) Same email (run separately in SQL editor)
-- SELECT lower(trim(email)), count(*), array_agg(id ORDER BY created_at)
-- FROM public.tenants WHERE email IS NOT NULL AND trim(email) <> ''
-- GROUP BY 1 HAVING count(*) > 1;

-- 3) Per-tenant rollups (leases, payments count)
-- SELECT t.id, (SELECT count(*) FROM leases l WHERE l.tenant_id = t.id) AS lease_cnt,
--        (SELECT count(*) FROM payments p JOIN leases l ON l.id = p.lease_id WHERE l.tenant_id = t.id) AS payment_cnt
-- FROM public.tenants t WHERE t.id = ANY(:tenant_ids);