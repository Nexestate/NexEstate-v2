import { describe, expect, it } from 'vitest';
import {
  expenseTotalIncludingVat,
  filterOperatingExpenses,
  sumOperatingExpenses,
  type OperatingExpenseRow,
} from './operatingExpensesService';

const rows: OperatingExpenseRow[] = [
  {
    id: '1',
    property_id: 'p1',
    unit_id: null,
    vendor_id: null,
    service_request_id: null,
    category: 'תחזוקה',
    amount: 100,
    vat_amount: 18,
    expense_date: '2026-12-01',
    payment_status: 'paid',
    description: null,
    document_path: null,
    notes: null,
  },
  {
    id: '2',
    property_id: 'p1',
    unit_id: 'u1',
    vendor_id: null,
    service_request_id: null,
    category: 'ניקיון',
    amount: 50,
    vat_amount: null,
    expense_date: '2026-12-02',
    payment_status: 'cancelled',
    description: 'ניקוי לובי',
    document_path: null,
    notes: null,
  },
];

describe('sumOperatingExpenses', () => {
  it('ignores cancelled rows and can scope by property', () => {
    expect(sumOperatingExpenses(rows)).toBe(100);
    expect(sumOperatingExpenses(rows, 'p1')).toBe(100);
    expect(sumOperatingExpenses(rows, 'other')).toBe(0);
  });

  it('keeps unknown VAT out of the inclusive total', () => {
    expect(expenseTotalIncludingVat(rows[0])).toBe(118);
    expect(expenseTotalIncludingVat(rows[1])).toBeNull();
  });

  it('filters by status, category and free text', () => {
    expect(filterOperatingExpenses(rows, { status: 'paid' })).toHaveLength(1);
    expect(filterOperatingExpenses(rows, { query: 'לובי' })[0]?.id).toBe('2');
  });
});
