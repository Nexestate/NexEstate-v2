-- READ-ONLY dry run template — replace placeholders before running on staging clone.
-- Do NOT run on production without owner approval. No DELETE/MERGE in this file.

-- :DUPLICATE_PHONE_NORMALIZED := '<normalized-phone-placeholder>'
-- :CANONICAL_TENANT_ID := '<uuid-canonical>'
-- :ORPHAN_TENANT_IDS := ARRAY['<uuid-1>', '<uuid-2>']::uuid[]

SELECT 'leases' AS rel, count(*) AS cnt
FROM leases WHERE tenant_id = ANY(:ORPHAN_TENANT_IDS::uuid[])
UNION ALL
SELECT 'lease_payments', count(*) FROM lease_payments p
  JOIN leases l ON l.id = p.lease_id WHERE l.tenant_id = ANY(:ORPHAN_TENANT_IDS::uuid[])
UNION ALL
SELECT 'tasks_notes', count(*) FROM tasks t
  WHERE t.description ILIKE '%' || :CANONICAL_TENANT_ID || '%';

SELECT l.id, l.is_active, l.property_id, l.unit_id
FROM leases l WHERE l.tenant_id = :CANONICAL_TENANT_ID;