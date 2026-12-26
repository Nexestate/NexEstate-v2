import { daysUntilDate, overduePayments, pendingPayments } from './brokerDashboardInsights';
import { leaseNeedsAttention } from './propertyWorkspace';
import type { Lead, Lease, Payment, SigningLink, Task } from '../types/domain';
import type { LeadStatus } from '../types/domain';
import type { LeaseListFilter, PaymentFocusFilter } from './workspaceFilterParams';
import type { TenantListFilterId } from './tenantListViewModel';
import { buildTenantListRows, matchesTenantListFilter } from './tenantListViewModel';
import type { Tenant } from '../types/domain';

export function leaseListStatus(lease: Lease): 'active' | 'future' | 'expired' | 'ended' | 'terminated' {
  if (lease.terminated_date) return 'terminated';
  if (daysUntilDate(lease.start_date) > 0) return 'future';
  if (!lease.is_active) return 'ended';
  return daysUntilDate(lease.end_date) < 0 ? 'expired' : 'active';
}

export function filterLeasesByListFilter(leases: Lease[], filter: LeaseListFilter): Lease[] {
  if (filter === 'all') return leases;
  if (filter === 'ended') return leases.filter((l) => ['ended', 'terminated'].includes(leaseListStatus(l)));
  if (filter === 'renewal') return leases.filter((l) => leaseListStatus(l) === 'active' && leaseNeedsAttention(l.end_date));
  if (filter === 'ending') {
    return leases.filter((l) => {
      if (leaseListStatus(l) !== 'active') return false;
      const d = daysUntilDate(l.end_date);
      return d >= 0 && d <= 90;
    });
  }
  return leases.filter((l) => leaseListStatus(l) === filter);
}

export function filterPaymentsByFocus(payments: Payment[], focus: PaymentFocusFilter | 'all'): Payment[] {
  if (focus === 'all') return payments;
  if (focus === 'overdue') return overduePayments(payments);
  if (focus === 'pending') return pendingPayments(payments);
  if (focus === 'paid') return payments.filter((p) => p.status === 'paid');
  return payments;
}

export function filterTasksByStatus(
  tasks: Task[],
  status: 'open' | 'in_progress' | 'done' | 'all' | 'not_done',
): Task[] {
  if (status === 'all') return tasks;
  if (status === 'not_done') return tasks.filter((t) => t.status !== 'done');
  return tasks.filter((t) => t.status === status);
}

export function filterSigningLinksPending(links: SigningLink[]): SigningLink[] {
  return links.filter((l) => ['pending', 'sent', 'opened'].includes(l.status));
}

export function isActiveLead(lead: Lead): boolean {
  return lead.status !== 'won' && lead.status !== 'lost';
}

export function filterLeadsByScope(
  leads: Lead[],
  scope: 'all' | 'active' | LeadStatus,
): Lead[] {
  if (scope === 'all') return leads;
  if (scope === 'active') return leads.filter(isActiveLead);
  return leads.filter((l) => l.status === scope);
}

export function countLeadsByScope(leads: Lead[], scope: 'all' | 'active' | LeadStatus): number {
  return filterLeadsByScope(leads, scope).length;
}

export function countTenantRowsByFilter(
  tenants: Tenant[],
  leases: Lease[],
  filter: TenantListFilterId,
  showIncludingVat: boolean,
): number {
  const rows = buildTenantListRows(tenants, leases, showIncludingVat);
  return rows.filter((row) => matchesTenantListFilter(row, filter)).length;
}
