import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export type MarketingListingPerformance = {
  listingId: string;
  title: string;
  lifecycleStatus: string;
  listingType: 'sale' | 'rent';
  views: number;
  videoStarts: number;
  contactClicks: number;
  shares: number;
  leads: number;
};

export type MarketingPerformanceTotals = Omit<
  MarketingListingPerformance,
  'listingId' | 'title' | 'lifecycleStatus' | 'listingType'
>;

export const PERFORMANCE_PERIODS = [7, 30, 90] as const;
export type PerformancePeriodDays = (typeof PERFORMANCE_PERIODS)[number];

export async function fetchMyMarketingPerformance(
  days: PerformancePeriodDays,
  now: Date = new Date(),
): Promise<MarketingListingPerformance[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const { data, error } = await client.rpc('my_marketing_listing_performance', { p_since: since });
  throwIfError(error);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    listingId: r.listing_id as string,
    title: r.title as string,
    lifecycleStatus: r.lifecycle_status as string,
    listingType: r.listing_type as 'sale' | 'rent',
    views: Number(r.views ?? 0),
    videoStarts: Number(r.video_starts ?? 0),
    contactClicks: Number(r.contact_clicks ?? 0),
    shares: Number(r.shares ?? 0),
    leads: Number(r.leads ?? 0),
  }));
}

export function sumPerformance(rows: MarketingListingPerformance[]): MarketingPerformanceTotals {
  return rows.reduce(
    (t, r) => ({
      views: t.views + r.views,
      videoStarts: t.videoStarts + r.videoStarts,
      contactClicks: t.contactClicks + r.contactClicks,
      shares: t.shares + r.shares,
      leads: t.leads + r.leads,
    }),
    { views: 0, videoStarts: 0, contactClicks: 0, shares: 0, leads: 0 },
  );
}

/** Below this many unique views a rate is noise (1 view + 1 lead = "100%"). */
export const MIN_VIEWS_FOR_RATE = 30;

/** Leads per 100 unique views; null until there is enough traffic for the rate to mean anything. */
export function leadRatePer100Views(t: Pick<MarketingPerformanceTotals, 'views' | 'leads'>): number | null {
  if (t.views < MIN_VIEWS_FOR_RATE) return null;
  return Math.round((t.leads / t.views) * 1000) / 10;
}
