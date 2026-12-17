import type { WorkOrderPriority } from '../maintenance/workOrdersDemo';
import type { DemoVendor, DemoWorkOrder } from '../maintenance/workOrdersDemo';
import {
  createDevServiceRequest,
  devTenantFixturesForEmail,
  listDevServiceRequestsForProperty,
  listDevServiceRequestsForTenantIds,
  listDevVendorsForUser,
} from '../maintenance/opsDevStore';
import type {
  OpsDataSource,
  OpsServiceRequestRecord,
  ServiceRequestRow,
  VendorRow,
} from '../maintenance/opsModels';
import {
  filterRowsByTenantIds,
  tenantIdsForProfileEmail,
} from '../tenantPortal/tenantIsolation';
import { isDemoMode, isMissingRelation, requireSupabase, throwIfError } from './serviceHelpers';

export type {
  OpsDataSource,
  ServiceRequestRow,
  ServiceRequestStatus,
  VendorRow,
} from '../maintenance/opsModels';

export type ServiceRequestDisplay = DemoWorkOrder & {
  source: OpsDataSource;
};

export type VendorDisplay = DemoVendor & { source: OpsDataSource };

export function serviceRequestTitle(notes: string | null | undefined): string {
  const trimmed = (notes ?? '').trim();
  if (!trimmed) return 'קריאת שירות';
  const line = trimmed.split(/\r?\n/)[0]?.trim() ?? trimmed;
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}

function mapStatus(status: string): DemoWorkOrder['status'] {
  if (status === 'scheduled' || status === 'done') return status;
  if (status === 'cancelled') return 'done';
  return 'open';
}

export function mapServiceRequestRow(
  row: ServiceRequestRow,
  extras?: { unitLabel?: string; vendorName?: string; priority?: WorkOrderPriority },
  source: OpsDataSource = 'live',
): ServiceRequestDisplay {
  return {
    id: row.id,
    propertyId: row.property_id,
    unitLabel: extras?.unitLabel ?? '—',
    title: serviceRequestTitle(row.notes),
    status: mapStatus(row.status),
    priority: extras?.priority ?? 'normal',
    openedAt: row.created_at,
    vendorName: extras?.vendorName,
    source,
  };
}

function mapDevRecord(record: OpsServiceRequestRecord, vendors: VendorRow[]): ServiceRequestDisplay {
  const vendorName = record.vendor_id
    ? vendors.find((v) => v.id === record.vendor_id)?.name
    : undefined;
  return mapServiceRequestRow(
    record,
    {
      unitLabel: record.unit_label,
      vendorName,
      priority: record.priority,
    },
    'dev',
  );
}

export async function probeServiceRequestsTable(): Promise<boolean> {
  if (isDemoMode()) return false;
  const client = requireSupabase();
  const { error } = await client.from('service_requests').select('id').limit(1);
  return !isMissingRelation(error);
}

/** True when tenants can open or list service requests (live DB or DEV store). */
export async function isServiceRequestsModuleAvailable(): Promise<boolean> {
  if (isDemoMode()) return true;
  if (await probeServiceRequestsTable()) return true;
  return true;
}

function devOrdersForProperty(propertyId: string): ServiceRequestDisplay[] {
  const snapshotVendors = listDevVendorsForUser('broker-dev');
  return listDevServiceRequestsForProperty(propertyId).map((r) => mapDevRecord(r, snapshotVendors));
}

export async function fetchServiceRequestsForProperty(propertyId: string): Promise<{
  orders: ServiceRequestDisplay[];
  source: OpsDataSource;
}> {
  if (isDemoMode()) {
    return { orders: devOrdersForProperty(propertyId), source: 'dev' };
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
    return { orders: devOrdersForProperty(propertyId), source: 'dev' };
  }
  throwIfError(error);

  const orders = (data ?? []).map((raw) => {
    const row = raw as unknown as ServiceRequestRow & {
      vendors?: { name: string } | null;
      property_units?: { unit_number?: string; unit_name?: string } | null;
    };
    const unit = row.property_units;
    const unitLabel = unit?.unit_name ?? unit?.unit_number ?? '—';
    return mapServiceRequestRow(
      row,
      {
        unitLabel,
        vendorName: row.vendors?.name,
      },
      'live',
    );
  });
  return { orders, source: 'live' };
}

export async function fetchVendorsForSession(userId: string): Promise<{
  vendors: VendorDisplay[];
  source: OpsDataSource;
}> {
  if (isDemoMode()) {
    return {
      vendors: listDevVendorsForUser(userId).map((v) => ({
        id: v.id,
        name: v.name,
        trade: v.trade ?? 'כללי',
        phone: v.phone ?? '—',
        rating: v.rating ?? 0,
        source: 'dev' as const,
      })),
      source: 'dev',
    };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('vendors')
    .select('id, name, trade, phone, rating, created_by, created_at')
    .eq('created_by', userId)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) {
    const vendors = listDevVendorsForUser(userId).map((v) => ({
      id: v.id,
      name: v.name,
      trade: v.trade ?? 'כללי',
      phone: v.phone ?? '—',
      rating: v.rating ?? 0,
      source: 'dev' as const,
    }));
    return { vendors, source: 'dev' };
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
  const notes = input.notes.trim();
  if (!notes) return null;

  if (isDemoMode()) {
    const fixtures = devTenantFixturesForEmail(input.profileEmail);
    const fixture = fixtures.find((f) => f.id === input.tenantId) ?? fixtures[0];
    if (!fixture) return null;
    return createDevServiceRequest({
      userId: input.userId,
      propertyId: input.propertyId,
      unitId: input.unitId,
      tenantId: input.tenantId,
      notes,
      orgId: fixture.org_id,
      unitLabel: fixture.unit_label,
    });
  }

  const live = await probeServiceRequestsTable();
  if (!live) {
    const fixtures = devTenantFixturesForEmail(input.profileEmail);
    const fixture = fixtures.find((f) => f.id === input.tenantId);
    return createDevServiceRequest({
      userId: input.userId,
      propertyId: input.propertyId,
      unitId: input.unitId,
      tenantId: input.tenantId,
      notes,
      orgId: fixture?.org_id ?? 'org-unknown',
      unitLabel: fixture?.unit_label,
    });
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .insert({
      property_id: input.propertyId,
      unit_id: input.unitId ?? null,
      tenant_id: input.tenantId,
      notes,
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
  if (allowedIds.length === 0) return [];

  if (isDemoMode()) {
    return listDevServiceRequestsForTenantIds(allowedIds);
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .select(
      'id, property_id, unit_id, tenant_id, status, assignee, vendor_id, notes, cost, created_by, created_at, updated_at',
    )
    .in('tenant_id', allowedIds)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) {
    return listDevServiceRequestsForTenantIds(allowedIds);
  }
  throwIfError(error);

  const allowed = new Set(allowedIds);
  return filterRowsByTenantIds((data ?? []) as ServiceRequestRow[], allowed, (r) => r.tenant_id);
}

export { findDevServiceRequest, transitionDevServiceRequestStatus } from '../maintenance/opsDevStore';
export { canTransitionServiceRequestStatus } from '../maintenance/workOrderStatusTransitions';