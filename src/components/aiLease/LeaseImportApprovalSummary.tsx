import { buildIsolatedTenantCard } from '../../lib/aiLease/isolatedTenantLease';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import type { AiLeaseExistingLeaseSnapshot, AiLeaseMatchRefs } from '../../lib/aiLease/types';
import { formatAiLeaseDisplayValue } from './formatAiLeaseValues';
import { formatIsoDateHe, isLeaseDateKey } from '../../lib/aiLease/leaseImportDisplayFormat';
import { buildVatPresentation } from '../../lib/vatPresentation';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/Badge';

type SummaryRow = { label: string; extracted: string; system?: string };

function field(extraction: NonNullable<AiLeaseQueueItem['extraction']>, key: keyof NonNullable<AiLeaseQueueItem['extraction']>['fields']): string {
  const v = extraction.fields[key]?.value;
  if (v == null || v === '') return '—';
  if (isLeaseDateKey(key) && typeof v === 'string') return formatIsoDateHe(v);
  return formatAiLeaseDisplayValue(v);
}

function vatLabel(extraction: NonNullable<AiLeaseQueueItem['extraction']>): string {
  const vat = buildVatPresentation(extraction.fields);
  return vat.ratePercent != null ? `${vat.chargeModeLabelHe} · ${vat.rateLabelHe}` : vat.chargeModeLabelHe;
}

function indexationLabel(extraction: NonNullable<AiLeaseQueueItem['extraction']>): string {
  const idx = extraction.fields.indexation?.value;
  if (!idx) return '—';
  if (idx.type === 'cpi') return `מדד${idx.frequency_months ? ` · כל ${idx.frequency_months} ח׳` : ''}`;
  if (idx.type === 'fixed') return 'קבוע';
  if (idx.type === 'none') return 'ללא';
  return idx.notes ?? idx.type;
}

function buildFinancialRows(
  extraction: NonNullable<AiLeaseQueueItem['extraction']>,
  existing: AiLeaseExistingLeaseSnapshot | null | undefined,
): SummaryRow[] {
  return [
    {
      label: 'דמי שכירות',
      extracted: field(extraction, 'monthly_rent'),
      system: existing?.monthly_rent != null ? formatAiLeaseDisplayValue(existing.monthly_rent) : undefined,
    },
    {
      label: 'תחילת תקופה',
      extracted: field(extraction, 'start_date'),
      system: existing?.start_date ? formatIsoDateHe(existing.start_date.slice(0, 10)) : undefined,
    },
    {
      label: 'סיום / מועד חתימה',
      extracted: `${field(extraction, 'end_date')} · חתימה ${field(extraction, 'signature_date')}`,
      system: existing?.end_date ? formatIsoDateHe(existing.end_date.slice(0, 10)) : undefined,
    },
    {
      label: 'מע״מ',
      extracted: vatLabel(extraction),
    },
    {
      label: 'פיקדון / ערבות',
      extracted: `${field(extraction, 'deposit')} · ${field(extraction, 'guarantee_amount')}`,
    },
    {
      label: 'תשלום והצמדה',
      extracted: `${field(extraction, 'payment_terms')} · ${indexationLabel(extraction)}`,
    },
    {
      label: 'שטח / יחידה',
      extracted: `${field(extraction, 'net_area_sqm')} מ״ר · יח׳ ${field(extraction, 'unit_number')}`,
    },
  ];
}

export function LeaseImportApprovalSummary({
  match,
  extraction,
  catalog,
  pendingFieldCount,
  storageLabel,
  existingLease,
  className,
}: {
  match: AiLeaseMatchRefs | null;
  extraction: NonNullable<AiLeaseQueueItem['extraction']> | null;
  catalog: AiLeaseMatchCatalog | null;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  pendingFieldCount: number;
  storageLabel: string;
  className?: string;
}) {
  if (!extraction) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>עדיין אין נתונים מהחוזה לאישור.</p>
    );
  }

  const tenant =
    match?.tenant_id && catalog ? catalog.tenants.find((t) => t.id === match.tenant_id) : undefined;

  const card = buildIsolatedTenantCard(extraction);

  const contactRows: SummaryRow[] = [
    {
      label: 'שוכר',
      extracted: card.display_name || field(extraction, 'signatory_name'),
      system: tenant?.full_name ?? match?.tenant_label ?? undefined,
    },
    {
      label: 'טלפון / דוא״ל',
      extracted: [card.phone, card.email].filter(Boolean).join(' · ') || '—',
      system: [tenant?.phone ?? tenant?.mobile, tenant?.email].filter(Boolean).join(' · ') || undefined,
    },
    {
      label: 'משכיר / נכס',
      extracted: `${field(extraction, 'landlord_name')} · ${field(extraction, 'property_address')}`,
      system: match?.property_label ?? undefined,
    },
  ];

  const financeRows = buildFinancialRows(extraction, existingLease);

  return (
    <div className={cn('space-y-4', className)}>
      <MatchTiles
        title="שיוך רשומות"
        items={[
          { k: 'שוכר', v: match?.tenant_label ?? (match?.create_tenant ? 'חדש מהמסמך' : 'לא נבחר') },
          { k: 'נכס', v: match?.property_label ?? 'לא נבחר' },
          { k: 'יחידה', v: match?.unit_label ?? (match?.create_unit ? 'חדשה' : 'לא נבחרה') },
          { k: 'חוזה', v: match?.lease_label ? `${match.lease_label} · לא ישתנה בשרת` : 'לא ייווצר בשלב זה' },
          { k: 'המסמך', v: storageLabel },
          {
            k: 'שדות ממתינים',
            v: pendingFieldCount === 0 ? 'אין' : String(pendingFieldCount),
            warn: pendingFieldCount > 0,
          },
        ]}
      />
      <SummaryTable title="פרטי השוכר והנכס" rows={contactRows} />
      <SummaryTable title="תנאי החוזה" rows={financeRows} />
      <p className="text-xs text-muted-foreground">נתון שלא נמצא בחוזה יישאר ריק עד שתזינו אותו.</p>
    </div>
  );
}

function MatchTiles({
  title,
  items,
}: {
  title: string;
  items: { k: string; v: string; warn?: boolean }[];
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.k} className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs">
            <p className="text-muted-foreground">{item.k}</p>
            <p className={cn('mt-0.5 font-medium', item.warn && 'text-warning')}>{item.v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SummaryTable({ title, rows }: { title: string; rows: SummaryRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <p className="border-b border-border bg-muted/20 px-3 py-2 text-sm font-semibold">{title}</p>
      <table className="w-full min-w-[320px] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-start font-medium">שדה</th>
            <th className="px-3 py-2 text-start font-medium">בחוזה</th>
            <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">במערכת</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-border">
              <td className="px-3 py-2">{row.label}</td>
              <td className="px-3 py-2">{row.extracted}</td>
              <td className="hidden px-3 py-2 sm:table-cell">
                {row.system ? row.system : <Badge variant="outline">—</Badge>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}