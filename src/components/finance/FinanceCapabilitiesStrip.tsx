import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '../ui/Badge';
import { buildFinanceCapabilityRows, financeCapabilitiesHeadline } from '../../lib/finance/financeProductSummary';
import { countEnabledFinanceAutomations, loadFinanceAutomationPrefs } from '../../lib/finance/financeAutomationPrefs';

type Props = {
  settingsPath: string;
  userId?: string | null;
};

export function FinanceCapabilitiesStrip({ settingsPath, userId }: Props) {
  const rows = useMemo(() => buildFinanceCapabilityRows(), []);
  const automationCount = useMemo(
    () => countEnabledFinanceAutomations(loadFinanceAutomationPrefs(userId)),
    [userId],
  );

  return (
    <div
      className="rounded-2xl border border-border/80 bg-card/50 p-4 sm:p-5 space-y-3"
      data-testid="finance-capabilities-strip"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">כספים ואוטומציות</p>
          <p className="text-meta text-sm">{financeCapabilitiesHeadline(rows)}</p>
          <p className="text-meta text-xs mt-1">
            {automationCount} אוטומציות פעילות בהעדפות — מנוע dry-run בדפדפן בלבד, ללא שינוי כסף בשרת.
          </p>
        </div>
        <Link
          to={settingsPath}
          className="inline-flex min-h-10 h-10 items-center justify-center gap-2 rounded-xl border border-border bg-transparent px-3 text-sm font-medium hover:bg-muted"
        >
          <Sparkles className="h-4 w-4" />
          הגדרות אוטומציה
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <li key={row.id}>
            <Badge variant={row.enabled ? 'success' : 'outline'} title={row.envHint}>
              {row.labelHe}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}