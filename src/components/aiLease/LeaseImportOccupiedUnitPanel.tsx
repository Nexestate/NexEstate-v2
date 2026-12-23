import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import { buildLeaseReplacementPreview } from '../../lib/aiLease/leaseReplacementPreview';
import { formatBusinessDate } from '../../lib/datetimeIl';

type Props = {
  catalog: AiLeaseMatchCatalog | null;
  unitId: string | null;
  newTenantLabel?: string | null;
  newStart?: string | null;
  newEnd?: string | null;
  agreedEndDate?: string | null;
  agreedEndApproved?: boolean;
  requireAgreedEnd?: boolean;
  onAgreedEndDate: (value: string) => void;
  onAgreedEndApproved: (value: boolean, agreedEndDate?: string) => void;
};

export function LeaseImportOccupiedUnitPanel({
  catalog,
  unitId,
  newTenantLabel,
  newStart,
  newEnd,
  agreedEndDate,
  agreedEndApproved,
  requireAgreedEnd = false,
  onAgreedEndDate,
  onAgreedEndApproved,
}: Props) {
  if (!catalog || !unitId) return null;
  const unit = catalog.units.find((row) => row.id === unitId);
  if (!unit) return null;
  const preview = buildLeaseReplacementPreview({
    unit,
    leases: catalog.leases,
    tenants: catalog.tenants,
    newTenantLabel,
    newStart,
    newEnd,
  });
  if (preview.occupancyKind === 'vacant' && preview.futureLeases.length === 0) return null;
  const proposed = agreedEndDate || preview.proposedAgreedEnd || '';

  return (
    <section className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm" data-testid="lease-import-occupied-unit">
      <h3 className="font-semibold">יחידה תפוסה או עם חוזה קיים</h3>
      <dl className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">יחידה</dt>
          <dd>{unit.label}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">שוכר נוכחי</dt>
          <dd>{preview.currentTenantLabel ?? 'לא משויך'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">חוזה נוכחי</dt>
          <dd>
            {preview.currentLease
              ? `${preview.currentLease.label}${preview.currentLease.start_date ? ` · ${formatBusinessDate(preview.currentLease.start_date.slice(0, 10))}` : ''}${preview.currentLease.end_date ? `–${formatBusinessDate(preview.currentLease.end_date.slice(0, 10))}` : ''}`
              : 'אין חוזה פעיל'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">חוזים עתידיים</dt>
          <dd>{preview.futureLeases.length > 0 ? preview.futureLeases.map((lease) => lease.label).join(', ') : 'אין'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">שוכר חדש</dt>
          <dd>{newTenantLabel ?? 'טרם נבחר'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">תקופת החוזה החדש</dt>
          <dd>
            {[newStart ? formatBusinessDate(newStart) : null, newEnd ? formatBusinessDate(newEnd) : null]
              .filter(Boolean)
              .join(' – ') || 'לא זוהתה'}
          </dd>
        </div>
      </dl>
      {preview.conflictHe ? <p className="mt-2 text-warning">{preview.conflictHe}</p> : null}
      <p className="mt-2 text-muted-foreground">
        {requireAgreedEnd
          ? preview.occupancyImpactHe
          : 'השיוך והתפוסה הנוכחיים נשמרים. החלפת שוכר או חוזה עתידי דורשים בחירת פעולה ואישור מפורש.'}
      </p>
      {preview.requiresAgreedEndApproval && requireAgreedEnd ? (
        <div className="mt-3 space-y-2">
          <label className="block text-xs text-muted-foreground" htmlFor="lease-agreed-end">
            מועד סיום מוסכם לשכירות הקודמת
          </label>
          <input
            id="lease-agreed-end"
            type="date"
            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm"
            value={proposed}
            onChange={(event) => onAgreedEndDate(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            התאריך המוצע הוא יום לפני תחילת החוזה החדש. הוא אינו חל בלי אישור מפורש. סיום חוזי, סיום מוסכם, פינוי בפועל והמשך החזקה נשארים נפרדים.
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(agreedEndApproved)}
              onChange={(event) => onAgreedEndApproved(event.target.checked, proposed || undefined)}
            />
            אני מאשר את מועד הסיום המוסכם לשכירות הקודמת
          </label>
        </div>
      ) : null}
    </section>
  );
}
