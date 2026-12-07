import { describe, expect, it } from 'vitest';
import { suggestedRenewalDates } from './leaseRenewal';

describe('suggestedRenewalDates', () => {
  it('starts day after previous end and runs 12 months', () => {
    const { start_date, end_date } = suggestedRenewalDates('2025-12-31');
    expect(start_date).toBe('2026-01-01');
    expect(end_date).toBe('2026-12-31');
  });
});