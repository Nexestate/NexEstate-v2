import { describe, expect, it } from 'vitest';
import { leadRatePer100Views, sumPerformance, type MarketingListingPerformance } from './marketingPerformanceService';

const row = (over: Partial<MarketingListingPerformance>): MarketingListingPerformance => ({
  listingId: 'x',
  title: 't',
  lifecycleStatus: 'published',
  listingType: 'sale',
  views: 0,
  uniqueSessions: 0,
  videoStarts: 0,
  videoCompletes: 0,
  contactClicks: 0,
  shares: 0,
  favorites: 0,
  leadSubmits: 0,
  leads: 0,
  ...over,
});

describe('marketing performance', () => {
  it('sums real counts across listings', () => {
    expect(
      sumPerformance([
        row({ views: 10, uniqueSessions: 8, contactClicks: 3, leads: 1 }),
        row({ views: 5, uniqueSessions: 4, videoStarts: 2 }),
      ]),
    ).toEqual({
      views: 15,
      uniqueSessions: 12,
      videoStarts: 2,
      videoCompletes: 0,
      contactClicks: 3,
      shares: 0,
      favorites: 0,
      leadSubmits: 0,
      leads: 1,
    });
  });

  it('contact clicks never count as leads', () => {
    expect(sumPerformance([row({ contactClicks: 7 })]).leads).toBe(0);
  });

  it('has no lead rate on tiny samples', () => {
    expect(leadRatePer100Views({ uniqueSessions: 0, leads: 2 })).toBeNull();
    expect(leadRatePer100Views({ uniqueSessions: 1, leads: 1 })).toBeNull();
    expect(leadRatePer100Views({ uniqueSessions: 40, leads: 1 })).toBe(2.5);
  });
});