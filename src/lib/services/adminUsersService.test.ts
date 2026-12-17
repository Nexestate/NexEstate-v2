import { describe, expect, it } from 'vitest';
import { INDEFINITE_BAN_UNTIL } from './adminUsersService';
import { ROLE_LABELS } from '../roles';

describe('sprint E admin users helpers', () => {
  it('exposes indefinite ban sentinel', () => {
    expect(INDEFINITE_BAN_UNTIL.startsWith('9999')).toBe(true);
  });

  it('keeps Hebrew labels for assignable roles', () => {
    for (const role of ['admin', 'broker', 'buyer', 'owner', 'manager'] as const) {
      expect(ROLE_LABELS[role].length).toBeGreaterThan(0);
    }
  });
});
