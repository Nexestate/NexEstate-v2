import { searchRecords } from './searchMatch';
import { leaseRentDisplayAmount } from './leaseRentDisplay';
import { leaseNeedsAttention } from './propertyWorkspace';
import { isSyntheticTenantId } from './tenantListAggregation';
import type { Lease, Tenant } from '../types/domain';

export type TenantLifecycleKind = 'active' | 'ending' | 'ended' | 'no_lease';

export type TenantListFilterId =
  | 'all'
  | 'active'
  | 'ending'
  | 'no_lease'
  | 'ended';

export type TenantSortKey = 'name' | 'rent' | 'lease_end' | 'status';

export type TenantListRow = {
  tenant: Tenant;
  activeLeases: Lease[];
  activeLeaseCount: number;
  monthlyRentDisplay: number;
  nearestEndDate: string | null;
  endingSoon: boolean;
  lifecycle: TenantLifecycleKind;
};

function parseDate(value: string): number {
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : 0;
}

export function tenantLifecycle(
  tenant: Tenant,
  activeLeases: Lease[],
): TenantLifecycleKind {
  if (activeLeases.length > 0) {
    const ending = activeLeases.some((l) => leaseNeedsAttention(l.end_date));
    return ending ? 'ending' : 'active';
  }
  if (tenant.status === 'ended') return 'ended';
  return 'no_lease';
}

export function buildTenantListRows(
  tenants: Tenant[],
  leases: Lease[],
  showIncludingVat: boolean,
): TenantListRow[] {
  const leasesByTenant = new Map<string, Lease[]>();
  for (const lease of leases) {
    if (!lease.is_active) continue;
    const list = leasesByTenant.get(lease.tenant_id) ?? [];
    list.push(lease);
    leasesByTenant.set(lease.tenant_id, list);
  }

  return tenants
    .filter((t) => !isSyntheticTenantId(t.id))
    .map((tenant) => {
      const activeLeases = leasesByTenant.get(tenant.id) ?? [];
      const monthlyRentDisplay = activeLeases.reduce(
        (sum, l) => sum + leaseRentDisplayAmount(l, showIncludingVat),
        0,
      );
      let nearestEndDate: string | null = null;
      let nearestMs = Infinity;
      for (const l of activeLeases) {
        const ms = parseDate(l.end_date);
        if (ms > 0 && ms < nearestMs) {
          nearestMs = ms;
          nearestEndDate = l.end_date;
        }
      }
      const endingSoon = activeLeases.some((l) => leaseNeedsAttention(l.end_date));
      return {
        tenant,
        activeLeases,
        activeLeaseCount: activeLeases.length,
        monthlyRentDisplay,
        nearestEndDate,
        endingSoon,
        lifecycle: tenantLifecycle(tenant, activeLeases),
      };
    });
}

export function matchesTenantListFilter(row: TenantListRow, filter: TenantListFilterId): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'active':
      return row.lifecycle === 'active';
    case 'ending':
      return row.lifecycle === 'ending' || row.endingSoon;
    case 'no_lease':
      return row.lifecycle === 'no_lease';
    case 'ended':
      return row.lifecycle === 'ended';
    default:
      return true;
  }
}

export function tenantListSearchMatch(row: TenantListRow, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const t = row.tenant;
  const haystack = [
    t.full_name,
    t.company_name,
    t.email,
    t.phone,
    t.id_number,
    t.property_title,
    ...(t.property_titles ?? []),
    t.unit_number,
    ...(t.unit_numbers ?? []),
  ]
    .filter(Boolean)
    .join(' ');
  if (haystack.includes(q)) return true;
  return (
    searchRecords(
      [
        {
          id: t.id,
          title: t.full_name,
          subtitle: t.company_name ?? undefined,
          keywords: [t.email, t.phone, t.id_number, t.property_title, t.unit_number],
        },
      ],
      q,
      1,
    ).length > 0
  );
}

export function sortTenantListRows(
  rows: TenantListRow[],
  sortKey: TenantSortKey,
  descending: boolean,
): TenantListRow[] {
  const dir = descending ? -1 : 1;
  const sorted = [...rows].sort((a, b) => {
    switch (sortKey) {
      case 'rent':
        return (a.monthlyRentDisplay - b.monthlyRentDisplay) * dir;
      case 'lease_end': {
        const aMs = a.nearestEndDate ? parseDate(a.nearestEndDate) : Number.POSITIVE_INFINITY;
        const bMs = b.nearestEndDate ? parseDate(b.nearestEndDate) : Number.POSITIVE_INFINITY;
        return (aMs - bMs) * dir;
      }
      case 'status':
        return a.lifecycle.localeCompare(b.lifecycle, 'he') * dir;
      case 'name':
      default:
        return a.tenant.full_name.localeCompare(b.tenant.full_name, 'he') * dir;
    }
  });
  return sorted;
}

export const TENANT_LIST_FILTER_LABELS: Record<TenantListFilterId, string> = {
  all: 'הכל',
  active: 'פעילים',
  ending: 'חוזה לקראת סיום',
  no_lease: 'ללא חוזה פעיל',
  ended: 'לשעבר',
};

export const TENANT_LIFECYCLE_LABELS: Record<TenantLifecycleKind, string> = {
  active: 'פעיל',
  ending: 'מסתיים בקרוב',
  ended: 'לשעבר',
  no_lease: 'ללא חוזה',
};