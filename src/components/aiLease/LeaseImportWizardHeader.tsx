import { Badge } from '../ui/Badge';
import { cn } from '../../lib/utils';
import type { AiLeaseMatchRefs } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { countReviewStats } from '../../lib/aiLease/leaseImportReviewModel';
import type { LeaseImportReviewRow } from '../../lib/aiLease/leaseImportReviewModel';

export function LeaseImportWizardHeader({
  item,
  step,
  match,
  documentKindHe,
  reviewRows,
  className,
}: {
  item: AiLeaseQueueItem;
  step: number;
  match: AiLeaseMatchRefs | null;
  documentKindHe?: string;
  reviewRows?: LeaseImportReviewRow[];
  className?: string;
}) {
  const stats = reviewRows ? countReviewStats(reviewRows) : null;
  const storageHe =
    item.storageStatus === 'saved'
      ? 'נשמר באחסון'
      : item.storageStatus === 'local_only'
        ? 'נשמר במכשיר בלבד'
        : item.storageStatus === 'failed'
          ? 'שמירה נכשלה'
          : 'ממתין לשמירה';

  return (
    <div className={cn('rounded-xl border border-border bg-card/80 p-3 text-sm', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{item.uploadFileName}</p>
          <p className="text-xs text-muted-foreground">
            שלב {step} מתוך 4
            {documentKindHe ? ` · ${documentKindHe}` : ''}
          </p>
        </div>
        {stats && step >= 3 ? (
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="warning">{stats.needsReview} לבדיקה</Badge>
            {stats.missingCritical > 0 ? <Badge variant="destructive">{stats.missingCritical} חסרים</Badge> : null}
            {stats.conflicts > 0 ? <Badge variant="outline">{stats.conflicts} סתירות</Badge> : null}
          </div>
        ) : null}
      </div>
      {step >= 2 ? (
        <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">שוכר</dt>
            <dd className="truncate font-medium">{match?.tenant_label ?? 'לא נבחר'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">נכס · יחידה</dt>
            <dd className="truncate font-medium">
              {[match?.property_label, match?.unit_label].filter(Boolean).join(' · ') || 'לא נבחר'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">שמירת מסמך</dt>
            <dd>{storageHe}</dd>
          </div>
          {match?.lease_label ? (
            <div>
              <dt className="text-muted-foreground">חוזה קיים</dt>
              <dd className="truncate">{match.lease_label}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}