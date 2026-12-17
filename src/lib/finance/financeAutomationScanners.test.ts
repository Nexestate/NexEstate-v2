import { describe, expect, it, vi } from 'vitest';
import type { Lease, Payment } from '../../types/domain';
import {
  paymentsPastDueDays,
  scanDebtEscalationPayments,
  scanIndexationReviewDue,
  scanLeaseOptionExpiry,
  scanOverduePayments,
} from './financeAutomationScanners';

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('financeAutomationScanners', () => {
  it('detects overdue payments', () => {
    const payments: Payment[] = [
      { id: '1', tenant_name: 'א', property_title: 'נכס', unit_number: '1', amount: 1, due_date: '2020-01-01', status: 'overdue' },
      { id: '2', tenant_name: 'ב', property_title: 'נכס', unit_number: '2', amount: 1, due_date: '2020-01-01', status: 'paid' },
    ];
    expect(scanOverduePayments(payments)).toHaveLength(1);
  });

  it('filters debt escalation by minimum overdue days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
    const payments: Payment[] = [
      { id: 'old', tenant_name: 'א', property_title: 'נכס', unit_number: '1', amount: 100, due_date: '2026-05-01', status: 'overdue' },
      { id: 'new', tenant_name: 'ב', property_title: 'נכס', unit_number: '2', amount: 100, due_date: '2026-05-28', status: 'overdue' },
    ];
    expect(paymentsPastDueDays(payments[0])).toBeGreaterThanOrEqual(14);
    expect(paymentsPastDueDays(payments[1])).toBeLessThan(14);
    expect(scanDebtEscalationPayments(payments, 14)).toHaveLength(1);
    vi.useRealTimers();
  });

  it('scans indexation and option hint dates on active leases', () => {
    const leases: Lease[] = [
      {
        id: 'l1',
        property_id: 'p',
        tenant_id: 't',
        tenant_name: 'א',
        start_date: '2025-01-01',
        end_date: '2027-01-01',
        monthly_rent: 1,
        is_active: true,
        finance_hints: { indexation_review_date: isoDaysFromNow(5) },
      },
      {
        id: 'l2',
        property_id: 'p',
        tenant_id: 't2',
        tenant_name: 'ב',
        start_date: '2025-01-01',
        end_date: '2027-01-01',
        monthly_rent: 1,
        is_active: true,
        finance_hints: { lease_option_deadline: isoDaysFromNow(20) },
      },
    ];
    expect(scanIndexationReviewDue(leases, 10)).toHaveLength(1);
    expect(scanLeaseOptionExpiry(leases, 10)).toHaveLength(0);
    expect(scanLeaseOptionExpiry(leases, 25)).toHaveLength(1);
  });
});