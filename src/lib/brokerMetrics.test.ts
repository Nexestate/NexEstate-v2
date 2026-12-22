import { describe, expect, it } from 'vitest';
import {
  activeTenantMetric,
  countUniqueTenantsWithActiveLease,
  leasesEndingInFuture,
  leasesExpiredStillActive,
  leasesForDashboardAttention,
  leasesRequiringAttention,
  leaseTermVisual,
} from './brokerMetrics';
import type { Lease, Tenant } from '../types/domain';

const lease = (partial: Partial<Lease>): Lease =>
  ({
    id: 'l1',
    tenant_id: 't1',
    property_id: 'p1',
    is_active: true,
    monthly_rent: 1000,
    start_date: '2025-01-01',
    end_date: '2027-01-01',
    tenant_name: 'Test',
    ...partial,
  }) as Lease;

describe('brokerMetrics', () => {
  it('counts unique tenants with active lease only', () => {
    const leases = [
      lease({ tenant_id: 't1' }),
      lease({ id: 'l2', tenant_id: 't1' }),
      lease({ id: 'l3', tenant_id: 't2' }),
    ];
    expect(countUniqueTenantsWithActiveLease(leases, 'p1')).toBe(2);
  });

  it('leasesRequiringAttention includes expired within window', () => {
    const past = new Date();
    past.setDate(past.getDate() - 30);
    const end = past.toISOString().slice(0, 10);
    const leases = [lease({ end_date: end })];
    expect(leasesRequiringAttention(leases).length).toBe(1);
    expect(leasesEndingInFuture(leases, 90).length).toBe(0);
  });

  it('activeTenantMetric detects mismatch', () => {
    const tenants = [
      { id: 't1', status: 'active', property_id: 'p1' },
      { id: 't2', status: 'active', property_id: 'p1' },
    ] as Tenant[];
    const leases = [lease({ tenant_id: 't1' })];
    const m = activeTenantMetric(tenants, leases, 'p1');
    expect(m.withActiveLease).toBe(1);
    expect(m.recordsActiveOrEnding).toBe(2);
    expect(m.mismatch).toBe(true);
  });

  it('leaseTermVisual marks expired active lease', () => {
    expect(leaseTermVisual({ is_active: true, end_date: '2020-01-01' })).toBe('expired_open');
  });

  it('dashboard attention includes expired leases older than 90 days and does not cap the count', () => {
    const old = new Date();
    old.setDate(old.getDate() - 120);
    const recent = new Date();
    recent.setDate(recent.getDate() - 10);
    const soon = new Date();
    soon.setDate(soon.getDate() + 20);
    const leases = [
      lease({ id: 'old', end_date: old.toISOString().slice(0, 10) }),
      lease({ id: 'recent', end_date: recent.toISOString().slice(0, 10) }),
      lease({ id: 'soon', end_date: soon.toISOString().slice(0, 10) }),
      ...Array.from({ length: 9 }, (_, i) =>
        lease({ id: `extra-${i}`, end_date: soon.toISOString().slice(0, 10) }),
      ),
    ];
    expect(leasesExpiredStillActive(leases).map((l) => l.id).sort()).toEqual(['old', 'recent']);
    expect(leasesRequiringAttention(leases).some((l) => l.id === 'old')).toBe(false);
    expect(leasesForDashboardAttention(leases).length).toBe(12);
  });
});