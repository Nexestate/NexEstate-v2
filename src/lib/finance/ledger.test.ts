import { describe, expect, it } from 'vitest';
import { financeErrorMessage, suggestFifoAllocations, validateAllocations, vatBreakdown } from './ledger';

const charges = [
  { id: 'feb', due_date: '2026-02-10', remaining_amount: 5000 },
  { id: 'jan', due_date: '2026-01-10', remaining_amount: 2000 },
  { id: 'paid', due_date: '2025-12-10', remaining_amount: 0 },
];

describe('suggestFifoAllocations', () => {
  it('pays oldest open charge first and skips paid ones', () => {
    expect(suggestFifoAllocations(charges, 3000)).toEqual([
      { charge_id: 'jan', amount: 2000 },
      { charge_id: 'feb', amount: 1000 },
    ]);
  });

  it('never allocates more than remaining; leftover is credit', () => {
    const lines = suggestFifoAllocations(charges, 10000);
    expect(lines.reduce((s, l) => s + l.amount, 0)).toBe(7000);
    expect(validateAllocations(charges, lines, 10000)).toEqual({ ok: true, allocated: 7000, credit: 3000 });
  });

  it('handles cents without float drift', () => {
    const lines = suggestFifoAllocations([{ id: 'a', due_date: '2026-01-01', remaining_amount: 0.3 }], 0.1 + 0.2);
    expect(lines).toEqual([{ charge_id: 'a', amount: 0.3 }]);
  });
});

describe('validateAllocations', () => {
  it('rejects over-allocation of a charge', () => {
    expect(validateAllocations(charges, [{ charge_id: 'jan', amount: 2500 }], 5000).ok).toBe(false);
  });

  it('rejects allocations above receipt amount', () => {
    const r = validateAllocations(charges, [{ charge_id: 'feb', amount: 3000 }], 2000);
    expect(r).toEqual({ ok: false, error: 'סך השיוכים גבוה מסכום התקבול' });
  });

  it('rejects unknown charges and non-positive amounts', () => {
    expect(validateAllocations(charges, [{ charge_id: 'x', amount: 1 }], 5).ok).toBe(false);
    expect(validateAllocations(charges, [{ charge_id: 'jan', amount: 0 }], 5).ok).toBe(false);
    expect(validateAllocations(charges, [], 0).ok).toBe(false);
  });
});

describe('vatBreakdown', () => {
  it('net basis adds VAT', () => {
    expect(vatBreakdown(1000, 18, 'net')).toEqual({ net: 1000, vat: 180, gross: 1180 });
  });

  it('gross basis extracts VAT', () => {
    expect(vatBreakdown(1180, 18, 'gross')).toEqual({ net: 1000, vat: 180, gross: 1180 });
  });

  it('no rate means no VAT', () => {
    expect(vatBreakdown(500, null, 'net')).toEqual({ net: 500, vat: 0, gross: 500 });
  });
});

describe('rent VAT charge amounts (business rules)', () => {
  it('net contract rent 1000 + 18% VAT → payable 1180, basis net', () => {
    const rent = 1000;
    const rate = 18;
    const gross = Math.round(rent * (1 + rate / 100) * 100) / 100;
    expect(gross).toBe(1180);
  });

  it('gross contract rent 1180 → payable 1180, no double VAT', () => {
    const rentGross = 1180;
    const { gross } = vatBreakdown(rentGross, 18, 'gross');
    expect(gross).toBe(1180);
    const wrong = Math.round(rentGross * 1.18 * 100) / 100;
    expect(wrong).toBeGreaterThan(rentGross);
  });
});

describe('financeErrorMessage', () => {
  it('maps server codes to Hebrew and hides unknown errors', () => {
    expect(financeErrorMessage(new Error('finance_over_allocation'))).toBe('השיוך גבוה מיתרת החיוב');
    expect(financeErrorMessage(new Error('duplicate key value violates ...'))).toBe(
      'לא ניתן לטעון נתוני כספים כעת. נסו שוב.',
    );
    expect(financeErrorMessage({ message: 'permission denied for table billing_charges', code: '42501' })).toContain(
      'אין הרשאה',
    );
    expect(financeErrorMessage({ message: 'כתיבת כרטסת פיננסית כבויה עד אישור נפרד.', code: 'FINANCE_LEDGER_WRITES_DISABLED' })).toContain(
      'כבויה',
    );
  });
});
