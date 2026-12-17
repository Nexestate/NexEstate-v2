import type { WorkOrderPriority, WorkOrderStatus } from '../maintenance/workOrdersDemo';
import {
  DEMO_VENDORS,
  workOrdersForProperty,
  type DemoVendor,
  type DemoWorkOrder,
} from '../maintenance/workOrdersDemo';
import {
  filterRowsByTenantIds,
  tenantIdsForProfileEmail,
} from '../tenantPortal/tenantIsolation';
import { isDemoMode, isMissingRelation, requireSupabase, throwIfError } from './serviceHelpers';

export type ServiceRequestStatus = WorkOrderStatus | 'cancelled';

export type ServiceRequestRow = {
  id: string;
  property_id: string;
  unit_id: string | null;
  tenant_id: string | null;
  status: ServiceRequestStatus;
  assignee: string | null;
  vendor_id: string | null;
  notes: string | null;
  cost: number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ServiceRequestDisplay = DemoWorkOrder & {
  source: 'live' | 'demo';
};

export type VendorRow = {
  id: string;
  name: string;
  trade: string | null;
  phone: string | null;
  rating: number | null;
  created_by: string;
  created_at: string;
};

export type VendorDisplay = DemoVendor & { source: 'live' | 'demo' };

export function serviceRequestTitle(notes: string | null | undefined): string {
  const trimmed = (notes ?? '').trim();
  if (!trimmed) return 'קריאת שירות';
  const line = trimmed.split(/\r?\n/)[0]?.trim() ?? trimmed;
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}

function mapStatus(status: string): WorkOrderStatus {
  if (status === 'scheduled' || status === 'done') return status;
  return 'open';
}

export function mapServiceRequestRow(
  row: ServiceRequestRow,
  extras?: { unitLabel?: string; vendorName?: string },
): ServiceRequestDisplay {
  return {
    id: row.id,
    propertyId: row.property_id,
    unitLabel: extras?.unitLabel ?? '—',
    title: serviceRequestTitle(row.notes),
    status: mapStatus(row.status),
    priority: 'normal' satisfies WorkOrderPriority,
    openedAt: row.created_at,
    vendorName: extras?.vendorName,
    source: 'live',
  };
}

export async function probeServiceRequestsTable(): Promise<boolean> {
  if (isDemoMode()) return false;
  const client = requireSupabase();
  const { error } = await client.from('service_requests').select('id').limit(1);
  return !isMissingRelation(error);
}

export async function fetchServiceRequestsForProperty(propertyId: string): Promise<{
  orders: ServiceRequestDisplay[];
  source: 'live' | 'demo';
}> {
  if (isDemoMode()) {
    return { orders: workOrdersForProperty(propertyId).map((o) => ({ ...o, source: 'demo' as const })), source: 'demo' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .select(
      'id, property_id, unit_id, tenant_id, status, assignee, vendor_id, notes, cost, created_by, created_at, updated_at, vendors(name), property_units(unit_number, unit_name)',
    )
    .eq('property_id', propertyId)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) {
    return {
      orders: workOrdersForProperty(propertyId).map((o) => ({ ...o, source: 'demo' as const })),
      source: 'demo',
    };
  }
  throwIfError(error);

  const orders = (data ?? []).map((raw) => {
    const row = raw as unknown as ServiceRequestRow & {
      vendors?: { name: string } | null;
      property_units?: { unit_number?: string; unit_name?: string } | null;
    };
    const unit = row.property_units;
    const unitLabel = unit?.unit_name ?? unit?.unit_number ?? '—';
    return mapServiceRequestRow(row, {
      unitLabel,
      vendorName: row.vendors?.name,
    });
  });
  return { orders, source: 'live' };
}

export async function fetchVendorsForSession(userId: string): Promise<{
  vendors: VendorDisplay[];
  source: 'live' | 'demo';
}> {
  if (isDemoMode()) {
    return { vendors: DEMO_VENDORS.map((v) => ({ ...v, source: 'demo' as const })), source: 'demo' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('vendors')
    .select('id, name, trade, phone, rating, created_by, created_at')
    .eq('created_by', userId)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) {
    return { vendors: DEMO_VENDORS.map((v) => ({ ...v, source: 'demo' as const })), source: 'demo' };
  }
  throwIfError(error);

  const vendors = (data ?? []).map((row) => {
      const v = row as VendorRow;
      return {
        id: v.id,
        name: v.name,
        trade: v.trade ?? 'כללי',
        phone: v.phone ?? '—',
        rating: v.rating ?? 0,
        source: 'live' as const,
      };
    });

  return { vendors, source: 'live' };
}

export async function createTenantServiceRequest(input: {
  userId: string;
  profileEmail: string | null | undefined;
  propertyId: string;
  unitId?: string | null;
  tenantId: string;
  notes: string;
}): Promise<ServiceRequestRow | null> {
  if (isDemoMode()) return null;
  const available = await probeServiceRequestsTable();
  if (!available) return null;

  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .insert({
      property_id: input.propertyId,
      unit_id: input.unitId ?? null,
      tenant_id: input.tenantId,
      notes: input.notes.trim(),
      status: 'open',
      created_by: input.userId,
    })
    .select(
      'id, property_id, unit_id, tenant_id, status, assignee, vendor_id, notes, cost, created_by, created_at, updated_at',
    )
    .single();
  throwIfError(error);
  return data as ServiceRequestRow;
}

export async function fetchServiceRequestsForTenantViewer(input: {
  profileEmail: string | null | undefined;
  viewerUserId: string;
  tenantRows: ReadonlyArray<{ id: string; email?: string | null }>;
}): Promise<ServiceRequestRow[]> {
  const allowedIds = tenantIdsForProfileEmail(input.profileEmail, input.tenantRows);
  if (allowedIds.length === 0 || isDemoMode()) return [];

  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .select(
      'id, property_id, unit_id, tenant_id, status, assignee, vendor_id, notes, cost, created_by, created_at, updated_at',
    )
    .in('tenant_id', allowedIds)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) return [];
  throwIfError(error);

  const allowed = new Set(allowedIds);
  return filterRowsByTenantIds((data ?? []) as ServiceRequestRow[], allowed, (r) => r.tenant_id);
}