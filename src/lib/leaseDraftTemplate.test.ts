import { describe, expect, it } from 'vitest';
import { buildLeaseDraftText } from './leaseDraftTemplate';
import type { Lease } from '../types/domain';

const lease = {
  id: 'l1',
  property_id: 'p1',
  property_title: 'בניין דוגמה',
  tenant_id: 't1',
  tenant_name: 'שוכר דוגמה',
  start_date: '2025-03-01',
  end_date: '2026-03-01',
  monthly_rent: 5000,
  include_vat: true,
  vat_rate: 18,
  is_active: true,
} as Lease;

describe('leaseDraftTemplate', () => {
  it('fills known lease fields and keeps VAT from the stored rate', () => {
    const text = buildLeaseDraftText(lease);
    expect(text).toContain('בניין דוגמה');
    expect(text).toContain('שוכר דוגמה');
    expect(text).toContain('18%');
    expect(text).toContain('אין במסמך זה חתימה');
  });

  it('builds renewal and annex drafts without rewriting the stored lease', () => {
    expect(buildLeaseDraftText(lease, 'renewal')).toContain('טיוטת הארכת חוזה');
    expect(buildLeaseDraftText(lease, 'annex')).toContain('טיוטת נספח לחוזה');
  });
});
