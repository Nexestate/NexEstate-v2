import { describe, expect, it } from 'vitest';
import {
  filterRowsByTenantIds,
  normalizeTenantEmail,
  serviceRequestVisibleToTenantViewer,
  tenantIdsForProfileEmail,
} from './tenantIsolation';

describe('tenantIsolation', () => {
  const tenants = [
    { id: 't-1', email: ' Dana@Example.com ' },
    { id: 't-2', email: 'other@example.com' },
  ];

  it('normalizes email for comparison', () => {
    expect(normalizeTenantEmail('  Foo@BAR.com ')).toBe('foo@bar.com');
    expect(tenantIdsForProfileEmail('dana@example.com', tenants)).toEqual(['t-1']);
  });

  it('filters rows to allowed tenant ids only', () => {
    const allowed = new Set(['t-1']);
    const rows = [
      { id: 'a', tenant_id: 't-1' },
      { id: 'b', tenant_id: 't-2' },
      { id: 'c', tenant_id: null },
    ];
    expect(filterRowsByTenantIds(rows, allowed, (r) => r.tenant_id)).toEqual([{ id: 'a', tenant_id: 't-1' }]);
  });

  it('serviceRequestVisibleToTenantViewer respects tenant scope', () => {
    const allowed = new Set(['t-1']);
    expect(
      serviceRequestVisibleToTenantViewer(
        { tenant_id: 't-1', created_by: 'user-a' },
        { allowedTenantIds: allowed, viewerUserId: 'user-a' },
      ),
    ).toBe(true);
    expect(
      serviceRequestVisibleToTenantViewer(
        { tenant_id: 't-2', created_by: 'user-a' },
        { allowedTenantIds: allowed, viewerUserId: 'user-a' },
      ),
    ).toBe(false);
  });
});