import { vatBreakdown } from './ledger';
import { formatCurrency } from '../utils';

export type LedgerChargeAmountInput = {
  amount: number;
  vat_applicable: boolean;
  vat_rate: number | null;
  amount_basis: 'net' | 'gross';
};

/** Display stored charge amounts without rewriting historical VAT rates. */
export function ledgerChargeDisplayAmount(
  charge: LedgerChargeAmountInput,
  showIncludingVat: boolean,
): number {
  if (!charge.vat_applicable || !charge.vat_rate) return charge.amount;
  const breakdown = vatBreakdown(charge.amount, charge.vat_rate, charge.amount_basis);
  return showIncludingVat ? breakdown.gross : breakdown.net;
}

export function formatLedgerChargeAmount(
  charge: LedgerChargeAmountInput,
  showIncludingVat: boolean,
): string {
  return formatCurrency(ledgerChargeDisplayAmount(charge, showIncludingVat));
}

export function ledgerChargeVatCaption(
  charge: LedgerChargeAmountInput,
  showIncludingVat: boolean,
): string | null {
  if (!charge.vat_applicable || !charge.vat_rate) return null;
  return showIncludingVat ? 'כולל מע״מ' : 'לפני מע״מ';
}
