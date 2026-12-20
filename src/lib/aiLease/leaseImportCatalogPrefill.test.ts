import { describe, expect, it } from 'vitest';
import {
  buildCatalogPrefillSlice,
  catalogSystemValueForField,
  catalogTenantHintValues,
} from './leaseImportCatalogPrefill';
import type { AiLeaseMatchCatalog } from './liveMatchCatalog';

const catalog: AiLeaseMatchCatalog = {
  properties: [
    { id: 'p1', title: 'מתחם המתכת', address: 'רחוב המתכת 34', city: 'כרמיאל' },
  ],
  units: [{ id: 'u1', property_id: 'p1', label: 'קומה 2', unit_number: '2', floor: 2, area_sqm: 190 }],
  tenants: [
    {
      id: 't1',
      property_id: 'p1',
      full_name: 'יוסי כהן',
      company_name: 'ד.ט. אמרטק אלקטרוניקה בע״מ',
      company_number: '516136066',
      phone: '050-1112233',
      email: 'office@example.com',
    },
  ],
  leases: [
    {
      id: 'l1',
      property_id: 'p1',
      unit_id: 'u1',
      tenant_id: 't1',
      label: 'חוזה פעיל',
      start_date: '2021-07-01',
      end_date: '2026-06-30',
      monthly_rent: 4180,
      deposit: 10000,
      include_vat: false,
      vat_rate: 0.17,
    },
  ],
};

describe('leaseImportCatalogPrefill', () => {
  it('maps tenant unit and lease fields without overwriting document semantics', () => {
    const refs = {
      property_id: 'p1',
      unit_id: 'u1',
      tenant_id: 't1',
      lease_id: 'l1',
      property_label: 'מתחם',
      unit_label: 'קומה 2',
      tenant_label: 'אמרטק',
      lease_label: 'חוזה פעיל',
    };
    const slice = buildCatalogPrefillSlice(catalog, refs);
    const tenantHints = catalogTenantHintValues(slice);
    expect(tenantHints.company_number).toBe('516136066');
    expect(tenantHints.phone).toBe('050-1112233');
    expect(catalogSystemValueForField('floor', slice)).toBe('2');
    expect(catalogSystemValueForField('net_area_sqm', slice)).toBe('190');
    expect(catalogSystemValueForField('monthly_rent', slice)).toBe('4180');
    expect(catalogSystemValueForField('start_date', slice)).toBe('2021-07-01');
  });
});