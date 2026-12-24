import { describe, expect, it } from 'vitest';
import { sumOperatingExpenses, type OperatingExpenseRow } from './operatingExpensesService';

const rows: OperatingExpenseRow[] = [
  {
    id: '1',
    property_id: 'p1',
    unit_id: null,
    vendor_id: null,
    category: 'תחזוקה',
    amount: 100,
    vat_amount: 18,
    expense_date: '2026-12-01',
    payment_status: 'paid',
    description: null,
  },
  {
    id: '2',
    property_id: 'p1',
    unit_id: 'u1',
    vendor_id: null,
    category: 'ניקיון',
    amount: 50,
    vat_amount: null,
    expense_date: '2026-12-02',
    payment_status: 'cancelled',
    description: null,
  },
];

describe('sumOperatingExpenses', () => {
  it('ignores cancelled rows and can scope by property', () => {
    expect(sumOperatingExpenses(rows)).toBe(100);
    expect(sumOperatingExpenses(rows, 'p1')).toBe(100);
    expect(sumOperatingExpenses(rows, 'other')).toBe(0);
  });
});
