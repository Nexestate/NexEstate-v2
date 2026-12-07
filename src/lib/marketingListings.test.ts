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
    visibility: 'private',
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

  it('requires public visibility for marketing intent', () => {
    expect(hasExplicitMarketingIntent(base({ status: 'for_rent', visibility: 'private' }))).toBe(
      false,
    );
    expect(hasExplicitMarketingIntent(base({ status: 'for_rent', visibility: 'public' }))).toBe(
      true,
    );
    expect(hasExplicitMarketingIntent(base({ status: 'for_sale', visibility: 'off_market' }))).toBe(
      true,
    );
    expect(hasExplicitMarketingIntent(base({ status: 'sold', visibility: 'public' }))).toBe(false);
  });

  it('filters marketing listings only with explicit intent', () => {
    const list = [
      base({ id: 'a', visibility: 'private', status: 'for_rent' }),
      base({ id: 'b', visibility: 'public', status: 'for_rent' }),
    ];
    expect(filterMarketingListings(list).map((p) => p.id)).toEqual(['b']);
  });
});