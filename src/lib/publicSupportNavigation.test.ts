import { describe, expect, it } from 'vitest';
import type { Profile } from '../types';
import {
  anonymousPersonalSupportLoginPath,
  loginPathWithNext,
  resolvePublicSupportPath,
  supportPathForRole,
} from './publicSupportNavigation';

const profile = (role: Profile['role']): Profile =>
  ({
    id: '1',
    email: 'a@b.co',
    full_name: 'טסט',
    phone: null,
    role,
    company: null,
    license_number: null,
  }) as Profile;

describe('publicSupportNavigation', () => {
  it('keeps anonymous visitors on the public help center', () => {
    expect(resolvePublicSupportPath(null)).toBe('/help#personal-support');
    expect(resolvePublicSupportPath(undefined)).toBe('/help#personal-support');
  });

  it('routes authenticated users to role support surfaces', () => {
    expect(resolvePublicSupportPath(profile('broker'))).toBe('/broker/settings?tab=support');
    expect(resolvePublicSupportPath(profile('buyer'))).toBe('/buyer/settings?tab=support');
    expect(resolvePublicSupportPath(profile('admin'))).toBe('/admin/support');
    expect(supportPathForRole('superadmin')).toBe('/admin/support');
  });

  it('preserves intended support destination after login', () => {
    expect(anonymousPersonalSupportLoginPath('broker')).toBe(
      loginPathWithNext('/broker/settings?tab=support'),
    );
    expect(anonymousPersonalSupportLoginPath('buyer')).toContain(
      encodeURIComponent('/buyer/settings?tab=support'),
    );
  });
});
