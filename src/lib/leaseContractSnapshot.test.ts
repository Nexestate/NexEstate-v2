import { describe, expect, it } from 'vitest';
import { buildLeaseContractSnapshot } from './leaseContractSnapshot';
import type { Lease } from '../types/domain';

const base: Lease = {
  id: 'l1',
  property_id: 'p1',
  tenant_id: 't1',
  tenant_name: 'אמרטק',
  start_date: '2025-01-01',
  end_date: '2025-12-31',
  monthly_rent: 10000,
  is_active: false,
};

describe('buildLeaseContractSnapshot', () => {
  it('computes history percents from stored leases only', () => {
    const snapshot = buildLeaseContractSnapshot(
      [
        base,
        {
          ...base,
          id: 'l2',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          monthly_rent: 11000,
          is_active: true,
        },
      ],
      { areaSqm: 100, today: '2026-06-01' },
    );
    expect(snapshot.originalRent).toBe(10000);
    expect(snapshot.currentRent).toBe(11000);
    expect(snapshot.history[1]?.changeVsPreviousPercent).toBeCloseTo(10, 4);
    expect(snapshot.perSqm).toBe(110);
    expect(snapshot.nextSixMonthsContractIncome).toBeGreaterThan(0);
    expect(snapshot.honestyHe).toContain('הכנסה חוזית');
  });
});
