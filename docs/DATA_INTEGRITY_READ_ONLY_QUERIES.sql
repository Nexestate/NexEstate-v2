-- NexEstate — READ-ONLY owner queries (ynpdtbgmbunntckqmcaf)
-- Run in Supabase SQL Editor with read-only role or as superuser for audit only.
-- Do not UPDATE/DELETE in production without a approved migration plan.

-- 1) Duplicate tenants (same normalized phone or email)
SELECT lower(trim(phone)) AS phone_key, count(*) AS cnt, array_agg(id) AS tenant_ids
FROM tenants
WHERE phone IS NOT NULL AND trim(phone) <> ''
GROUP BY 1
HAVING count(*) > 1
ORDER BY cnt DESC
LIMIT 50;

-- 2) Duplicate properties (same broker + normalized address)
SELECT broker_id, lower(trim(address)) AS addr_key, city, count(*) AS cnt, array_agg(id) AS property_ids
FROM properties
GROUP BY 1, 2, 3
HAVING count(*) > 1
ORDER BY cnt DESC
LIMIT 50;

-- 3) Active leases past end_date
SELECT l.id, l.property_id, l.tenant_id, l.end_date, l.is_active
FROM leases l
WHERE l.is_active = true AND l.end_date < current_date
ORDER BY l.end_date
LIMIT 100;

-- 4) Rent basis inconsistency (leases vs units snapshot) — sample
SELECT l.id, l.monthly_rent AS lease_rent, u.monthly_rent AS unit_rent
FROM leases l
JOIN property_units u ON u.id = l.unit_id
WHERE l.is_active = true AND l.monthly_rent IS DISTINCT FROM u.monthly_rent
LIMIT 100;

-- 5) Profiles with elevated roles (audit)
SELECT id, email, role, created_at
FROM profiles
WHERE role IN ('admin', 'superadmin')
ORDER BY created_at;