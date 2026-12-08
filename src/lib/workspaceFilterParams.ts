import type { UnitStatus } from '../types/domain';
import { propertySubNavUrl } from './propertyNav';

const VALID_UNIT_STATUS: UnitStatus[] = ['occupied', 'available', 'reserved', 'maintenance'];

export function parseUnitStatusFilter(value: string | null): UnitStatus | 'all' {
  if (value && VALID_UNIT_STATUS.includes(value as UnitStatus)) return value as UnitStatus;
  return 'all';
}

/** KPI drill-down — property workspace units tab with status filter. */
export function propertyUnitsFilterHref(
  propertyId: string,
  unitStatus?: UnitStatus | 'all',
): string {
  const base = propertySubNavUrl('units', propertyId);
  if (!unitStatus || unitStatus === 'all') return base;
  const [path, query] = base.split('?');
  const params = new URLSearchParams(query ?? '');
  params.set('unitStatus', unitStatus);
  return `${path}?${params.toString()}`;
}

export function propertyReportsHref(propertyId?: string): string {
  if (!propertyId) return '/broker/reports';
  return `/broker/reports?property=${propertyId}`;
}

export function leasesFilterHref(options: {
  propertyId?: string;
  filter?: 'all' | 'active' | 'renewal' | 'ended';
}): string {
  if (options.propertyId) {
    const tab = options.filter === 'renewal' || options.filter === 'ended' ? 'leases' : 'leases';
    const base = propertySubNavUrl(tab, options.propertyId);
    if (options.filter === 'renewal') {
      const [path, q] = base.split('?');
      const params = new URLSearchParams(q ?? '');
      params.set('filter', 'renewal');
      return `${path}?${params.toString()}`;
    }
    return base;
  }
  const params = new URLSearchParams();
  if (options.filter && options.filter !== 'all') params.set('filter', options.filter);
  const q = params.toString();
  return q ? `/broker/leases?${q}` : '/broker/leases';
}

export function globalUnitsFilterHref(
  propertyId?: string | null,
  unitStatus?: UnitStatus | 'all',
): string {
  const params = new URLSearchParams();
  if (propertyId) params.set('property', propertyId);
  if (unitStatus && unitStatus !== 'all') params.set('unitStatus', unitStatus);
  const q = params.toString();
  return q ? `/broker/units?${q}` : '/broker/units';
}

export function paymentsFilterHref(propertyId?: string, focus?: 'overdue' | 'pending'): string {
  if (propertyId) {
    const base = propertySubNavUrl('payments', propertyId);
    if (!focus) return base;
    const [path, q] = base.split('?');
    const params = new URLSearchParams(q ?? '');
    params.set('focus', focus);
    return `${path}?${params.toString()}`;
  }
  const params = new URLSearchParams();
  if (focus) params.set('focus', focus);
  const q = params.toString();
  return q ? `/broker/payments?${q}` : '/broker/payments';
}