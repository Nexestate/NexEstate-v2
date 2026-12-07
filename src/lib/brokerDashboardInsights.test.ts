import { describe, expect, it } from 'vitest';
import type { Lease, Payment } from '../types/domain';
import {
  contractMonthlyIncome,
  leasesEndingWithin,
  overduePayments,
  sumPaymentAmounts,
} from './brokerDashboardInsights';

const lease = (partial: Partial<Lease>): Lease => ({
  id: 'l1',
  property_id: 'p1',
  tenant_id: 't1',
  tenant_name: 'T',
  start_date: '2025-01-01',
  end_date: '2026-01-01',
  monthly_rent: 1000,
  is_active: true,
  ...partial,
});

describe('brokerDashboardInsights', () => {
  it('counts overdue payments', () => {
    const payments: Payment[] = [
      {
        id: '1',
        lease_id: 'l',
        tenant_name: 'T',
        property_title: 'P',
        unit_number: '1',
        due_date: '2025-01-01',
        amount: 100,
        status: 'overdue',
      },
      {
        id: '2',
        lease_id: 'l',
        tenant_name: 'T',
        property_title: 'P',
        unit_number: '1',
        due_date: '2025-01-01',
        amount: 50,
        status: 'paid',
      },
    ];
    expect(overduePayments(payments).length).toBe(1);
    expect(sumPaymentAmounts(overduePayments(payments))).toBe(100);
  });

  it('filters leases ending within window', () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 20);
    const end = soon.toISOString().slice(0, 10);
    const rows = leasesEndingWithin([lease({ end_date: end })], 30);
    expect(rows.length).toBe(1);
  });

  it('sums contract income from active leases', () => {
    const total = contractMonthlyIncome(
      [lease({ monthly_rent: 200, include_vat: false })],
      true,
    );
    expect(total).toBe(200);
  });
});