import { cn } from '../../lib/utils';
import type { AiLeaseMatchRefs } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import type { WorkbenchStats } from '../../lib/aiLease/leaseImportWorkbenchModel';

export function LeaseImportWizardHeader({
  item,
  step,
  match,
  documentKindHe,
  workbenchStats: _workbenchStats,
  tenantDisplayName,
  tenantEntityHe,
  compact,
  className,
}: {
  item: AiLeaseQueueItem;
  step: number;
  match: AiLeaseMatchRefs | null;
  documentKindHe?: string;
  workbenchStats?: WorkbenchStats | null;
  tenantDisplayName?: string;
  tenantEntityHe?: string;
  compact?: boolean;
  className?: string;
}) {
  const storageHe =
    item.storageStatus === 'saved'
      ? 'נשמר באחסון'
      : item.storageStatus === 'local_only'
        ? 'נשמר במכשיר בלבד'
        : item.storageStatus === 'failed'
          ? 'שמירה נכשלה'
          : 'ממתין לשמירה';

  const title = tenantDisplayName?.trim() || match?.tenant_label || item.uploadFileName;

  return (
    <div className={cn('rounded-xl border border-border bg-card/80 p-3 text-sm', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground">
            שלב {step} מתוך 4
            {tenantEntityHe ? ` · ${tenantEntityHe}` : ''}
            {documentKindHe ? ` · ${documentKindHe}` : ''}
          </p>
          {!compact ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.uploadFileName}</p>
          ) : null}
        </div>
      </div>
      {step >= 2 ? (
        <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">נכס · יחידה</dt>
            <dd className="truncate font-medium">
              {[match?.property_label, match?.unit_label].filter(Boolean).join(' · ') || 'לא נבחר'}
            </dd>
          </div>
          {item.storageStatus !== 'failed' ? (
            <div>
              <dt className="text-muted-foreground">שמירת מסמך</dt>
              <dd>{storageHe}</dd>
            </div>
          ) : null}
          {match?.lease_label ? (
            <div>
              <dt className="text-muted-foreground">חוזה קיים</dt>
              <dd className="truncate">{match.lease_label}</dd>
            </div>
          ) : null}
          {documentKindHe ? (
            <div>
              <dt className="text-muted-foreground">סוג פעולה / מסמך</dt>
              <dd className="truncate">{documentKindHe}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}