import { describe, expect, it } from 'vitest';
import {
  evaluateTenantPortalIdentity,
  leasePortalStatus,
  tenantPortalIdentityMessageHe,
} from './tenantIdentity';

describe('tenantIdentity', () => {
  it('fails closed when email is unverified', () => {
    const result = evaluateTenantPortalIdentity({
      sessionUserId: 'u1',
      sessionEmail: 'dana@example.com',
      emailConfirmedAt: null,
      profileEmail: 'dana@example.com',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('unverified_email');
  });

  it('fails closed when profile email diverges after a change', () => {
    const result = evaluateTenantPortalIdentity({
      sessionUserId: 'u1',
      sessionEmail: 'new@example.com',
      emailConfirmedAt: '2026-01-01T00:00:00Z',
      profileEmail: 'old@example.com',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('email_mismatch');
  });

  it('accepts a confirmed matching session', () => {
    const result = evaluateTenantPortalIdentity({
      sessionUserId: 'u1',
      sessionEmail: 'Dana@Example.com',
      emailConfirmedAt: '2026-01-01T00:00:00Z',
      profileEmail: 'dana@example.com',
    });
    expect(result).toEqual({ ok: true, email: 'dana@example.com', userId: 'u1' });
  });

  it('marks ended leases without granting extra access', () => {
    expect(leasePortalStatus('2020-01-01', new Date('2026-12-18'))).toBe('ended');
    expect(leasePortalStatus('2027-01-01', new Date('2026-12-18'))).toBe('active');
  });

  it('returns a human unverified-email message', () => {
    expect(tenantPortalIdentityMessageHe('unverified_email')).toContain('לאמת');
  });
});
