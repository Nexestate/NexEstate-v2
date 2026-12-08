import { describe, expect, it } from 'vitest';
import { filterLeasesByListFilter, filterSigningLinksPending } from './listFilterEngine';
import type { Lease, SigningLink } from '../types/domain';

const baseLease = (overrides: Partial<Lease>): Lease => ({
  id: 'l1',
  tenant_id: 't1',
  tenant_name: 'Test',
  property_id: 'p1',
  unit_id: 'u1',
  unit_number: '1',
  monthly_rent: 1000,
  start_date: '2020-01-01',
  end_date: '2030-01-01',
  is_active: true,
  ...overrides,
});

describe('listFilterEngine', () => {
  it('renewal filter matches leaseNeedsAttention window', () => {
    const soon = baseLease({ end_date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) });
    const ok = baseLease({ end_date: '2035-01-01' });
    const list = filterLeasesByListFilter([soon, ok], 'renewal');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(soon.id);
  });

  it('pending agreements include pending and sent', () => {
    const links: SigningLink[] = [
      { id: '1', status: 'pending', token: 'a', property_id: 'p' } as SigningLink,
      { id: '2', status: 'sent', token: 'b', property_id: 'p' } as SigningLink,
      { id: '3', status: 'signed', token: 'c', property_id: 'p' } as SigningLink,
    ];
    expect(filterSigningLinksPending(links)).toHaveLength(2);
  });
});