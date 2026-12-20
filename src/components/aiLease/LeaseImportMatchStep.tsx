import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import type { ReactNode } from 'react';
import { inferTenantEntityKind, tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { buildCommercialRentBreakdown } from '../../lib/aiLease/commercialRentBreakdown';

function ScanSummary({ extraction }: { extraction: NonNullable<AiLeaseQueueItem['extraction']> }) {
  const hint = extraction.tenant_hint;
  const kind = inferTenantEntityKind(hint);
  const rows = buildCommercialRentBreakdown(extraction).filter((r) => r.source !== 'missing').slice(0, 6);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-border p-3 text-sm">
        <p className="text-xs text-muted-foreground">שוכר במסמך</p>
        <p className="font-medium">{hint.display_name}</p>
        <p className="text-xs text-muted-foreground">
          {kind === 'company' ? 'חברה' : 'אדם פרטי'}
          {hint.company_number ? ` · ח.פ. ${hint.company_number}` : ''}
        </p>
        {tenantCompanyNumberWarning(hint) ? (
          <p className="mt-1 text-xs text-warning">{tenantCompanyNumberWarning(hint)}</p>
        ) : null}
      </div>
      <div className="rounded-lg border border-border p-3 text-sm">
        <p className="mb-2 text-xs text-muted-foreground">נתונים מרכזיים שזוהו</p>
        <ul className="space-y-1 text-sm">
          {rows.map((r) => (
            <li key={r.label}>
              <span className="text-muted-foreground">{r.label}: </span>
              {r.value}
              {r.source === 'inferred' ? <span className="text-xs text-warning"> (מחושב)</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function LeaseImportMatchStep({
  item,
  reasonHe,
  children,
}: {
  item: AiLeaseQueueItem;
  reasonHe?: string;
  children: ReactNode;
}) {
  const extraction = item.extraction;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">שיוך לנתונים במערכת</CardTitle>
        <p className="text-sm text-muted-foreground">
          {reasonHe || 'בחרו שוכר, נכס ויחידה. אין שיוך אוטומטי כשיש כמה אפשרויות דומות.'}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {extraction ? <ScanSummary extraction={extraction} /> : null}
        {children}
      </CardContent>
    </Card>
  );
}