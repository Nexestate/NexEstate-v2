import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import type { ReactNode } from 'react';
import { resolveTenantDisplayName } from '../../lib/aiLease/entityNormalize';
import { inferTenantEntityKind, tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { buildCommercialRentBreakdown } from '../../lib/aiLease/commercialRentBreakdown';

function ScanSummary({ extraction }: { extraction: NonNullable<AiLeaseQueueItem['extraction']> }) {
  const hint = extraction.tenant_hint;
  const resolved = resolveTenantDisplayName({
    blockName: hint.display_name,
    companyName: hint.company_name,
    regexName: hint.display_name,
    signatoryName: hint.signatory_name ?? hint.contact_name,
  });
  const tenantTitle =
    resolved.display_name !== 'לא זוהה שם שוכר' ? resolved.display_name : 'לא זוהה שם שוכר במסמך';
  const kind = inferTenantEntityKind({ ...hint, display_name: resolved.display_name, company_name: resolved.company_name });
  const rows = buildCommercialRentBreakdown(extraction).filter((r) => r.source !== 'missing').slice(0, 6);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-border p-3 text-sm">
        <p className="text-xs text-muted-foreground">שוכר במסמך</p>
        <p className="font-medium">{tenantTitle}</p>
        <p className="text-xs text-muted-foreground">
          {kind === 'company' ? 'חברה' : 'אדם פרטי'}
          {(hint.company_number || resolved.company_name) && hint.company_number
            ? ` · ח.פ. ${hint.company_number}`
            : ''}
          {hint.contact_name && tenantTitle !== hint.contact_name ? ` · איש קשר: ${hint.contact_name}` : ''}
          {hint.signatory_name ? ` · מורשה חתימה: ${hint.signatory_name}` : ''}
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
    <section className="space-y-4 rounded-xl border border-border/80 p-4">
      <div>
        <h2 className="text-base font-semibold">שיוך שוכר, נכס ויחידה</h2>
        <p className="text-sm text-muted-foreground">
          {reasonHe || 'בחרו רשומות במערכת. נתוני השלמה יופיעו בשלב הבדיקה כ«מערכת» בלבד.'}
        </p>
      </div>
      {extraction ? <ScanSummary extraction={extraction} /> : null}
      {children}
    </section>
  );
}