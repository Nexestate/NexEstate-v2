import { formatCurrency } from '../../lib/utils';
import type { PropertyIncomeBucket } from '../../lib/brokerDashboardInsights';

type IncomeByPropertyChartProps = {
  buckets: PropertyIncomeBucket[];
  modeLabel: string;
  maxBars?: number;
};

export function IncomeByPropertyChart({ buckets, modeLabel, maxBars = 6 }: IncomeByPropertyChartProps) {
  const top = buckets.slice(0, maxBars);
  const max = top[0]?.amount ?? 1;

  if (top.length === 0) {
    return (
      <p className="text-meta py-8 text-center text-sm">אין הכנסה חוזית פעילה להצגה לפי נכס.</p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-meta text-sm">הכנסה חוזית לפי נכס ({modeLabel})</p>
      <ul className="space-y-3">
        {top.map((b) => {
          const pct = Math.max(8, Math.round((b.amount / max) * 100));
          return (
            <li key={b.propertyId}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{b.title}</span>
                <span className="shrink-0 font-semibold text-primary">{formatCurrency(b.amount)}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-primary to-primary/70 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}