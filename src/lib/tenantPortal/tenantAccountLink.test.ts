import { describe, expect, it } from 'vitest';
import { tenantCanViewHistoricalLeaseDocuments, tenantIdsForVerifiedAccount } from './tenantAccountLink';

describe('tenantAccountLink', () => {
  const rows = [
    { id: 't-a', email: 'shared@example.com', auth_user_id: null },
    { id: 't-b', email: 'shared@example.com', auth_user_id: null },
    { id: 't-c', email: 'other@example.com', auth_user_id: 'user-9' },
    { id: 't-d', email: 'linked@example.com', auth_user_id: 'user-1' },
    { id: 't-e', email: 'linked@example.com', auth_user_id: null },
  ];

  it('returns every property row for a duplicate confirmed email', () => {
    expect(
      tenantIdsForVerifiedAccount({
        userId: 'user-2',
        confirmedEmail: 'Shared@Example.com',
        tenants: rows,
      }),
    ).toEqual(['t-a', 't-b']);
  });

  it('prefers auth_user_id over email after a secure link', () => {
    expect(
      tenantIdsForVerifiedAccount({
        userId: 'user-1',
        confirmedEmail: 'linked@example.com',
        tenants: rows,
      }),
    ).toEqual(['t-d']);
  });

  it('does not match a tenant already linked to another account', () => {
    expect(
      tenantIdsForVerifiedAccount({
        userId: 'user-3',
        confirmedEmail: 'other@example.com',
        tenants: rows,
      }),
    ).toEqual([]);
  });

  it('keeps historical documents visible to the same tenant after lease end', () => {
    expect(
      tenantCanViewHistoricalLeaseDocuments({
        leaseEnded: true,
        tenantIds: ['t-a'],
        documentTenantId: 't-a',
      }),
    ).toBe(true);
    expect(
      tenantCanViewHistoricalLeaseDocuments({
        leaseEnded: true,
        tenantIds: ['t-a'],
        documentTenantId: 't-b',
      }),
    ).toBe(false);
  });
});
