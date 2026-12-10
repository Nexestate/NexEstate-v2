import { formatCurrency } from '../utils';

/** Show monetary KPI values without misleading ₪0 after a failed load. */
export function formatFinanceKpiAmount(
  amount: number | null | undefined,
  opts: { loading?: boolean; loadFailed?: boolean },
): string {
  if (opts.loading) return '—';
  if (opts.loadFailed) return '—';
  if (amount == null) return '—';
  return formatCurrency(amount);
}