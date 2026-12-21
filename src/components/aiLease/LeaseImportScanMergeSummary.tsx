import { useState } from 'react';
import type { ScanMergeSummary } from '../../lib/aiLease/mergeScanExtractions';
import { mergeFieldLabelHe, scanMergeSummaryHe } from '../../lib/aiLease/mergeScanExtractions';

export function LeaseImportScanMergeSummary({ summary }: { summary: ScanMergeSummary }) {
  const [open, setOpen] = useState(false);
  const conflicts = summary.conflictDetails ?? [];
  const missing = summary.missingCriticalKeys ?? [];
  const hasDetails = conflicts.length > 0 || missing.length > 0;
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm" data-testid="scan-merge-summary">
      <p className="font-medium text-foreground">מה השתנה בסריקה החוזרת</p>
      <p className="mt-1 text-muted-foreground">{scanMergeSummaryHe(summary)}</p>
      {missing.length > 0 ? (
        <p className="mt-1 text-destructive">
          עדיין חסרים: {missing.map(mergeFieldLabelHe).join(', ')}
        </p>
      ) : null}
      {conflicts.length > 0 ? (
        <button
          type="button"
          className="mt-2 text-xs font-medium text-primary underline-offset-2 hover:underline"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? 'הסתרת הסתירות' : 'הצגת הסתירות'}
        </button>
      ) : null}
      {open && hasDetails ? (
        <ul className="mt-2 space-y-1 text-xs">
          {conflicts.map((c) => (
            <li key={c.key} className="rounded-md bg-background/60 px-2 py-1">
              <span className="font-medium">{mergeFieldLabelHe(c.key)}:</span> קודם «{c.prior}» · עכשיו «{c.fresh}» —
              נדרשת בחירה בשלב הבדיקה
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
