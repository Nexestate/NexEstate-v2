import type { PermissionLevel, UserRole } from '../../types';
import type { Lease, PropertyWithUnits, Tenant } from '../../types/domain';
import {
  resolveAdminPropertyAccess,
  type AdminPropertyAccess,
} from '../adminPropertyAccess';
import { fetchLeasesForProperties, fetchTenantsForProperties } from './leasesService';
import { fetchProperty } from './propertiesService';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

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
};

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
  const property = await fetchProperty(propertyId);
  if (!property) return null;

  const [leases, tenants, shares, sharedPermission, brokerLabel] = await Promise.all([
    fetchLeasesForProperties([propertyId]),
    fetchTenantsForProperties([propertyId]),
    fetchPropertyShareSnippets(propertyId),
    fetchActorSharePermission(propertyId, actor.id),
    fetchBrokerLabel(property.broker_id),
  ]);

  const access = resolveAdminPropertyAccess({
    actorId: actor.id,
    actorRole: actor.role,
    property,
    sharedPermission,
  });

  return { property, leases, tenants, shares, access, brokerLabel };
}