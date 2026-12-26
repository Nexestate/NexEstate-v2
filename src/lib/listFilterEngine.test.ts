import { describe, expect, it } from 'vitest';
import {
  countLeadsByScope,
  filterLeadsByScope,
  filterLeasesByListFilter,
  filterSigningLinksPending,
  filterTasksByStatus,
} from './listFilterEngine';
import type { Lead, Lease, SigningLink, Task } from '../types/domain';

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
  it('ending filter excludes expired active leases', () => {
    const expired = baseLease({ id: 'expired', end_date: '2020-01-01' });
    const soon = baseLease({ id: 'soon', end_date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) });
    const list = filterLeasesByListFilter([expired, soon], 'ending');
    expect(list.map((l) => l.id)).toEqual(['soon']);
  });

  it('future filter keeps unterminated leases whose start is after today', () => {
    const future = baseLease({
      id: 'future',
      is_active: false,
      start_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
    });
    const cancelled = baseLease({
      id: 'cancelled',
      is_active: false,
      start_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      terminated_date: '2026-12-01',
    });
    const list = filterLeasesByListFilter([future, cancelled], 'future');
    expect(list.map((l) => l.id)).toEqual(['future']);
    expect(filterLeasesByListFilter([future, cancelled], 'ended')).toEqual([cancelled]);
    expect(filterLeasesByListFilter([{ ...future, is_active: true }], 'active')).toEqual([]);
  });

  it('renewal filter matches leaseNeedsAttention window', () => {
    const soon = baseLease({ end_date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) });
    const ok = baseLease({ end_date: '2035-01-01' });
    const list = filterLeasesByListFilter([soon, ok], 'renewal');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(soon.id);
  });

  it('active leads exclude won and lost', () => {
    const leads: Lead[] = [
      { id: '1', status: 'new', full_name: 'A', phone: '1' } as Lead,
      { id: '2', status: 'won', full_name: 'B', phone: '2' } as Lead,
      { id: '3', status: 'contacted', full_name: 'C', phone: '3' } as Lead,
    ];
    expect(filterLeadsByScope(leads, 'active')).toHaveLength(2);
    expect(countLeadsByScope(leads, 'qualified')).toBe(0);
  });

  it('not_done tasks include open and in_progress', () => {
    const tasks: Task[] = [
      { id: '1', status: 'open', title: 'a' } as Task,
      { id: '2', status: 'done', title: 'b' } as Task,
      { id: '3', status: 'in_progress', title: 'c' } as Task,
    ];
    expect(filterTasksByStatus(tasks, 'not_done')).toHaveLength(2);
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
