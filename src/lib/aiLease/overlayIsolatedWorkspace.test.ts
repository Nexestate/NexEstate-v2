import { describe, expect, it } from 'vitest';
import { overlayIsolatedPropertyWorkspace } from './overlayIsolatedWorkspace';
import type { IsolatedBusinessState } from './isolatedAtomicSave';
import type { Lease, PropertyWithUnits, Tenant } from '../../types/domain';

const property = {
  id: 'prop-1',
  title: 'בניין לדוגמה',
  units: [
    {
      id: 'unit-prop-1-1',
      property_id: 'prop-1',
      unit_number: '1',
      unit_status: 'occupied',
      tenant_id: 'tenant-1',
      tenant_name: 'שוכר קודם',
      monthly_rent: 12500,
      lease_id: 'lease-1',
    },
  ],
  totalUnits: 1,
  occupiedUnits: 1,
  monthlyIncome: 12500,
} as PropertyWithUnits;

const tenants: Tenant[] = [{ id: 'tenant-1', full_name: 'שוכר קודם', status: 'active', property_id: 'prop-1' }];
const leases: Lease[] = [
  {
    id: 'lease-1',
    property_id: 'prop-1',
    tenant_id: 'tenant-1',
    tenant_name: 'שוכר קודם',
    start_date: '2024-01-01',
    end_date: '2026-12-31',
    monthly_rent: 12500,
    is_active: true,
    unit_id: 'unit-prop-1-1',
  },
];

const state: IsolatedBusinessState = {
  tenants: [
    { id: 'tenant-1', display_name: 'שוכר קודם' },
    { id: 'tenant-2', display_name: 'שוכר חדש' },
  ],
  units: [
    {
      id: 'unit-prop-1-1',
      unit_number: '1',
      tenant_id: 'tenant-2',
      monthly_rent: 18500,
      unit_status: 'occupied',
      property_id: 'prop-1',
      catalog_unit_id: 'unit-prop-1-1',
    },
  ],
  leases: [
    {
      id: 'lease-1',
      tenant_id: 'tenant-1',
      unit_id: 'unit-prop-1-1',
      start_date: '2024-01-01',
      end_date: '2025-02-28',
      monthly_rent: 12500,
      status: 'ended',
      version: 2,
      property_id: 'prop-1',
      catalogLeaseId: 'lease-1',
    },
    {
      id: 'iso-lease-2',
      tenant_id: 'tenant-2',
      unit_id: 'unit-prop-1-1',
      start_date: '2025-03-01',
      end_date: '2028-02-29',
      monthly_rent: 18500,
      include_vat: true,
      vat_rate: 18,
      status: 'active',
      version: 1,
      property_id: 'prop-1',
      catalogPropertyId: 'prop-1',
      catalogUnitId: 'unit-prop-1-1',
      catalogTenantId: 'tenant-2',
    },
  ],
  history: [],
  appliedKeys: [],
};

describe('isolated workspace overlay', () => {
  it('keeps a future or cancelled renewal separate from its current lease', () => {
    for (const status of ['future', 'cancelled'] as const) {
      const renewal = { ...state.leases[1], catalogLeaseId: 'lease-1', start_date: '2035-01-01', status };
      const result = overlayIsolatedPropertyWorkspace({ property, tenants, leases, state: { ...state, leases: [renewal] } });
      expect(result.leases.find((row) => row.id === 'lease-1')?.is_active).toBe(true);
      const next = result.leases.find((row) => row.id === renewal.id);
      expect(next?.is_active).toBe(false);
      expect(Boolean(next?.terminated_date)).toBe(status === 'cancelled');
    }
  });
  it('shows the replacement occupancy and keeps the previous lease', () => {
    const overlaid = overlayIsolatedPropertyWorkspace({ property, tenants, leases, state });
    expect(overlaid.property.units[0]?.tenant_name).toBe('שוכר חדש');
    expect(overlaid.property.units[0]?.monthly_rent).toBe(18500);
    expect(overlaid.leases.find((row) => row.id === 'lease-1')?.is_active).toBe(false);
    expect(overlaid.leases.find((row) => row.id === 'iso-lease-2')?.tenant_name).toBe('שוכר חדש');
    expect(overlaid.leases.find((row) => row.id === 'iso-lease-2')?.vat_rate).toBe(18);
    expect(overlaid.leases.find((row) => row.id === 'lease-1')?.end_date).toBe('2025-02-28');
    expect(overlaid.tenants.some((row) => row.id === 'tenant-1')).toBe(true);
    expect(overlaid.tenants.some((row) => row.id === 'tenant-2')).toBe(true);
  });
});
