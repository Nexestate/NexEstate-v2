import { buildLeaseReplacementPreview } from '../../lib/aiLease/leaseReplacementPreview';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import type { LeaseImportAgreementAudit } from '../../lib/aiLease/leaseImportAgreementAudit';
import type { AiLeaseExtraction, AiLeaseMatchRefs } from '../../lib/aiLease/types';
import { buildVatPresentation } from '../../lib/vatPresentation';
import { formatIsoDateHe, isLeaseDateKey } from '../../lib/aiLease/leaseImportDisplayFormat';
import { formatAiLeaseDisplayValue } from './formatAiLeaseValues';

function field(extraction: AiLeaseExtraction, key: keyof AiLeaseExtraction['fields']): string {
  const v = extraction.fields[key]?.value;
  if (v == null || v === '') return '—';
  if (isLeaseDateKey(key) && typeof v === 'string') return formatIsoDateHe(v.slice(0, 10));
  return formatAiLeaseDisplayValue(v);
}

export function LeaseImportBusinessSummary({
  extraction,
  match,
  catalog,
  audit,
  tenantLabel,
}: {
  extraction: AiLeaseExtraction;
  match: AiLeaseMatchRefs | null;
  catalog: AiLeaseMatchCatalog | null;
  audit: LeaseImportAgreementAudit | null;
  tenantLabel?: string | null;
}) {
  const unit = catalog?.units.find((u) => u.id === match?.unit_id) ?? null;
  const vat = buildVatPresentation(extraction.fields);
  const replacement =
    unit && catalog
      ? buildLeaseReplacementPreview({
          unit,
          leases: catalog.leases,
          tenants: catalog.tenants,
          newTenantLabel: tenantLabel ?? match?.tenant_label,
          newStart: extraction.fields.start_date?.value ?? null,
          newEnd: extraction.fields.end_date?.value ?? null,
        })
      : null;

  const readyForSave = audit ? !audit.hasBlockingMaterial : false;

  return (
    <section
      className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-[15px]"
      data-testid="lease-import-business-summary"
    >
      <h3 className="text-lg font-semibold text-foreground">סיכום עסקי לפני שמירה</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">שוכר</dt>
          <dd className="font-medium">
            {tenantLabel ?? match?.tenant_label ?? extraction.tenant_hint.display_name ?? '—'}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">נכס ויחידה</dt>
          <dd className="font-medium">
            {[match?.property_label, match?.unit_label].filter(Boolean).join(' · ') || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">תקופה</dt>
          <dd className="font-medium">
            {field(extraction, 'start_date')} — {field(extraction, 'end_date')}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">דמי שכירות</dt>
          <dd className="font-medium">
            {field(extraction, 'monthly_rent')} · {vat.chargeModeLabelHe}
          </dd>
        </div>
      </dl>
      {replacement?.conflictHe ? (
        <p className="text-sm text-warning">
          <span className="font-medium">השפעה על חוזה קיים: </span>
          {replacement.conflictHe} {replacement.occupancyImpactHe}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">לא זוהתה פעולה אוטומטית על חוזה פעיל.</p>
      )}
      <p className="text-sm text-muted-foreground">
        במערכת יישמרו הנתונים שאושרו בשלב הבדיקה. שטחי מאסטר של יחידות ונכסים לא מתעדכנים אוטומטית מחילוץ
        החוזה.
      </p>
      <p className={readyForSave ? 'text-sm font-medium text-primary' : 'text-sm font-medium text-destructive'}>
        {readyForSave
          ? 'אין סתירות מהותיות פתוחות — ניתן להמשיך לאישור שמירה.'
          : 'לא ניתן לסמן הכל מוכן — יש להשלים החלטות מהותיות בסיכום הביקורת.'}
      </p>
    </section>
  );
}