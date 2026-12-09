import { describe, expect, it } from 'vitest';
import type { Lease, Tenant } from '../types/domain';
import { buildLocalTenantCardSnapshot, buildTenantCardPrintHtml } from './tenantCardSnapshot';

const tenant: Tenant = {
  id: 't1',
  full_name: 'דנה <script>alert(1)</script>',
  tenant_type: 'sole_proprietor',
  status: 'active',
  phone: '0501234567',
  email: 'dana@example.com',
  id_number: '000000018',
  notes: 'פנימי',
};

const leases = [
  { id: 'l1', property_id: 'p1', start_date: '2026-01-01', end_date: '2026-12-31', monthly_rent: 4000, is_active: true, unit_number: '3' },
] as Lease[];

describe('tenantCardSnapshot', () => {
  it('includes only selected sections', () => {
    const s = buildLocalTenantCardSnapshot({ tenant, leases, propertyTitles: { p1: 'בניין' }, sections: ['profile', 'units'] });
    expect(s.profile).toBeDefined();
    expect(s.units).toEqual([{ property: 'בניין', address: null, city: null, unit: '3' }]);
    expect(s.contact).toBeUndefined();
    expect(s.notes).toBeUndefined();
    expect(s.financial_summary).toBeUndefined();
  });

  it('never includes ID number and escapes HTML in print output', () => {
    const s = buildLocalTenantCardSnapshot({
      tenant,
      leases,
      propertyTitles: {},
      sections: ['profile', 'contact', 'units', 'leases_summary', 'financial_summary', 'notes'],
    });
    const html = buildTenantCardPrintHtml(s);
    expect(JSON.stringify(s)).not.toContain('000000018');
    expect(html).not.toContain('000000018');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('אינו מסמך רשמי');
  });
});
