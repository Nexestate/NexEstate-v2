import {
  fetchAdminActionAudit,
  type AdminActionAuditRow,
} from './services/adminUsersService';

export const ADMIN_PROPERTY_INSPECT_ACTION = 'admin_property_inspect' as const;

export type AdminPropertyInspectSessionEntry = {
  id: string;
  propertyId: string;
  propertyTitle: string;
  viewMode: 'platform_inspect' | 'business_delegate';
  actorId: string;
  at: string;
  tab?: string;
};

const SESSION_KEY = 'nexestate_admin_property_inspect_audit_v1';
const MAX_SESSION_ENTRIES = 40;

function readSessionRaw(): AdminPropertyInspectSessionEntry[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as AdminPropertyInspectSessionEntry[];
  } catch {
    return [];
  }
}

function writeSession(entries: AdminPropertyInspectSessionEntry[]): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(entries.slice(0, MAX_SESSION_ENTRIES)));
  } catch {
    /* quota / private mode */
  }
}

export function listAdminPropertyInspectSessionAudit(
  propertyId?: string,
): AdminPropertyInspectSessionEntry[] {
  const rows = readSessionRaw();
  if (!propertyId) return rows;
  return rows.filter((r) => r.propertyId === propertyId);
}

export function recordAdminPropertyInspectSession(input: {
  propertyId: string;
  propertyTitle: string;
  viewMode: AdminPropertyInspectSessionEntry['viewMode'];
  actorId: string;
  tab?: string;
}): AdminPropertyInspectSessionEntry {
  const entry: AdminPropertyInspectSessionEntry = {
    id: `${input.propertyId}-${Date.now()}`,
    propertyId: input.propertyId,
    propertyTitle: input.propertyTitle,
    viewMode: input.viewMode,
    actorId: input.actorId,
    at: new Date().toISOString(),
    tab: input.tab,
  };
  const next = [entry, ...readSessionRaw()].slice(0, MAX_SESSION_ENTRIES);
  writeSession(next);
  return entry;
}

const SERVER_ACTION_TYPES = new Set<string>([
  ADMIN_PROPERTY_INSPECT_ACTION,
  'admin_property_view',
]);

export function isServerPropertyInspectAuditRow(
  row: AdminActionAuditRow,
  propertyId: string,
): boolean {
  if (row.target_id === propertyId) return true;
  const action = String(row.action_type ?? '');
  if (!SERVER_ACTION_TYPES.has(action)) return false;
  const nestedId =
    (row.new_value?.property_id as string | undefined) ??
    (row.previous_value?.property_id as string | undefined);
  return nestedId === propertyId || row.target_id === propertyId;
}

export async function fetchAdminPropertyInspectServerAudit(
  propertyId: string,
  limit = 20,
): Promise<AdminActionAuditRow[]> {
  const rows = await fetchAdminActionAudit(Math.max(limit, 50));
  return rows.filter((r) => isServerPropertyInspectAuditRow(r, propertyId)).slice(0, limit);
}