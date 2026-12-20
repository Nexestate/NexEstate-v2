import { DEMO_VENDORS, type DemoWorkOrder } from './workOrdersDemo';
import {
  assertServiceRequestStatusTransition,
} from './workOrderStatusTransitions';
import type {
  OpsDevTenantFixture,
  OpsPortalDocumentRow,
  OpsServiceRequestRecord,
  ServiceRequestRow,
  ServiceRequestStatus,
  VendorRow,
} from './opsModels';

const STORAGE_KEY = 'nexestate-ops-dev-v1';

export const OPS_DEV_TENANT_FIXTURES: OpsDevTenantFixture[] = [
  {
    id: 'tenant-dev-a',
    email: 'tenant-a@nexestate.dev',
    full_name: 'דנה כהן (DEV)',
    property_id: 'prop-3',
    unit_id: 'unit-dev-7',
    org_id: 'org-alpha',
    unit_label: 'דירה 7',
  },
  {
    id: 'tenant-dev-b',
    email: 'tenant-b@nexestate.dev',
    full_name: 'יוסי לוי (DEV)',
    property_id: 'prop-1',
    unit_id: 'unit-dev-2',
    org_id: 'org-beta',
    unit_label: 'משרד 2',
  },
];

type OpsDevSnapshot = {
  version: 1;
  serviceRequests: OpsServiceRequestRecord[];
  vendors: VendorRow[];
  portalDocuments: OpsPortalDocumentRow[];
};

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function vendorIdByName(name: string | undefined, vendors: VendorRow[]): string | null {
  if (!name) return null;
  return vendors.find((v) => v.name === name)?.id ?? null;
}

function demoOrderToRecord(order: DemoWorkOrder, vendors: VendorRow[], orgId: string, tenantId: string | null): OpsServiceRequestRecord {
  return {
    id: order.id,
    property_id: order.propertyId,
    unit_id: order.unitLabel.includes('דירה') ? `unit-${order.id}` : null,
    tenant_id: tenantId,
    status: order.status,
    assignee: null,
    vendor_id: vendorIdByName(order.vendorName, vendors),
    notes: order.title,
    cost: order.status === 'done' ? 420 : null,
    created_by: 'broker-dev',
    created_at: order.openedAt,
    updated_at: order.openedAt,
    priority: order.priority,
    unit_label: order.unitLabel,
    org_id: orgId,
    documentation:
      order.status !== 'open'
        ? [{ id: `doc-${order.id}`, label: 'תיעוד עבודה', addedAt: order.openedAt }]
        : [],
  };
}

function buildSeedSnapshot(): OpsDevSnapshot {
  const created_at = '2026-12-01T08:00:00+02:00';
  const vendors: VendorRow[] = DEMO_VENDORS.map((v) => ({
    id: v.id,
    name: v.name,
    trade: v.trade,
    phone: v.phone,
    rating: v.rating,
    created_by: 'broker-dev',
    created_at,
  }));

  const ordersProp3 = [
    {
      id: 'wo-1',
      propertyId: 'prop-3',
      unitLabel: 'דירה 7',
      title: 'תיקון דליפה במטבח',
      status: 'open' as const,
      priority: 'urgent' as const,
      openedAt: '2026-12-14T08:00:00+02:00',
      vendorName: 'אבי אינסטלציה',
    },
    {
      id: 'wo-2',
      propertyId: 'prop-3',
      unitLabel: 'דירה 3',
      title: 'בדיקת מזגן שנתית',
      status: 'scheduled' as const,
      priority: 'normal' as const,
      openedAt: '2026-12-10T11:00:00+02:00',
      vendorName: 'קירור השרון',
    },
    {
      id: 'wo-3',
      propertyId: 'prop-3',
      unitLabel: 'לובי',
      title: 'תאורת חירום — החלפת סוללה',
      status: 'done' as const,
      priority: 'low' as const,
      openedAt: '2026-12-05T09:30:00+02:00',
    },
  ];
  const ordersProp1 = [
    {
      id: 'wo-4',
      propertyId: 'prop-1',
      unitLabel: 'משרד 2',
      title: 'נעילה חכמה — איפוס קוד',
      status: 'open' as const,
      priority: 'normal' as const,
      openedAt: '2026-12-16T15:00:00+02:00',
      vendorName: 'מערכות גישה בע״מ',
    },
  ];

  const serviceRequests: OpsServiceRequestRecord[] = [
    ...ordersProp3.map((o) => demoOrderToRecord(o, vendors, 'org-alpha', o.id === 'wo-1' ? 'tenant-dev-a' : null)),
    ...ordersProp1.map((o) => demoOrderToRecord(o, vendors, 'org-beta', 'tenant-dev-b')),
  ];

  const portalDocuments: OpsPortalDocumentRow[] = [
    { tenant_id: 'tenant-dev-a', org_id: 'org-alpha', label: 'תעודת זהות', status: 'uploaded' },
    { tenant_id: 'tenant-dev-a', org_id: 'org-alpha', label: 'ערבות בנקאית', status: 'missing' },
    { tenant_id: 'tenant-dev-b', org_id: 'org-beta', label: 'תעודת זהות', status: 'uploaded' },
    { tenant_id: 'tenant-dev-b', org_id: 'org-beta', label: 'ביטוח דירה', status: 'missing' },
  ];

  return { version: 1, serviceRequests, vendors, portalDocuments };
}

