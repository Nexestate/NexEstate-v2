import { describe, expect, it } from 'vitest';
import { ledgerBalanceKnown } from './ledgerBalanceKnown';

describe('ledgerBalanceKnown', () => {
  it('treats empty charges and receipts as unknown, not zero', () => {
    expect(ledgerBalanceKnown({ chargeCount: 0, receiptCount: 0 })).toBe(false);
  });

  it('treats posted charges or receipts as a known ledger', () => {
    expect(ledgerBalanceKnown({ chargeCount: 1, receiptCount: 0 })).toBe(true);
    expect(ledgerBalanceKnown({ chargeCount: 0, receiptCount: 2 })).toBe(true);
  });
});
