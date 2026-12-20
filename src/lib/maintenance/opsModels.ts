import type { WorkOrderPriority, WorkOrderStatus } from './workOrdersDemo';

/** Mirrors held migration `service_requests` — extra DEV-only fields documented for future JSON/metadata. */
export type ServiceRequestStatus = WorkOrderStatus | 'cancelled';

export type OpsWorkOrderDocument = {
  id: string;
  label: string;
  addedAt: string;
};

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

/** DEV persistence record — maps 1:1 to ServiceRequestRow + UI helpers. */
export type OpsServiceRequestRecord = ServiceRequestRow & {
  priority: WorkOrderPriority;
  unit_label: string;
  org_id: string;
  documentation: OpsWorkOrderDocument[];
  category?: string | null;
  due_date?: string | null;
  quote_amount?: number | null;
  expected_cost?: number | null;
  actual_cost?: number | null;
  change_log?: Array<{ at: string; note: string }>;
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

export type OpsDevTenantFixture = {
  id: string;
  email: string;
  full_name: string;
  property_id: string;
  unit_id: string | null;
  org_id: string;
  unit_label: string;
};

export type OpsPortalDocumentRow = {
  tenant_id: string;
  org_id: string;
  label: string;
  status: 'uploaded' | 'missing';
};

export type OpsDataSource = 'live' | 'dev';