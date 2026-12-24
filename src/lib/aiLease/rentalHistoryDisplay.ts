import type { IsolatedSaveHistory } from './isolatedAtomicSave';

export type HistoryCatalogNames = {
  tenants?: Record<string, string>;
  units?: Record<string, string>;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function nested(snapshot: Record<string, unknown> | null | undefined, key: string): Record<string, unknown> | null {
  return asRecord(snapshot?.[key]);
}

function text(value: unknown): string | null {
  if (value == null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

export function historyTenantLabel(
  history: Pick<IsolatedSaveHistory, 'before' | 'after' | 'tenantId' | 'previousTenantId'>,
  tenantId: string | null | undefined,
  catalog?: HistoryCatalogNames,
  isolatedName?: string | null,
): string {
  if (!tenantId) return '—';
  const afterTenant = nested(history.after ?? null, 'tenant');
  const beforeTenant = nested(history.before ?? null, 'tenant');
  const previousTenant = nested(history.after ?? null, 'previous_tenant') ?? nested(history.before ?? null, 'previous_tenant');
  const fromSnapshot =
    (text(afterTenant?.id) === tenantId ? text(afterTenant?.full_name) : null) ||
    (text(beforeTenant?.id) === tenantId ? text(beforeTenant?.full_name) : null) ||
    (text(previousTenant?.id) === tenantId ? text(previousTenant?.full_name) : null);
  return fromSnapshot || catalog?.tenants?.[tenantId] || isolatedName || tenantId;
}

export function historyUnitLabel(
  history: Pick<IsolatedSaveHistory, 'before' | 'after' | 'unitId' | 'unitIds'>,
  catalog?: HistoryCatalogNames,
  isolatedLabel?: string | null,
): string {
  const ids = history.unitIds?.length ? history.unitIds : history.unitId ? [history.unitId] : [];
  if (ids.length === 0) {
    const unit = nested(history.after ?? null, 'unit') ?? nested(history.before ?? null, 'unit');
    const id = text(unit?.id);
    if (!id) return isolatedLabel || '—';
    ids.push(id);
  }
  return ids
    .map((id) => catalog?.units?.[id] || isolatedLabel || id)
    .join(', ');
}

export function historyRentLabel(snapshot: Record<string, unknown> | null | undefined): string {
  const lease = nested(snapshot ?? null, 'lease');
  const rent = lease?.monthly_rent ?? snapshot?.monthlyRent ?? snapshot?.monthly_rent;
  if (rent == null || rent === '') return 'חסר';
  return `${rent} ₪`;
}

export function historyPeriodLabel(snapshot: Record<string, unknown> | null | undefined): string {
  const lease = nested(snapshot ?? null, 'lease');
  const start = text(lease?.start_date) ?? text(snapshot?.startDate) ?? text(snapshot?.start_date);
  const end = text(lease?.end_date) ?? text(snapshot?.endDate) ?? text(snapshot?.end_date);
  if (!start && !end) return '—';
  return `${start ?? '—'} – ${end ?? '—'}`;
}

export function historyLeaseIdsLabel(history: Pick<IsolatedSaveHistory, 'previousLeaseId' | 'leaseId'>): string {
  return `חוזה קודם: ${history.previousLeaseId || '—'} · חוזה חדש: ${history.leaseId || '—'}`;
}
