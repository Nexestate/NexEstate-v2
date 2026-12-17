import type { PermissionLevel, UserRole } from '../../types';
import type { Lease, PropertyWithUnits, Tenant } from '../../types/domain';
import {
  canViewAdminPropertyDrilldown,
  resolveAdminPropertyAccess,
  type AdminPropertyAccess,
} from '../adminPropertyAccess';
import { fetchLeasesForProperties, fetchTenantsForProperties } from './leasesService';
import { fetchProperty } from './propertiesService';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type AdminPropertyShareSnippet = {
  id: string;
  shared_with_name: string;
  shared_with_email: string;
  permission_level: PermissionLevel;
  created_at: string;
};

export type AdminPropertyDrilldown = {
  property: PropertyWithUnits;
  leases: Lease[];
  tenants: Tenant[];
  shares: AdminPropertyShareSnippet[];
  access: AdminPropertyAccess;
  brokerLabel: string | null;
  loadWarnings: string[];
};

async function loadSection<T>(
  label: string,
  fn: () => Promise<T>,
  fallback: T,
): Promise<{ value: T; warning?: string }> {
  try {
    return { value: await fn() };
  } catch (err) {
    const message =
      err instanceof ServiceError ? err.message : err instanceof Error ? err.message : 'שגיאה';
    return { value: fallback, warning: `${label}: ${message}` };
  }
}

async function fetchActorSharePermission(
  propertyId: string,
  actorId: string,
): Promise<PermissionLevel | null> {
  if (isDemoMode()) return null;

  const client = requireSupabase();
  const { data, error } = await client
    .from('property_shares')
    .select('permission_level, can_edit, can_share')
    .eq('property_id', propertyId)
    .eq('shared_with', actorId)
    .maybeSingle();

  throwIfError(error);
  if (!data) return null;

  const level = data.permission_level as string | null;
  if (level === 'view' || level === 'edit' || level === 'admin') return level;
  if (data.can_share) return 'admin';
  if (data.can_edit) return 'edit';
  return 'view';
}

async function fetchPropertyShareSnippets(propertyId: string): Promise<AdminPropertyShareSnippet[]> {
  if (isDemoMode()) return [];

  const client = requireSupabase();
  const { data, error } = await client
    .from('property_shares')
    .select('id, shared_with, permission_level, created_at')
    .eq('property_id', propertyId)
    .order('created_at', { ascending: false })
    .limit(20);

  throwIfError(error);
  const rows = data ?? [];
  const userIds = [...new Set(rows.map((r) => r.shared_with as string).filter(Boolean))];
  const profiles = new Map<string, { full_name: string; email: string }>();

  if (userIds.length) {
    const { data: profileRows, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, email')
      .in('id', userIds);
    throwIfError(profileError);
    for (const p of profileRows ?? []) {
      profiles.set(p.id as string, {
        full_name: (p.full_name as string) ?? '—',
        email: (p.email as string) ?? '',
      });
    }
  }

  return rows.map((row) => {
    const profile = row.shared_with ? profiles.get(row.shared_with as string) : undefined;
    const level = row.permission_level as PermissionLevel | null;
    return {
      id: row.id as string,
      shared_with_name: profile?.full_name ?? '—',
      shared_with_email: profile?.email ?? '',
      permission_level: level === 'edit' || level === 'admin' ? level : 'view',
      created_at: row.created_at as string,
    };
  });
}

async function fetchBrokerLabel(brokerId: string | null | undefined): Promise<string | null> {
  if (!brokerId || isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('full_name, email')
    .eq('id', brokerId)
    .maybeSingle();
  throwIfError(error);
  if (!data) return null;
  const name = (data.full_name as string) || (data.email as string);
  return name || null;
}

export async function loadAdminPropertyDrilldown(
  propertyId: string,
  actor: { id: string; role: UserRole | undefined },
): Promise<AdminPropertyDrilldown | null> {
  if (!propertyId?.trim()) {
    throw new ServiceError('מזהה נכס חסר.', 'INVALID_ID');
  }

  const property = await fetchProperty(propertyId);
  if (!property) return null;

  const sharedPermission = await fetchActorSharePermission(propertyId, actor.id);

  const access = resolveAdminPropertyAccess({
    actorId: actor.id,
    actorRole: actor.role,
    property,
    sharedPermission,
  });

  if (!canViewAdminPropertyDrilldown(access)) {
    throw new ServiceError('אין הרשאת צפייה לנכס זה ממרחב האדמין.', 'FORBIDDEN');
  }

  const [leasesPart, tenantsPart, sharesPart, brokerPart] = await Promise.all([
    loadSection('חוזים', () => fetchLeasesForProperties([propertyId]), [] as Lease[]),
    loadSection('שוכרים', () => fetchTenantsForProperties([propertyId]), [] as Tenant[]),
    loadSection('שיתופים', () => fetchPropertyShareSnippets(propertyId), [] as AdminPropertyShareSnippet[]),
    loadSection('מתווך', () => fetchBrokerLabel(property.broker_id), null as string | null),
  ]);

  const loadWarnings = [leasesPart, tenantsPart, sharesPart, brokerPart]
    .map((p) => p.warning)
    .filter((w): w is string => Boolean(w));

  return {
    property,
    leases: leasesPart.value,
    tenants: tenantsPart.value,
    shares: sharesPart.value,
    access,
    brokerLabel: brokerPart.value,
    loadWarnings,
  };
}