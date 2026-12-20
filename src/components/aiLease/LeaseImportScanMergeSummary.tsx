import type { ScanMergeSummary } from '../../lib/aiLease/mergeScanExtractions';
import { scanMergeSummaryHe } from '../../lib/aiLease/mergeScanExtractions';

export function LeaseImportScanMergeSummary({ summary }: { summary: ScanMergeSummary }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm" data-testid="scan-merge-summary">
      <p className="font-medium text-foreground">סיכום איחוד סריקות</p>
      <p className="mt-1 text-muted-foreground">{scanMergeSummaryHe(summary)}</p>
      <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
        {summary.freshNew > 0 ? <li>נתונים חדשים: {summary.freshNew}</li> : null}
        {summary.improved > 0 ? <li>השתפרו: {summary.improved}</li> : null}
        {summary.unchanged > 0 ? <li>ללא שינוי: {summary.unchanged}</li> : null}
        {summary.retainedFromPrior > 0 ? <li>נשמרו מהסריקה הקודמת: {summary.retainedFromPrior}</li> : null}
        {summary.conflicts > 0 ? <li className="text-warning">סתירות לאימות: {summary.conflicts}</li> : null}
      </ul>
    </div>
  );
}