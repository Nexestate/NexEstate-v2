import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export type MarketingListingPerformance = {
  listingId: string;
  title: string;
  lifecycleStatus: string;
  listingType: 'sale' | 'rent';
  views: number;
  uniqueSessions: number;
  videoStarts: number;
  videoCompletes: number;
  contactClicks: number;
  shares: number;
  favorites: number;
  leadSubmits: number;
  leads: number;
};

export type MarketingPerformanceTotals = Omit<
  MarketingListingPerformance,
  'listingId' | 'title' | 'lifecycleStatus' | 'listingType'
>;

export type AgencyBrokerPerformance = {
  brokerUserId: string;
  displayName: string;
  views: number;
  uniqueSessions: number;
  videoStarts: number;
  videoCompletes: number;
  contactClicks: number;
  leads: number;
};

export type MarketingPerformanceBundle = {
  current: MarketingListingPerformance[];
  previous: MarketingListingPerformance[];
  agencyId: string | null;
  agencyBrokers: AgencyBrokerPerformance[];
};

export const PERFORMANCE_PERIODS = [7, 30, 90] as const;
export type PerformancePeriodDays = (typeof PERFORMANCE_PERIODS)[number];

function mapRow(r: Record<string, unknown>): MarketingListingPerformance {
  return {
    listingId: r.listing_id as string,
    title: r.title as string,
    lifecycleStatus: r.lifecycle_status as string,
    listingType: r.listing_type as 'sale' | 'rent',
    views: Number(r.views ?? 0),
    uniqueSessions: Number(r.unique_sessions ?? 0),
    videoStarts: Number(r.video_starts ?? 0),
    videoCompletes: Number(r.video_completes ?? 0),
    contactClicks: Number(r.contact_clicks ?? 0),
    shares: Number(r.shares ?? 0),
    favorites: Number(r.favorites ?? 0),
    leadSubmits: Number(r.lead_submits ?? 0),
    leads: Number(r.leads ?? 0),
  };
}

async function fetchPerformanceWindow(
  sinceIso: string,
  untilIso: string,
): Promise<MarketingListingPerformance[]> {
  const { data, error } = await requireSupabase().rpc('my_marketing_listing_performance', {
    p_since: sinceIso,
    p_until: untilIso,
  });
  throwIfError(error);
  return ((data ?? []) as Record<string, unknown>[]).map(mapRow);
}

async function fetchOwnedAgencyId(): Promise<string | null> {
  const client = requireSupabase();
  const { data: user } = await client.auth.getUser();
  const uid = user.user?.id;
  if (!uid) return null;
  const { data, error } = await client
    .from('agency_public_profiles')
    .select('id')
    .eq('owner_user_id', uid)
    .maybeSingle();
  if (error) return null;
  return (data?.id as string | undefined) ?? null;
}

async function fetchAgencyBrokers(
  agencyId: string,
  sinceIso: string,
  untilIso: string,
): Promise<AgencyBrokerPerformance[]> {
  const { data, error } = await requireSupabase().rpc('agency_marketing_performance', {
    p_agency_profile_id: agencyId,
    p_since: sinceIso,
    p_until: untilIso,
  });
  if (error) return [];
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    brokerUserId: r.broker_user_id as string,
    displayName: r.display_name as string,
    views: Number(r.views ?? 0),
    uniqueSessions: Number(r.unique_sessions ?? 0),
    videoStarts: Number(r.video_starts ?? 0),
    videoCompletes: Number(r.video_completes ?? 0),
    contactClicks: Number(r.contact_clicks ?? 0),
    leads: Number(r.leads ?? 0),
  }));
}

export async function fetchMyMarketingPerformance(
  days: PerformancePeriodDays,
  now: Date = new Date(),
): Promise<MarketingPerformanceBundle> {
  if (isDemoMode()) {
    return { current: [], previous: [], agencyId: null, agencyBrokers: [] };
  }
  const until = now.toISOString();
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const prevUntil = since;
  const prevSince = new Date(now.getTime() - days * 2 * 86_400_000).toISOString();

  const [current, previous, agencyId] = await Promise.all([
    fetchPerformanceWindow(since, until),
    fetchPerformanceWindow(prevSince, prevUntil),
    fetchOwnedAgencyId(),
  ]);

  const agencyBrokers =
    agencyId != null ? await fetchAgencyBrokers(agencyId, since, until) : [];

  return { current, previous, agencyId, agencyBrokers };
}

export function sumPerformance(rows: MarketingListingPerformance[]): MarketingPerformanceTotals {
  return rows.reduce(
    (t, r) => ({
      views: t.views + r.views,
      uniqueSessions: t.uniqueSessions + r.uniqueSessions,
      videoStarts: t.videoStarts + r.videoStarts,
      videoCompletes: t.videoCompletes + r.videoCompletes,
      contactClicks: t.contactClicks + r.contactClicks,
      shares: t.shares + r.shares,
      favorites: t.favorites + r.favorites,
      leadSubmits: t.leadSubmits + r.leadSubmits,
      leads: t.leads + r.leads,
    }),
    {
      views: 0,
      uniqueSessions: 0,
      videoStarts: 0,
      videoCompletes: 0,
      contactClicks: 0,
      shares: 0,
      favorites: 0,
      leadSubmits: 0,
      leads: 0,
    },
  );
}

export function periodDelta(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Below this many unique views a rate is noise (1 view + 1 lead = "100%"). */
export const MIN_VIEWS_FOR_RATE = 30;

/** Leads per 100 unique sessions; null until there is enough traffic for the rate to mean anything. */
export function leadRatePer100Views(t: Pick<MarketingPerformanceTotals, 'uniqueSessions' | 'leads'>): number | null {
  if (t.uniqueSessions < MIN_VIEWS_FOR_RATE) return null;
  return Math.round((t.leads / t.uniqueSessions) * 1000) / 10;
}