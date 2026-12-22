import type { LeadStatus, UnitStatus } from '../types/domain';
import { propertySigningHref, propertySubNavUrl } from './propertyNav';
import type { TenantListFilterId } from './tenantListViewModel';

const VALID_UNIT_STATUS: UnitStatus[] = ['occupied', 'available', 'reserved', 'maintenance'];

export type LeaseListFilter = 'all' | 'active' | 'renewal' | 'ended' | 'expired' | 'ending' | 'future';

export type PaymentFocusFilter = 'overdue' | 'pending' | 'paid';

export type TaskStatusFilter = 'open' | 'in_progress' | 'done' | 'all' | 'not_done';

export type AgreementStatusFilter = 'pending' | 'signed' | 'all';

export type LeadListFilter = 'all' | 'active' | LeadStatus;

const LEAD_STATUS_VALUES: LeadStatus[] = ['new', 'contacted', 'qualified', 'won', 'lost'];

export function parseUnitStatusFilter(value: string | null): UnitStatus | 'all' {
  if (value && VALID_UNIT_STATUS.includes(value as UnitStatus)) return value as UnitStatus;
  return 'all';
}

export function parseTenantListFilter(value: string | null): TenantListFilterId {
  const ids: TenantListFilterId[] = ['all', 'active', 'ending', 'no_lease', 'ended'];
  return ids.includes(value as TenantListFilterId) ? (value as TenantListFilterId) : 'all';
}

export function parseLeaseListFilter(value: string | null): LeaseListFilter {
  const ids: LeaseListFilter[] = ['active', 'renewal', 'ended', 'expired', 'ending', 'future'];
  return ids.includes(value as LeaseListFilter) ? (value as LeaseListFilter) : 'all';
}

export function parsePaymentFocus(value: string | null): PaymentFocusFilter | 'all' {
  if (value === 'overdue' || value === 'pending' || value === 'paid') return value;
  return 'all';
}

