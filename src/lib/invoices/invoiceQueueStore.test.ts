import { beforeEach, describe, expect, it } from 'vitest';
import { assignInvoiceDraft, clearInvoiceQueueForTests, loadInvoiceQueue, saveInvoiceQueue } from './invoiceQueueStore';

describe('invoiceQueueStore', () => {
  beforeEach(() => {
    clearInvoiceQueueForTests('user-1');
  });

  it('persists human-approved invoices without posting an expense', () => {
    saveInvoiceQueue('user-1', [
      {
        id: 'inv-1',
        fileName: 'electric.pdf',
        status: 'approved',
        expenseCategory: 'utilities',
        extraction: {
          vendor: 'חברת החשמל',
          invoice_number: 'INV-1',
          invoice_date: '2026-12-01',
          amount: 100,
          vat_amount: 18,
          currency: 'ILS',
          confidence: 0.8,
          source_snippet: 'סה״כ 100',
        },
      },
    ]);
    const loaded = loadInvoiceQueue('user-1');
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.status).toBe('approved');
    expect(loaded[0]?.expenseCategory).toBe('utilities');
  });

  it('keeps assignment as a draft until a separate approval', () => {
    const next = assignInvoiceDraft(
      { id: 'inv-2', fileName: 'a.pdf', status: 'ready' },
      { expenseCategory: 'maintenance', propertyHint: 'רוטשילד' },
    );
    expect(next.status).toBe('ready');
    expect(next.expenseCategory).toBe('maintenance');
    expect(assignInvoiceDraft({ ...next, unitHint: 'unit-a' }, { propertyHint: 'other' }).unitHint).toBeNull();
  });
});
