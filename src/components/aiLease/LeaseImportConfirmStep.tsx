import type { ReactNode } from 'react';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import type { AiLeaseMatchRefs, AiLeaseExistingLeaseSnapshot } from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';

export function LeaseImportConfirmStep({
  item,
  match,
  catalog: _catalog,
  pendingFieldCount,
  existingLease: _existingLease,
  conflictCount,
  unchangedSummary,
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
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="lease-import-confirm-compact">
          <div className="rounded-lg bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">שוכר</p>
            <p className="font-medium">{match?.tenant_label ?? (match?.create_tenant ? 'חדש מהמסמך' : 'לא נבחר')}</p>
          </div>
          <div className="rounded-lg bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">נכס / יחידה</p>
            <p className="font-medium">
              {match?.property_label ?? 'לא נבחר'} · {match?.unit_label ?? (match?.create_unit ? 'חדשה' : 'לא נבחרה')}
            </p>
          </div>
          <div className="rounded-lg bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">מסמך</p>
            <p className="font-medium">{storageLabel}</p>
          </div>
          <div className="rounded-lg bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">שדות ממתינים</p>
            <p className="font-medium">{pendingFieldCount === 0 ? 'אין' : pendingFieldCount}</p>
          </div>
        </div>
        <div className="rounded-lg bg-muted/20 px-3 py-2" data-testid="lease-import-save-scope">
          <p className="font-medium">פעולות נפרדות</p>
          <ul className="mt-1 space-y-1 text-muted-foreground">
            <li>טיוטה מקומית: נשמרת בדפדפן זה.</li>
            <li>טיוטה בחשבון: {item.storageStatus === 'saved' ? 'הסשן יכול להישמר עם המסמך.' : 'ממתינה לשמירת המסמך בחשבון.'}</li>
            <li>מסמך מקורי: {storageLabel}.</li>
            <li>פעולה עסקית מבודדת: שוכר, יחידה וחוזה נכתבים יחד, עם ביטול מלא אם שלב נכשל.</li>
            <li>פרודקשן: החוזים הקיימים לא ישתנו לפני גיבוי מאומת ואישור בעלים.</li>
          </ul>
        </div>
        {atomicPreviewHe ? (
          <p className="text-muted-foreground" data-testid="atomic-import-preview">
            {atomicPreviewHe}
          </p>
        ) : null}
        {unchangedSummary && unchangedSummary.length > 0 ? (
          <p className="text-muted-foreground">ללא שינוי: {unchangedSummary.join(' · ')}</p>
        ) : null}
        {childrenActions ? <div className="space-y-3">{childrenActions}</div> : null}
      </CardContent>
    </Card>
  );
}