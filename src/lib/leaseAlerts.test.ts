import { describe, expect, it } from 'vitest';
import { buildLeaseAlerts } from './leaseAlerts';
import type { Lease, Payment } from '../types/domain';

const lease: Lease = {
  id: 'l1',
  property_id: 'p1',
  property_title: 'רוטשילד 12',
  tenant_id: 't1',
  tenant_name: 'אמרטק',
  start_date: '2026-01-01',
  end_date: '2027-01-15',
  monthly_rent: 10000,
  deposit: 20000,
  is_active: true,
};

describe('buildLeaseAlerts', () => {
  it('derives end, notice and deposit reminders without financial writes', () => {
    const items = buildLeaseAlerts({ leases: [lease], today: '2026-12-18', horizonDays: 90 });
    expect(items.some((row) => row.kind === 'lease_end')).toBe(true);
    expect(items.some((row) => row.kind === 'notice')).toBe(true);
    expect(items.some((row) => row.kind === 'deposit_return')).toBe(true);
  });

  it('includes option and indexation reminders from stored hints', () => {
    const items = buildLeaseAlerts({
      leases: [
        {
          ...lease,
          finance_hints: { lease_option_deadline: '2026-12-28', indexation_review_date: '2027-01-01' },
        },
      ],
      today: '2026-12-18',
      horizonDays: 180,
    });
    expect(items.some((row) => row.kind === 'option_deadline')).toBe(true);
    expect(items.some((row) => row.kind === 'cpi_update')).toBe(true);
  });

  it('includes pending rent due dates', () => {
    const payment = {
      id: 'pay1',
      lease_id: 'l1',
      amount: 10000,
      status: 'pending',
      due_date: '2026-12-20',
    } as Payment;
    const items = buildLeaseAlerts({ leases: [lease], payments: [payment], today: '2026-12-18', horizonDays: 31 });
    expect(items.some((row) => row.kind === 'rent_due')).toBe(true);
  });
});
