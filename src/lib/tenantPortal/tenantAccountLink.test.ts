import { describe, expect, it } from 'vitest';
import { tenantCanViewHistoricalLeaseDocuments, tenantIdsForVerifiedAccount } from './tenantAccountLink';

describe('tenantAccountLink', () => {
  const rows = [
    { id: 't-a', email: 'shared@example.com', auth_user_id: null, full_name: 'דנה כהן' },
    { id: 't-b', email: 'shared@example.com', auth_user_id: null, full_name: 'דנה כהן' },
    { id: 't-c', email: 'other@example.com', auth_user_id: 'user-9', full_name: 'אחר' },
    { id: 't-d', email: 'linked@example.com', auth_user_id: 'user-1', full_name: 'מקושר' },
    { id: 't-e', email: 'linked@example.com', auth_user_id: null, full_name: 'מקושר' },
    { id: 't-f', email: 'dup@example.com', auth_user_id: null, full_name: 'אדם אחד' },
    { id: 't-g', email: 'dup@example.com', auth_user_id: null, full_name: 'אדם אחר' },
  ];

  it('returns every property row when the confirmed email belongs to one person', () => {
    expect(
      tenantIdsForVerifiedAccount({
        userId: 'user-2',
        confirmedEmail: 'Shared@Example.com',
        tenants: rows,
      }),
    ).toEqual(['t-a', 't-b']);
  });

  it('fails closed when the same email maps to different names', () => {
    expect(
      tenantIdsForVerifiedAccount({
        userId: 'user-4',
        confirmedEmail: 'dup@example.com',
        tenants: rows,
      }),
    ).toEqual([]);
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
