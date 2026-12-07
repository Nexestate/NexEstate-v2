import { describe, expect, it } from 'vitest';
import { filterMarketingListings, isMarketingListingStatus } from './marketingListings';
import type { PropertyWithUnits } from '../types/domain';

const base = (status: string): PropertyWithUnits =>
  ({
    id: '1',
    title: 't',
    address: 'a',
    city: 'c',
    kind: 'commercial',
    status,
    units: [],
    totalUnits: 0,
    occupiedUnits: 0,
    monthlyIncome: 0,
  }) as PropertyWithUnits;

describe('marketingListings', () => {
  it('treats for_sale and for_rent as marketing', () => {
    expect(isMarketingListingStatus('for_sale')).toBe(true);
    expect(isMarketingListingStatus('for_rent')).toBe(true);
    expect(isMarketingListingStatus('sold')).toBe(false);
  });

  it('filters marketing listings only', () => {
    const list = [base('for_rent'), base('sold'), base('for_sale')];
    expect(filterMarketingListings(list).map((p) => p.status)).toEqual(['for_rent', 'for_sale']);
  });
});