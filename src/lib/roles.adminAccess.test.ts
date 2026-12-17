import { describe, expect, it } from 'vitest';
import { canAccessRoute, getDashboardPath } from './roles';

describe('admin support route access', () => {
  it('allows only admin and superadmin into /admin/support', () => {
    expect(canAccessRoute('admin', '/admin/support')).toBe(true);
    expect(canAccessRoute('superadmin', '/admin/support')).toBe(true);
    expect(canAccessRoute('broker', '/admin/support')).toBe(false);
    expect(canAccessRoute('owner', '/admin/support')).toBe(false);
  });

  it('does not weaken post-login landing for non-admins', () => {
    expect(getDashboardPath('broker')).toBe('/broker');
    expect(getDashboardPath('admin')).toBe('/admin');
  });
});
