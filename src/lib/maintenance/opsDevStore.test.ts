import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDevServiceRequest,
  listDevPortalDocumentsForTenants,
  listDevServiceRequestsForProperty,
  listDevServiceRequestsForTenantIds,
  resetOpsDevStoreForTests,
  transitionDevServiceRequestStatus,
} from './opsDevStore';

describe('opsDevStore isolation', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem(key: string) {
        return store[key] ?? null;
      },
      setItem(key: string, value: string) {
        store[key] = value;
      },
      removeItem(key: string) {
        delete store[key];
      },
    });
    resetOpsDevStoreForTests();
  });

  it('scopes property work orders — prop-3 vs prop-1', () => {
    const prop3 = listDevServiceRequestsForProperty('prop-3');
    const prop1 = listDevServiceRequestsForProperty('prop-1');
    expect(prop3.every((r) => r.property_id === 'prop-3')).toBe(true);
    expect(prop1.every((r) => r.property_id === 'prop-1')).toBe(true);
    expect(prop3.some((r) => r.id === 'wo-4')).toBe(false);
  });

  it('scopes tenant service requests between orgs', () => {
    const tenantA = listDevServiceRequestsForTenantIds(['tenant-dev-a']);
    const tenantB = listDevServiceRequestsForTenantIds(['tenant-dev-b']);
    expect(tenantA.every((r) => r.tenant_id === 'tenant-dev-a')).toBe(true);
    expect(tenantB.every((r) => r.tenant_id === 'tenant-dev-b')).toBe(true);
    expect(tenantA.some((r) => r.tenant_id === 'tenant-dev-b')).toBe(false);
  });

  it('scopes portal documents by tenant and org', () => {
    const docsA = listDevPortalDocumentsForTenants(['tenant-dev-a'], ['org-alpha']);
    const docsB = listDevPortalDocumentsForTenants(['tenant-dev-b'], ['org-beta']);
    expect(docsA.every((d) => d.tenant_id === 'tenant-dev-a' && d.org_id === 'org-alpha')).toBe(true);
    expect(docsB.every((d) => d.tenant_id === 'tenant-dev-b' && d.org_id === 'org-beta')).toBe(true);
    expect(listDevPortalDocumentsForTenants(['tenant-dev-a'], ['org-beta'])).toHaveLength(0);
  });

  it('creates and transitions status on dev store rows', () => {
    const row = createDevServiceRequest({
      userId: 'u-test',
      propertyId: 'prop-3',
      tenantId: 'tenant-dev-a',
      notes: 'בדיקת דלת',
      orgId: 'org-alpha',
      unitLabel: 'דירה 7',
    });
    expect(row.status).toBe('open');
    const updated = transitionDevServiceRequestStatus(row.id, 'scheduled');
    expect(updated.status).toBe('scheduled');
    expect(() => transitionDevServiceRequestStatus(row.id, 'done')).not.toThrow();
  });
});