function readSnapshot(): OpsDevSnapshot {
  if (typeof localStorage === 'undefined') return buildSeedSnapshot();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedSnapshot();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as OpsDevSnapshot;
    if (parsed?.version !== 1 || !Array.isArray(parsed.serviceRequests)) {
      const seed = buildSeedSnapshot();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return buildSeedSnapshot();
  }
}

function writeSnapshot(snapshot: OpsDevSnapshot): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

export function resetOpsDevStoreForTests(): OpsDevSnapshot {
  const seed = buildSeedSnapshot();
  writeSnapshot(seed);
  return seed;
}

export function devTenantFixturesForEmail(email: string | null | undefined): OpsDevTenantFixture[] {
  const needle = (email ?? '').trim().toLowerCase();
  if (!needle) return [];
  return OPS_DEV_TENANT_FIXTURES.filter((t) => t.email === needle);
}

export function listAllDevServiceRequests(): OpsServiceRequestRecord[] {
  return readSnapshot().serviceRequests.slice().sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export function listDevServiceRequestsForProperty(propertyId: string): OpsServiceRequestRecord[] {
  return readSnapshot()
    .serviceRequests.filter((r) => r.property_id === propertyId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function listDevServiceRequestsForTenantIds(tenantIds: readonly string[]): ServiceRequestRow[] {
  const allowed = new Set(tenantIds);
  return readSnapshot()
    .serviceRequests.filter((r) => r.tenant_id != null && allowed.has(r.tenant_id))
    .map(stripDevFields)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function listDevVendorsForUser(userId: string): VendorRow[] {
  void userId;
  return readSnapshot().vendors.slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

export function listDevPortalDocumentsForTenants(tenantIds: readonly string[], orgIds: readonly string[]): OpsPortalDocumentRow[] {
  const tenants = new Set(tenantIds);
  const orgs = new Set(orgIds);
  return readSnapshot().portalDocuments.filter(
    (d) => tenants.has(d.tenant_id) && orgs.has(d.org_id),
  );
}

function stripDevFields(record: OpsServiceRequestRecord): ServiceRequestRow {
  const {
    priority: _p,
    unit_label: _u,
    org_id: _o,
    documentation: _d,
    category: _c,
    due_date: _dd,
    quote_amount: _q,
    expected_cost: _e,
    actual_cost: _a,
    change_log: _l,
    ...row
  } = record;
  return row;
}

export function createDevServiceRequest(input: {
  userId: string;
  propertyId: string;
  unitId?: string | null;
  tenantId?: string | null;
  notes: string;
  orgId: string;
  unitLabel?: string;
  category?: string;
  priority?: OpsServiceRequestRecord['priority'];
  due_date?: string | null;
  vendor_id?: string | null;
  expected_cost?: number | null;
  quote_amount?: number | null;
}): ServiceRequestRow {
  const snapshot = readSnapshot();
  const ts = nowIso();
  const record: OpsServiceRequestRecord = {
    id: newId('sr'),
    property_id: input.propertyId,
    unit_id: input.unitId ?? null,
    tenant_id: input.tenantId ?? null,
    status: 'open',
    assignee: null,
    vendor_id: input.vendor_id ?? null,
    notes: input.notes.trim(),
    cost: input.expected_cost ?? null,
    created_by: input.userId,
    created_at: ts,
    updated_at: ts,
    priority: input.priority ?? 'normal',
    unit_label: input.unitLabel ?? '—',
    org_id: input.orgId,
    documentation: [],
    category: input.category ?? null,
    due_date: input.due_date ?? null,
    quote_amount: input.quote_amount ?? null,
    expected_cost: input.expected_cost ?? null,
    actual_cost: null,
    change_log: [{ at: ts, note: 'נפתחה קריאת שירות' }],
  };
  snapshot.serviceRequests = [record, ...snapshot.serviceRequests];
  writeSnapshot(snapshot);
  return stripDevFields(record);
}

export function transitionDevServiceRequestStatus(id: string, to: ServiceRequestStatus): OpsServiceRequestRecord {
  const snapshot = readSnapshot();
  const idx = snapshot.serviceRequests.findIndex((r) => r.id === id);
  if (idx < 0) throw new Error('קריאה לא נמצאה');
  const current = snapshot.serviceRequests[idx]!;
  assertServiceRequestStatusTransition(current.status, to);
  const updated: OpsServiceRequestRecord = {
    ...current,
    status: to,
    updated_at: nowIso(),
  };
  snapshot.serviceRequests[idx] = updated;
  writeSnapshot(snapshot);
  return updated;
}

export function findDevServiceRequest(id: string): OpsServiceRequestRecord | null {
  return readSnapshot().serviceRequests.find((r) => r.id === id) ?? null;
}