/** Ledger views COALESCE missing charges to 0. Empty activity is unknown, not a known zero balance. */
export function ledgerBalanceKnown(input: { chargeCount: number; receiptCount: number }): boolean {
  return input.chargeCount > 0 || input.receiptCount > 0;
}

export const LEDGER_UNKNOWN_BALANCE_HE =
  'אין חיובים או תקבולים רשומים בכרטסת. יתרה חסרה אינה מוצגת כאפס.';