function mergeHref(path: string, params: URLSearchParams): string {
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

function pathWithParams(baseHref: string, extra: URLSearchParams): string {
  const [path, query] = baseHref.split('?');
  const params = new URLSearchParams(query ?? '');
  extra.forEach((v, k) => params.set(k, v));
  return mergeHref(path, params);
}

/** Preserve report scope when drilling down from ReportsPage. */
export function appendReportScope(href: string, reportSearch: URLSearchParams): string {
  const property = reportSearch.get('property');
  const period = reportSearch.get('period');
  const from = reportSearch.get('from');
  const to = reportSearch.get('to');
  if (!property && !period && !from && !to) return href;
  const extra = new URLSearchParams();
  if (property) extra.set('fromReportsProperty', property);
  if (period) extra.set('fromReportsPeriod', period);
  if (from) extra.set('fromReportsFrom', from);
  if (to) extra.set('fromReportsTo', to);
  return pathWithParams(href, extra);
}

/** KPI drill-down — property workspace units tab with status filter. */
export function propertyUnitsFilterHref(
  propertyId: string,
  unitStatus?: UnitStatus | 'all',
): string {
  const base = propertySubNavUrl('units', propertyId);
  if (!unitStatus || unitStatus === 'all') return base;
  const params = new URLSearchParams();
  params.set('unitStatus', unitStatus);
  return pathWithParams(base, params);
}

export function propertyReportsHref(propertyId?: string, reportSearch?: URLSearchParams): string {
  const params = new URLSearchParams();
  if (propertyId) params.set('property', propertyId);
  if (reportSearch?.get('period')) params.set('period', reportSearch.get('period')!);
  if (reportSearch?.get('from')) params.set('from', reportSearch.get('from')!);
  if (reportSearch?.get('to')) params.set('to', reportSearch.get('to')!);
  return mergeHref('/broker/reports', params);
}

export function leasesFilterHref(options: {
  propertyId?: string;
  filter?: LeaseListFilter;
}): string {
  const filter = options.filter && options.filter !== 'all' ? options.filter : undefined;
  if (options.propertyId) {
    const base = propertySubNavUrl('leases', options.propertyId);
    if (!filter) return base;
    const params = new URLSearchParams();
    params.set('filter', filter);
    return pathWithParams(base, params);
  }
  const params = new URLSearchParams();
  if (filter) params.set('filter', filter);
  return mergeHref('/broker/leases', params);
}

export function globalUnitsFilterHref(
  propertyId?: string | null,
  unitStatus?: UnitStatus | 'all',
): string {
  const params = new URLSearchParams();
  if (propertyId) params.set('property', propertyId);
  if (unitStatus && unitStatus !== 'all') params.set('unitStatus', unitStatus);
  return mergeHref('/broker/units', params);
}

export function tenantsFilterHref(options: {
  propertyId?: string;
  filter?: TenantListFilterId;
  attention?: 'docs';
}): string {
  if (options.propertyId) {
    const base = propertySubNavUrl('tenants', options.propertyId);
    const params = new URLSearchParams();
    if (options.filter && options.filter !== 'all') params.set('tenantFilter', options.filter);
    if (options.attention === 'docs') params.set('attention', 'docs');
    return pathWithParams(base, params);
  }
  const params = new URLSearchParams();
  if (options.filter && options.filter !== 'all') params.set('tenantFilter', options.filter);
  return mergeHref('/broker/tenants', params);
}

export function paymentsFilterHref(propertyId?: string, focus?: PaymentFocusFilter): string {
  if (propertyId) {
    const base = propertySubNavUrl('payments', propertyId);
    if (!focus) return base;
    const params = new URLSearchParams();
    params.set('focus', focus);
    return pathWithParams(base, params);
  }
  const params = new URLSearchParams();
  if (focus) params.set('focus', focus);
  return mergeHref('/broker/payments', params);
}

export function tasksFilterHref(options: {
  propertyId?: string;
  status?: TaskStatusFilter;
}): string {
  if (options.propertyId) {
    const base = propertySubNavUrl('tasks', options.propertyId);
    if (!options.status || options.status === 'all') return base;
    const params = new URLSearchParams();
    params.set('taskStatus', options.status);
    return pathWithParams(base, params);
  }
  const params = new URLSearchParams();
  if (options.status && options.status !== 'all') params.set('taskStatus', options.status);
  return mergeHref('/broker/tasks', params);
}

export function agreementsFilterHref(options: {
  propertyId?: string;
  pendingOnly?: boolean;
}): string {
  if (options.propertyId) {
    const base = propertySigningHref(options.propertyId);
    if (!options.pendingOnly) return base;
    return `${base}&signingFilter=pending`;
  }
  const params = new URLSearchParams();
  if (options.pendingOnly) params.set('status', 'pending');
  return mergeHref('/broker/agreements', params);
}

export function documentsFilterHref(options: {
  propertyId?: string;
  onlyMissing?: boolean;
}): string {
  if (options.propertyId) {
    const base = propertySubNavUrl('documents', options.propertyId);
    if (!options.onlyMissing) return base;
    const params = new URLSearchParams();
    params.set('docsFilter', 'missing');
    return pathWithParams(base, params);
  }
  const params = new URLSearchParams();
  if (options.onlyMissing) params.set('onlyMissing', '1');
  return mergeHref('/broker/documents', params);
}

export function maintenanceFilterHref(propertyId: string): string {
  return propertySubNavUrl('maintenance', propertyId);
}

export function maintenanceUnitsHref(propertyId: string): string {
  return propertyUnitsFilterHref(propertyId, 'maintenance');
}

export function parseLeadListFilter(value: string | null): LeadListFilter {
  if (value === 'active') return 'active';
  if (value && LEAD_STATUS_VALUES.includes(value as LeadStatus)) return value as LeadStatus;
  return 'all';
}

export function leadsFilterHref(filter?: LeadListFilter): string {
  const params = new URLSearchParams();
  if (filter && filter !== 'all') params.set('leadStatus', filter);
  const q = params.toString();
  return q ? `/broker/leads?${q}` : '/broker/leads';
}