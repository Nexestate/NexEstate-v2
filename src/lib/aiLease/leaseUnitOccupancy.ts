import { businessTodayYmd } from '../datetimeIl';
import type { AiLeaseCatalogLease, AiLeaseCatalogTenant, AiLeaseCatalogUnit } from './mockMatchCatalog';

export type UnitOccupancyKind = 'vacant' | 'occupied' | 'ending' | 'future' | 'holdover';

export type UnitOccupancyView = {
  unitId: string;
  kind: UnitOccupancyKind;
  tenantId: string | null;
  tenantLabel: string | null;
  currentLeaseId: string | null;
  currentLeaseStart: string | null;
  currentLeaseEnd: string | null;
  futureLeaseIds: string[];
  endingSoon: boolean;
};

function ymd(value?: string | null): string | null {
  if (!value) return null;
  return value.slice(0, 10);
}

function coversDate(lease: AiLeaseCatalogLease, today: string): boolean {
  const start = ymd(lease.start_date);
  const end = ymd(lease.end_date);
  if (start && start > today) return false;
  if (end && end < today) return false;
  return Boolean(start || end || lease.tenant_id);
}

export function describeUnitOccupancy(
  unit: AiLeaseCatalogUnit,
  leases: AiLeaseCatalogLease[],
  tenants: AiLeaseCatalogTenant[],
  today = businessTodayYmd(),
): UnitOccupancyView {
  const unitLeases = leases.filter((lease) => lease.unit_id === unit.id);
  const future = unitLeases.filter((lease) => {
    const start = ymd(lease.start_date);
    return Boolean(start && start > today);
  });
  const current = unitLeases
    .filter((lease) => coversDate(lease, today))
    .sort((a, b) => (ymd(b.start_date) ?? '').localeCompare(ymd(a.start_date) ?? ''))[0];
  const expiredOpen = unitLeases.find((lease) => {
    const end = ymd(lease.end_date);
    return Boolean(end && end < today && (!current || current.id === lease.id));
  });
  const tenantId = current?.tenant_id ?? expiredOpen?.tenant_id ?? null;
  const tenant = tenantId ? tenants.find((row) => row.id === tenantId) : undefined;
  const end = ymd(current?.end_date ?? expiredOpen?.end_date);
  const endingSoon = Boolean(end && end >= today && end <= addDays(today, 90));
  let kind: UnitOccupancyKind = 'vacant';
  if (current) kind = endingSoon ? 'ending' : 'occupied';
  else if (expiredOpen) kind = 'holdover';
  else if (future.length > 0) kind = 'future';
  return {
    unitId: unit.id,
    kind,
    tenantId,
    tenantLabel: tenant?.full_name ?? tenant?.company_name ?? null,
    currentLeaseId: current?.id ?? expiredOpen?.id ?? null,
    currentLeaseStart: ymd(current?.start_date ?? expiredOpen?.start_date),
    currentLeaseEnd: end,
    futureLeaseIds: future.map((lease) => lease.id),
    endingSoon,
  };
}

function addDays(ymdValue: string, days: number): string {
  const date = new Date(`${ymdValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function occupancyLabelHe(kind: UnitOccupancyKind): string {
  if (kind === 'occupied') return 'תפוסה';
  if (kind === 'ending') return 'לקראת סיום';
  if (kind === 'future') return 'חוזה עתידי';
  if (kind === 'holdover') return 'המשך החזקה';
  return 'פנויה';
}
