import { describe, expect, it } from 'vitest';
import {
  collectedPaymentsInPeriod,
  parseReportPeriod,
  resolveReportPeriodRange,
} from './reportPeriodFilter';
import type { Payment } from '../types/domain';

describe('reportPeriodFilter', () => {
  it('parses property-scoped URL params', () => {
    const params = new URLSearchParams('property=prop-1&period=current_month');
    expect(parseReportPeriod(params).preset).toBe('current_month');
  });

  it('filters collected payments in current month range', () => {
    const range = resolveReportPeriodRange('current_month');
    expect(range).not.toBeNull();
    const payment: Payment = {
      id: 'p1',
      tenant_name: 't',
      property_title: 'x',
      unit_number: '1',
      amount: 1000,
      due_date: '2020-01-01',
      status: 'paid',
      paid_at: new Date().toISOString(),
    };
    const list = collectedPaymentsInPeriod([payment], range);
    expect(list).toHaveLength(1);
  });
});