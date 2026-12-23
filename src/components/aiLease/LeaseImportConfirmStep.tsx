import type { ReactNode } from 'react';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import type { AiLeaseMatchRefs, AiLeaseExistingLeaseSnapshot } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { LeaseImportApprovalSummary } from './LeaseImportApprovalSummary';
import { Badge } from '../ui/Badge';
import type { WorkbenchStats } from '../../lib/aiLease/leaseImportWorkbenchModel';

export function LeaseImportConfirmStep({
  item,
  match,
  catalog,
  pendingFieldCount,
  existingLease,
  conflictCount,
  unchangedSummary,
  workbenchStats,
  atomicPreviewHe,
  childrenActions,
}: {
  item: AiLeaseQueueItem;
  match: AiLeaseMatchRefs | null;
  catalog: AiLeaseMatchCatalog | null;
  pendingFieldCount: number;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  conflictCount?: number;
  unchangedSummary?: string[];
  workbenchStats?: WorkbenchStats | null;
  atomicPreviewHe?: string | null;
  childrenActions?: ReactNode;
}) {
  const storageLabel =
    item.storageStatus === 'saved'
      ? 'נשמר בחשבון שלך'
      : item.storageStatus === 'local_only'
        ? 'נשמר בדפדפן הזה בלבד'
        : item.storageStatus === 'failed'
          ? 'לא נשמר בשרת'
          : (item.storageMessageHe ?? 'ממתין לשמירה');

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">אישור לפני שמירה</CardTitle>
        <p className="text-sm text-muted-foreground">
          בדקו מה יישמר. שום רשומה קיימת לא משתנה בלי אישור מפורש שלכם.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {pendingFieldCount > 0 ? <Badge variant="warning">{pendingFieldCount} שדות ממתינים לאישור</Badge> : null}
          {conflictCount ? <Badge variant="outline">{conflictCount} סתירות פתוחות</Badge> : null}
          {item.storageStatus === 'failed' ? <Badge variant="destructive">שמירת מסמך נכשלה</Badge> : null}
          {workbenchStats ? (
            <>
              <Badge variant="outline">זוהו במסמך: {workbenchStats.identifiedFromDocument}</Badge>
              <Badge variant="outline">מהמערכת: {workbenchStats.filledFromSystem}</Badge>
              {workbenchStats.missingCritical > 0 ? (
                <Badge variant="destructive">חסרים קריטיים: {workbenchStats.missingCritical}</Badge>
              ) : null}
            </>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <LeaseImportApprovalSummary
          match={match}
          extraction={item.extraction ?? null}
          catalog={catalog}
          pendingFieldCount={pendingFieldCount}
          existingLease={existingLease}
          storageLabel={storageLabel}
        />
        <div className="rounded-lg border border-border p-3" data-testid="lease-import-save-scope">
          <p className="font-medium">מה יקרה בשמירה</p>
          <ul className="mt-1 space-y-1 text-muted-foreground">
            <li>
              <span className="text-foreground">קובץ החוזה:</span> {storageLabel}.
            </li>
            <li>
              <span className="text-foreground">טיוטת הייבוא:</span>{' '}
              {item.appliedPlanSignature ? 'נשמרה בדפדפן הזה בלבד.' : 'תישמר בדפדפן הזה בלבד.'}
            </li>
            <li>
              <span className="text-foreground">שמירה מבודדת:</span> רשומות שוכר, יחידה וחוזה ייכתבו יחד בדפדפן
              הזה, עם ביטול מלא אם שלב נכשל. החוזים בפרודקשן לא ישתנו.
            </li>
          </ul>
        </div>
        {atomicPreviewHe ? (
          <div className="rounded-lg border border-border p-3" data-testid="atomic-import-preview">
            <p className="font-medium">תוכנית שמירה אטומית</p>
            <p className="text-muted-foreground">{atomicPreviewHe}</p>
          </div>
        ) : null}
        {unchangedSummary && unchangedSummary.length > 0 ? (
          <div className="rounded-lg border border-border p-3">
            <p className="font-medium">ללא שינוי במערכת</p>
            <p className="text-muted-foreground">{unchangedSummary.join(' · ')}</p>
          </div>
        ) : null}
        {childrenActions ? <div className="space-y-3">{childrenActions}</div> : null}
      </CardContent>
    </Card>
  );
}