import { formatCurrency } from '../utils';

/** Show monetary KPI values without misleading ₪0 after a failed load or unknown ledger. */
export function formatFinanceKpiAmount(
  amount: number | null | undefined,
  opts: { loading?: boolean; loadFailed?: boolean; unknown?: boolean },
): string {
  if (opts.loading) return '—';
  if (opts.loadFailed) return '—';
  if (opts.unknown) return '—';
  if (amount == null) return '—';
  return formatCurrency(amount);
}