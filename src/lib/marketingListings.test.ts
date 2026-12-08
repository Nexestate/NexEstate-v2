import { describe, expect, it } from 'vitest';
import {
  filterMarketingListings,
  hasExplicitMarketingIntent,
  isMarketingListingStatus,
} from './marketingListings';
import type { PropertyWithUnits } from '../types/domain';

const base = (overrides: Partial<PropertyWithUnits>): PropertyWithUnits =>
  ({
    id: '1',
    title: 't',
    address: 'a',
    city: 'c',
    kind: 'commercial',
    status: 'for_rent',
    featured: false,
    units: [],
    totalUnits: 0,
    occupiedUnits: 0,
    monthlyIncome: 0,
    ...overrides,
  }) as PropertyWithUnits;

describe('marketingListings', () => {
  it('recognizes sale/rent statuses', () => {
    expect(isMarketingListingStatus('for_sale')).toBe(true);
    expect(isMarketingListingStatus('sold')).toBe(false);
  });

  it('requires featured flag for marketing intent', () => {
    expect(hasExplicitMarketingIntent(base({ status: 'for_rent', featured: false }))).toBe(false);
    expect(
      hasExplicitMarketingIntent(base({ status: 'for_rent', featured: true, visibility: 'private' })),
    ).toBe(true);
    expect(hasExplicitMarketingIntent(base({ status: 'sold', featured: true }))).toBe(false);
  });

  it('filters marketing listings only with featured publish', () => {
    const list = [
      base({ id: 'a', featured: false, status: 'for_rent' }),
      base({ id: 'b', featured: true, status: 'for_sale' }),
    ];
    expect(filterMarketingListings(list).map((p) => p.id)).toEqual(['b']);
  });
});