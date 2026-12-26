import { describe, expect, it } from 'vitest';
import { invoiceNetAmount, parseInvoiceText } from './parseInvoiceText';

describe('parseInvoiceText', () => {
  it('posts net amount only when gross and VAT are confirmed', () => {
    expect(invoiceNetAmount(1180, 180)).toBe(1000);
    expect(invoiceNetAmount(100, 0)).toBe(100);
    expect(invoiceNetAmount(100, null)).toBeNull();
    expect(invoiceNetAmount(100, 110)).toBeNull();
  });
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
