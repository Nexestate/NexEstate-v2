import { describe, expect, it } from 'vitest';
import {
  BAN_DURATION_OPTIONS,
  computeBanUntilIso,
  formatBanUntilLabel,
  INDEFINITE_BAN_UNTIL,
  isIndefiniteBanUntil,
} from './adminUsersService';
import { ROLE_LABELS } from '../roles';

describe('sprint E admin users helpers', () => {
  it('exposes indefinite ban sentinel', () => {
    expect(INDEFINITE_BAN_UNTIL.startsWith('9999')).toBe(true);
    expect(isIndefiniteBanUntil(INDEFINITE_BAN_UNTIL)).toBe(true);
    expect(formatBanUntilLabel(INDEFINITE_BAN_UNTIL)).toBe('ללא הגבלת זמן');
  });

  it('keeps Hebrew labels for assignable roles', () => {
    for (const role of ['admin', 'broker', 'buyer', 'owner', 'manager'] as const) {
      expect(ROLE_LABELS[role].length).toBeGreaterThan(0);
    }
  });

  it('computes preset ban durations from now without requiring unban', () => {
    const now = Date.parse('2026-12-17T12:00:00.000Z');
    expect(computeBanUntilIso('1', undefined, now)).toBe(
      new Date(now + 1 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('7', undefined, now)).toBe(
      new Date(now + 7 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('30', undefined, now)).toBe(
      new Date(now + 30 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('90', undefined, now)).toBe(
      new Date(now + 90 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('365', undefined, now)).toBe(
      new Date(now + 365 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('custom', 14, now)).toBe(
      new Date(now + 14 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('indefinite', undefined, now)).toBe(INDEFINITE_BAN_UNTIL);
  });

  it('exposes all approved ban duration options', () => {
    const values = BAN_DURATION_OPTIONS.map((o) => o.value);
    expect(values).toEqual(['1', '7', '30', '90', '365', 'custom', 'indefinite']);
  });
});
