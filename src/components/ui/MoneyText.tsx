import { formatCurrency } from '../../lib/utils';
import { cn } from '../../lib/utils';

type MoneyTextProps = {
  amount: number;
  className?: string;
  /** Smaller KPI-style amount */
  compact?: boolean;
};

/** Financial amounts with strong contrast and tabular numerals (RTL-safe). */
export function MoneyText({ amount, className, compact }: MoneyTextProps) {
  return (
    <span className={cn(compact ? 'text-amount-sm' : 'text-amount', className)} dir="ltr">
      {formatCurrency(amount)}
    </span>
  );
}