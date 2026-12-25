import { describe, expect, it } from 'vitest';
import { parseRegisterRoleParam } from './publishAd';
import { normalizeSignupMetadata } from './authErrors';

describe('parseRegisterRoleParam', () => {
  it('honors owner publish links', () => {
    expect(parseRegisterRoleParam('owner', 'publish')).toBe('owner');
    expect(parseRegisterRoleParam(null, 'publish')).toBe('owner');
  });

  it('rejects privileged roles from the URL', () => {
    expect(parseRegisterRoleParam('admin', null)).toBe('broker');
    expect(parseRegisterRoleParam('superadmin', null)).toBe('broker');
    expect(parseRegisterRoleParam('partner', null)).toBe('broker');
    for (const role of ['admin', 'superadmin', 'partner']) {
      expect(parseRegisterRoleParam(role, 'publish')).toBe('owner');
      expect(normalizeSignupMetadata('Test', role).role).toBe('buyer');
    }
  });
});
