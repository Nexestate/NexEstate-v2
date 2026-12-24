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
  cost?: number | null;
  unitId?: string | null;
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
    cost: row.cost ?? null,
    unitId: row.unit_id ?? null,
  };
}

function priorityFromNotes(notes: string | null | undefined): WorkOrderPriority {
  const text = notes ?? '';
  if (text.includes('דחוף')) return 'urgent';
  if (text.includes('נמוך')) return 'low';
  return 'normal';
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

/** True when tenants can open or list service requests. */
export async function isServiceRequestsModuleAvailable(): Promise<boolean> {
  if (isDemoMode()) return true;
  return probeServiceRequestsTable();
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
    if (isDemoMode()) return { orders: devOrdersForProperty(propertyId), source: 'dev' };
    return { orders: [], source: 'live' };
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
        priority: priorityFromNotes(row.notes),
      },
      'live',
    );
  });
  return { orders, source: 'live' };
}

export async function fetchServiceRequestsForProperties(propertyIds: string[]): Promise<{
  orders: ServiceRequestDisplay[];
  source: OpsDataSource;
}> {
  if (propertyIds.length === 0) return { orders: [], source: isDemoMode() ? 'dev' : 'live' };
  if (isDemoMode()) {
    const orders = propertyIds.flatMap((propertyId) => devOrdersForProperty(propertyId));
    return { orders, source: 'dev' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .select(
      'id, property_id, unit_id, tenant_id, status, assignee, vendor_id, notes, cost, created_by, created_at, updated_at, vendors(name), property_units(unit_number, unit_name)',
    )
    .in('property_id', propertyIds)
    .order('created_at', { ascending: false });

  if (isMissingRelation(error)) return { orders: [], source: 'live' };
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
        priority: priorityFromNotes(row.notes),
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
    if (isDemoMode()) {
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
    return { vendors: [], source: 'live' };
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
    throw new Error('מודול קריאות השירות אינו זמין כרגע.');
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
  allowedTenantIds?: string[];
}): Promise<ServiceRequestRow[]> {
  const allowedIds =
    input.allowedTenantIds && input.allowedTenantIds.length > 0
      ? input.allowedTenantIds
      : tenantIdsForProfileEmail(input.profileEmail, input.tenantRows);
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
    return [];
  }
  throwIfError(error);

  const allowed = new Set(allowedIds);
  return filterRowsByTenantIds((data ?? []) as ServiceRequestRow[], allowed, (r) => r.tenant_id);
}

export async function createVendorForSession(input: {
  userId: string;
  name: string;
  trade?: string;
  phone?: string;
}): Promise<VendorRow> {
  const name = input.name.trim();
  if (!name) throw new Error('יש להזין שם ספק');
  if (isDemoMode()) {
    throw new Error('יצירת ספק אינה זמינה במצב דמו');
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('vendors')
    .insert({
      name,
      trade: input.trade?.trim() || null,
      phone: input.phone?.trim() || null,
      created_by: input.userId,
    })
    .select('id, name, trade, phone, rating, created_by, created_at')
    .single();
  throwIfError(error);
  return data as VendorRow;
}

export async function createManagerServiceRequest(input: {
  userId: string;
  propertyId: string;
  notes: string;
  unitId?: string | null;
  tenantId?: string | null;
  vendorId?: string | null;
  cost?: number | null;
}): Promise<ServiceRequestRow> {
  const notes = input.notes.trim();
  if (!notes) throw new Error('יש להזין תיאור לקריאה');
  if (isDemoMode()) throw new Error('פתיחת קריאה חיה אינה זמינה במצב דמו');
  const client = requireSupabase();
  const { data, error } = await client
    .from('service_requests')
    .insert({
      property_id: input.propertyId,
      unit_id: input.unitId ?? null,
      tenant_id: input.tenantId ?? null,
      vendor_id: input.vendorId ?? null,
      notes,
      cost: input.cost ?? null,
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

export async function updateServiceRequest(input: {
  id: string;
  status?: ServiceRequestRow['status'];
  vendorId?: string | null;
}): Promise<void> {
  if (isDemoMode()) throw new Error('עדכון קריאה חיה אינו זמין במצב דמו');
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.status) patch.status = input.status;
  if (input.vendorId !== undefined) patch.vendor_id = input.vendorId;
  const client = requireSupabase();
  const { error } = await client.from('service_requests').update(patch).eq('id', input.id);
  throwIfError(error);
}

export { findDevServiceRequest, transitionDevServiceRequestStatus } from '../maintenance/opsDevStore';
export { canTransitionServiceRequestStatus } from '../maintenance/workOrderStatusTransitions';