import { describe, expect, it } from 'vitest';
import { chronologicalLeases, historyMatchesScope, listRentalHistory } from './rentalHistory';
import type { IsolatedBusinessState } from './isolatedAtomicSave';

const state: IsolatedBusinessState = {
  tenants: [
    { id: 'tenant-1', display_name: 'שוכר קודם' },
    { id: 'tenant-2', display_name: 'שוכר חדש' },
  ],
  units: [{ id: 'unit-1', unit_number: '1', tenant_id: 'tenant-1', property_id: 'prop-1' }],
  leases: [
    {
      id: 'lease-1',
      tenant_id: 'tenant-1',
      unit_id: 'unit-1',
      start_date: '2024-01-01',
      end_date: '2026-12-31',
      monthly_rent: 12500,
      status: 'ended',
      version: 2,
      property_id: 'prop-1',
      catalogLeaseId: 'lease-1',
    },
    {
      id: 'iso-lease-2',
      tenant_id: 'tenant-2',
      unit_id: 'unit-1',
      start_date: '2025-03-01',
      end_date: '2028-02-29',
      monthly_rent: 18500,
      status: 'active',
      version: 1,
      property_id: 'prop-1',
    },
  ],
  history: [
    {
      at: 1,
      idempotencyKey: 'replace-1',
      operation: 'tenant_replacement',
      tenantId: 'tenant-2',
      unitId: 'unit-1',
      leaseId: 'iso-lease-2',
      documentRef: 'doc-1',
      previousTenantId: 'tenant-1',
      previousLeaseId: 'lease-1',
      propertyId: 'prop-1',
    },
  ],
  appliedKeys: ['replace-1'],
};

describe('rental history scopes', () => {
  it('lists previous and current leases for a unit even if the unit card still shows the prior tenant', () => {
    const rows = chronologicalLeases(state, { unitId: 'unit-1', propertyId: 'prop-1' }, '2026-12-23');
    expect(rows.map((row) => row.id)).toEqual(['lease-1', 'iso-lease-2']);
    expect(rows.map((row) => row.timeline)).toEqual(['previous', 'current']);
  });

  it('matches replacement history on the previous tenant, new tenant, unit and lease', () => {
    expect(historyMatchesScope(state.history[0]!, { tenantId: 'tenant-1' })).toBe(true);
    expect(historyMatchesScope(state.history[0]!, { tenantId: 'tenant-2' })).toBe(true);
    expect(listRentalHistory(state, { leaseId: 'lease-1' })).toHaveLength(1);
    expect(listRentalHistory(state, { propertyId: 'prop-1' })).toHaveLength(1);
  });

  it('keeps unit history scoped to that unit even when a property id is also provided', () => {
    const otherUnitEvent = {
      ...state.history[0]!,
      idempotencyKey: 'replace-2',
      unitId: 'unit-2',
      leaseId: 'iso-lease-9',
    };
    const mixed: IsolatedBusinessState = {
      ...state,
      history: [...state.history, otherUnitEvent],
    };
    expect(listRentalHistory(mixed, { unitId: 'unit-1', propertyId: 'prop-1' }).map((row) => row.idempotencyKey)).toEqual([
      'replace-1',
    ]);
  });
});
