import { describe, expect, it } from 'vitest';
import {
  effectiveClosePrevious,
  hasActiveLeaseConflict,
  renewalLeaseIsActive,
  renewalStartIsFuture,
  validateRenewalDateRange,
} from './leaseRenewalPolicy';

describe('leaseRenewalPolicy', () => {
  it('detects future renewal start', () => {
    expect(renewalStartIsFuture('2026-02-01', '2026-01-15')).toBe(true);
    expect(renewalStartIsFuture('2026-01-10', '2026-01-15')).toBe(false);
  });

  it('does not close previous lease when renewal starts in the future', () => {
    expect(effectiveClosePrevious(true, '2026-02-01', '2026-01-15')).toBe(false);
    expect(effectiveClosePrevious(true, '2026-01-10', '2026-01-15')).toBe(true);
  });

  it('keeps future renewal inactive for income metrics', () => {
    expect(renewalLeaseIsActive('2026-02-01', '2026-01-15')).toBe(false);
    expect(renewalLeaseIsActive('2026-01-10', '2026-01-15')).toBe(true);
  });

  it('validates date range', () => {
    expect(validateRenewalDateRange('2026-01-01', '2025-12-31')).toMatch(/סיום/);
    expect(validateRenewalDateRange('2026-01-01', '2026-12-31')).toBeNull();
  });

  it('blocks second active lease on same unit', () => {
    const msg = hasActiveLeaseConflict(
      [
        { id: 'a', unit_id: 'u1', is_active: true },
        { id: 'b', unit_id: 'u2', is_active: true },
      ],
      'u1',
      [],
      true,
    );
    expect(msg).toBeTruthy();
  });
});