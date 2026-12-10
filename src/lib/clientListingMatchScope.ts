import {
  type ClientListingSearchScope,
  parseClientMatchingPreferences,
  resolveListingSearchScope,
} from './clientMatchingPreferences';
import { coerceMarketingAttributes } from './marketingListingAttributes';
import type { BrokerListingForMatch } from './clientMatchExplain';
import { isDemoMode, requireSupabase, throwIfError } from './services/serviceHelpers';

function mapMarketingRow(r: Record<string, unknown>): BrokerListingForMatch {
  return {
    id: r.id as string,
    title: r.title as string,
    listingType: r.listing_type as 'sale' | 'rent',
    city: (r.marketing_city as string | null) ?? (r.city as string | null) ?? null,
    region: (r.marketing_region as string | null) ?? (r.region as string | null) ?? null,
    neighborhood:
      (r.marketing_neighborhood as string | null) ?? (r.neighborhood as string | null) ?? null,
    askingPrice: (r.asking_price as number | null) ?? null,
    areaSqm: (r.marketing_area_sqm as number | null) ?? (r.area_sqm as number | null) ?? null,
    attributes: coerceMarketingAttributes(r.attributes),
  };
}

function mapPublicRow(r: Record<string, unknown>): BrokerListingForMatch {
  return {
    id: r.id as string,
    title: r.title as string,
    listingType: r.listing_type as 'sale' | 'rent',
    city: (r.city as string | null) ?? null,
    region: (r.region as string | null) ?? null,
    neighborhood: (r.neighborhood as string | null) ?? null,
    askingPrice: (r.asking_price as number | null) ?? null,
    areaSqm: (r.area_sqm as number | null) ?? null,
    attributes: coerceMarketingAttributes(r.attributes),
  };
}

export function scopeFromClientPrefs(
  matching_preferences: unknown,
  override?: ClientListingSearchScope,
): ClientListingSearchScope {
  if (override) return override;
  return resolveListingSearchScope(parseClientMatchingPreferences(matching_preferences));
}

/** Published listings created by this broker only. */
export async function fetchMyPublishedListingsForMatch(
  brokerId: string,
): Promise<BrokerListingForMatch[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .select(
      'id, title, listing_type, marketing_city, marketing_region, marketing_neighborhood, asking_price, marketing_area_sqm, attributes',
    )
    .eq('created_by', brokerId)
    .eq('lifecycle_status', 'published');
  throwIfError(error);
  return (data ?? []).map((row) => mapMarketingRow(row as Record<string, unknown>));
}

/** All marketplace-visible published listings (no private managed fields). */
export async function fetchMarketplaceListingsForMatch(
  limit = 120,
): Promise<BrokerListingForMatch[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_marketing_listings')
    .select(
      'id, title, listing_type, city, region, neighborhood, asking_price, area_sqm, attributes',
    )
    .order('published_at', { ascending: false })
    .limit(limit);
  throwIfError(error);
  return (data ?? []).map((row) => mapPublicRow(row as Record<string, unknown>));
}

/** Brokers in the same agency with explicit consent (includes self when consented). */
export async function fetchAgencyColleagueBrokerIds(brokerId: string): Promise<string[]> {
  if (isDemoMode()) return [brokerId];
  const client = requireSupabase();
  const ids = new Set<string>([brokerId]);

  const { data: ownedAgencies } = await client
    .from('agency_public_profiles')
    .select('id')
    .eq('owner_user_id', brokerId);
  const ownedIds = (ownedAgencies ?? []).map((r) => (r as { id: string }).id);
  if (ownedIds.length) {
    const { data: members } = await client
      .from('agency_public_broker_members')
      .select('broker_user_id')
      .in('agency_profile_id', ownedIds)
      .not('consented_at', 'is', null);
    for (const m of members ?? []) {
      ids.add((m as { broker_user_id: string }).broker_user_id);
    }
  }

  const { data: myMemberships } = await client
    .from('agency_public_broker_members')
    .select('agency_profile_id')
    .eq('broker_user_id', brokerId)
    .not('consented_at', 'is', null);
  const agencyIds = (myMemberships ?? []).map((r) => (r as { agency_profile_id: string }).agency_profile_id);
  if (agencyIds.length) {
    for (const agencyId of agencyIds) {
      const { data: ap } = await client
        .from('agency_public_profiles')
        .select('owner_user_id')
        .eq('id', agencyId)
        .maybeSingle();
      if (ap?.owner_user_id) ids.add(ap.owner_user_id as string);
    }
    const { data: peers } = await client
      .from('agency_public_broker_members')
      .select('broker_user_id')
      .in('agency_profile_id', agencyIds)
      .not('consented_at', 'is', null);
    for (const p of peers ?? []) {
      ids.add((p as { broker_user_id: string }).broker_user_id);
    }
  }

  return [...ids];
}

export async function fetchOfficeListingsForMatch(brokerId: string): Promise<BrokerListingForMatch[]> {
  const colleagueIds = await fetchAgencyColleagueBrokerIds(brokerId);
  if (colleagueIds.length <= 1) {
    return fetchMyPublishedListingsForMatch(brokerId);
  }
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_marketing_listings')
    .select(
      'id, title, listing_type, city, region, neighborhood, asking_price, area_sqm, attributes, broker_user_id',
    )
    .in('broker_user_id', colleagueIds)
    .order('published_at', { ascending: false })
    .limit(120);
  throwIfError(error);
  return (data ?? []).map((row) => mapPublicRow(row as Record<string, unknown>));
}

export async function fetchListingsForClientMatchScope(
  scope: ClientListingSearchScope,
  brokerId: string,
): Promise<BrokerListingForMatch[]> {
  if (scope === 'marketplace') return fetchMarketplaceListingsForMatch();
  if (scope === 'office') return fetchOfficeListingsForMatch(brokerId);
  return fetchMyPublishedListingsForMatch(brokerId);
}