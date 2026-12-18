import { describe, expect, it } from 'vitest';
import { parseInvoiceText } from './parseInvoiceText';

describe('parseInvoiceText', () => {
  it('extracts Hebrew invoice fields', () => {
    const parsed = parseInvoiceText(`
ספק: חברת החשמל
מספר חשבונית: INV-1001
תאריך: 01/12/2026
מע״מ: 180
סה״כ: 1180
`);
    expect(parsed.vendor).toContain('החשמל');
    expect(parsed.invoice_number).toBe('INV-1001');
    expect(parsed.invoice_date).toBe('2026-12-01');
    expect(parsed.amount).toBe(1180);
    expect(parsed.vat_amount).toBe(180);
  });
});
