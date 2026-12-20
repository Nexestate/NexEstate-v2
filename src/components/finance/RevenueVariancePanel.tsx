import { TrendingDown, TrendingUp } from 'lucide-react';
import { summarizeRevenueVariance, type MonthlyRevenuePoint } from '../../lib/finance/revenueVariance';
import { formatCurrency } from '../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';

type Props = {
  points: MonthlyRevenuePoint[];
  title?: string;
  subtitle?: string;
};

export function RevenueVariancePanel({
  points,
  title = 'צפוי מול התקבל בפועל',
  subtitle = 'הצפוי מחוזים פעילים; בפועל מתוך תשלומים שסומנו כהתקבלו — ללא המצאת סכומים.',
}: Props) {
  const summary = summarizeRevenueVariance(points);
  const positive = summary.delta >= 0;

  return (
    <Card className="border-border/90">
      <CardHeader className="pb-2">
        <CardTitle className="text-section-title">{title}</CardTitle>
        <p className="text-meta">{subtitle}</p>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <Metric label="צפוי בתקופה" value={formatCurrency(summary.expectedTotal)} />
        <Metric label="התקבל בפועל" value={formatCurrency(summary.actualTotal)} />
        <div className="rounded-xl border border-border bg-muted/20 px-4 py-3">
          <p className="text-xs text-muted-foreground">פער</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-bold tabular-nums">
            {positive ? <TrendingUp className="h-5 w-5 text-success" /> : <TrendingDown className="h-5 w-5 text-warning" />}
            {formatCurrency(summary.delta)}
            {summary.variancePercent != null ? (
              <Badge variant={positive ? 'success' : 'warning'}>{summary.variancePercent}%</Badge>
            ) : null}
          </p>
        </div>
        {summary.shortfallMonths.length > 0 ? (
          <p className="text-meta sm:col-span-3">
            חודשים עם פער שלילה: {summary.shortfallMonths.join(' · ')}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}