-- LOCAL SYNTHETIC ONLY — duplicate tenant merge impact dry run (ROLLBACK).
BEGIN;

INSERT INTO profiles (id, email, full_name, role)
VALUES ('b1000001-0001-4000-8000-000000000001', 'mgr@test.local', 'Mgr', 'broker')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenants (id, manager_id, full_name, phone)
VALUES
  ('t1000001-0001-4000-8000-000000000001', 'b1000001-0001-4000-8000-000000000001', 'Dup A', '050-000-0001'),
  ('t1000002-0002-4000-8000-000000000002', 'b1000001-0001-4000-8000-000000000001', 'Dup B', '050-000-0001'),
  ('t1000003-0003-4000-8000-000000000003', 'b1000001-0001-4000-8000-000000000001', 'Canonical', '050-000-0001')
ON CONFLICT (id) DO NOTHING;

SELECT 'before' AS phase, id::text, (SELECT count(*) FROM leases WHERE tenant_id = tenants.id) AS leases
FROM tenants WHERE phone = '050-000-0001' ORDER BY id;

-- Proposed merge: orphans -> canonical (NOT executed — counts only)
SELECT count(*) AS orphan_rows
FROM tenants
WHERE phone = '050-000-0001' AND id <> 't1000003-0003-4000-8000-000000000003';

ROLLBACK;