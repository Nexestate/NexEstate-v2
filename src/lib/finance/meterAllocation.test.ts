import { describe, expect, it } from 'vitest';
import { computeMeterShares, validateShareTotal } from './meterAllocation';

describe('meterAllocation', () => {
  const rows = [
    { unitId: 'a', tenantId: 't1', leaseId: 'l1', unitNumber: '1', areaSqm: 50 },
    { unitId: 'b', tenantId: 't2', leaseId: 'l2', unitNumber: '2', areaSqm: 150 },
  ];

  it('splits equally to 100%', () => {
    const out = computeMeterShares('equal', rows);
    expect(validateShareTotal(out)).toBeNull();
    expect(out.reduce((s, r) => s + r.sharePercent, 0)).toBe(100);
  });

  it('splits by area proportional to sqm', () => {
    const out = computeMeterShares('by_area', rows);
    expect(validateShareTotal(out)).toBeNull();
    expect(out.find((r) => r.unitId === 'a')!.sharePercent).toBe(25);
    expect(out.find((r) => r.unitId === 'b')!.sharePercent).toBe(75);
  });
});