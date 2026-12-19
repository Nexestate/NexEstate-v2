import { describe, expect, it } from 'vitest';
import { canActivateFutureTerms, resolveEffectiveLeaseTerms } from './leaseEffectiveDating';

describe('resolveEffectiveLeaseTerms', () => {
  it('keeps current terms until a future annex date', () => {
    const result = resolveEffectiveLeaseTerms(
      [
        {
          id: 'orig',
          effectiveFrom: '2026-01-01',
          monthlyRent: 10000,
          source: 'original',
          approved: true,
        },
        {
          id: 'annex',
          effectiveFrom: '2027-01-01',
          monthlyRent: 11000,
          source: 'annex',
          approved: true,
        },
      ],
      '2026-12-19',
    );
    expect(result.current?.id).toBe('orig');
    expect(result.future.map((row) => row.id)).toEqual(['annex']);
    expect(result.historical).toHaveLength(0);
  });

  it('requires a human decision when two approved versions share a date', () => {
    const result = resolveEffectiveLeaseTerms(
      [
        { id: 'a', effectiveFrom: '2026-06-01', source: 'annex', approved: true },
        { id: 'b', effectiveFrom: '2026-06-01', source: 'annex', approved: true },
      ],
      '2026-12-19',
    );
    expect(result.conflicts.length).toBeGreaterThan(0);
  });
});

describe('canActivateFutureTerms', () => {
  it('blocks unapproved and unacknowledged retroactive dates', () => {
    expect(
      canActivateFutureTerms({ effectiveFrom: '2027-01-01', humanApproved: false, today: '2026-12-19' }).ok,
    ).toBe(false);
    expect(
      canActivateFutureTerms({ effectiveFrom: '2026-01-01', humanApproved: true, today: '2026-12-19' }).ok,
    ).toBe(false);
    expect(
      canActivateFutureTerms({
        effectiveFrom: '2026-01-01',
        humanApproved: true,
        retroactiveAcknowledged: true,
        today: '2026-12-19',
      }).ok,
    ).toBe(true);
  });
});
