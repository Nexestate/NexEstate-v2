import { annexStatusLabelHe, compareAnnexToLease } from '../../lib/aiLease/annexCompare';
import type { AiLeaseExistingLeaseSnapshot } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';

export function LeaseImportWorkbenchAnnexSection({
  extraction,
  existing,
  onShowPage,
}: {
  extraction: NonNullable<AiLeaseQueueItem['extraction']>;
  existing: AiLeaseExistingLeaseSnapshot;
  onShowPage?: (page: number) => void;
}) {
  const comparison = compareAnnexToLease(extraction, existing);
  const changed = comparison.rows.filter((r) => r.status !== 'unchanged');
  if (changed.length === 0) return null;

  return (
    <details className="rounded-lg border border-border/80 p-2">
      <summary className="cursor-pointer text-base font-semibold">
        השוואת נספח / מסמך מול חוזה פעיל ({changed.length} שינויים)
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">
        סעיף שלא הוזכר בנספח נשאר ללא שינוי במערכת עד לאישור מפורש.
      </p>
      <ul className="mt-2 space-y-2 text-sm">
        {changed.map((row) => (
          <li key={row.field} className="rounded-md border border-border/60 p-2">
            <p className="font-medium">{row.labelHe}</p>
            <p>
              <span className="text-muted-foreground">במערכת: </span>
              {row.previous}
            </p>
            <p>
              <span className="text-muted-foreground">במסמך: </span>
              {row.next}
              {row.sourcePage ? (
                <button
                  type="button"
                  className="ms-2 text-xs text-primary underline"
                  onClick={() => onShowPage?.(row.sourcePage!)}
                >
                  עמ׳ {row.sourcePage}
                </button>
              ) : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {row.deltaHe} · {annexStatusLabelHe(row.status)}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}