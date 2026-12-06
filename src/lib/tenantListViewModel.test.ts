import { describe, expect, it } from 'vitest';
import type { Lease, Tenant } from '../types/domain';
import {
  buildTenantListRows,
  matchesTenantListFilter,
  sortTenantListRows,
  tenantLifecycle,
} from './tenantListViewModel';

const tenant = (id: string, name: string, status: Tenant['status'] = 'active'): Tenant => ({
  id,
  full_name: name,
  status,
});

const lease = (
  id: string,
  tenantId: string,
  rent: number,
  endDate: string,
  active = true,
): Lease => ({
  id,
  property_id: 'p1',
  tenant_id: tenantId,
  tenant_name: 'T',
  start_date: '2025-01-01',
  end_date: endDate,
  monthly_rent: rent,
  is_active: active,
  include_vat: false,
});

describe('tenantListViewModel', () => {
  it('sums displayed rent for multiple active leases', () => {
    const t = tenant('t1', 'אבי');
    const rows = buildTenantListRows(
      [t],
      [
        lease('l1', 't1', 1000, '2027-01-01'),
        lease('l2', 't1', 500, '2027-06-01'),
      ],
      true,
    );
    expect(rows[0].monthlyRentDisplay).toBe(1500);
    expect(rows[0].activeLeaseCount).toBe(2);
  });

  it('filters ending-soon lifecycle', () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 14);
    const end = soon.toISOString().slice(0, 10);
    const row = {
      tenant: tenant('t1', 'x'),
      activeLeases: [lease('l1', 't1', 100, end)],
      activeLeaseCount: 1,
      monthlyRentDisplay: 100,
      nearestEndDate: end,
      endingSoon: true,
      lifecycle: tenantLifecycle(tenant('t1', 'x'), [lease('l1', 't1', 100, end)]),
    };
    expect(matchesTenantListFilter(row, 'ending')).toBe(true);
    expect(matchesTenantListFilter(row, 'no_lease')).toBe(false);
  });

  it('sorts by rent descending', () => {
    const rows = buildTenantListRows(
      [tenant('a', 'א'), tenant('b', 'ב')],
      [lease('l1', 'a', 100, '2027-01-01'), lease('l2', 'b', 500, '2027-01-01')],
      true,
    );
    const sorted = sortTenantListRows(rows, 'rent', true);
    expect(sorted[0].tenant.id).toBe('b');
  });
});