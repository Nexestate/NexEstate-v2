import { describe, expect, it } from 'vitest';
import { readMarketSearchState, writeMarketSearchParams } from './marketSearchUrl';
import { AMENITY_LABELS } from './marketingListingAttributes';

describe('market search URL state', () => {
  it('round-trips selected amenities, neighborhood and explicit removal of a parsed feature', () => {
    const q = 'מחסן עם גישה למשאית';
    const requiredAmenities = Object.keys(AMENITY_LABELS).slice(0, 2);
    const params = writeMarketSearchParams({ q, filters: {
      ...readMarketSearchState(new URLSearchParams({ q })).filters,
      requiredAmenities, neighborhood: 'מרכז', industrialTruckAccess: false,
    } });
    expect(readMarketSearchState(params).filters).toMatchObject({ requiredAmenities, neighborhood: 'מרכז', industrialTruckAccess: false });
  });
  it('restores manual overrides and cleared filters over a parsed query', () => {
    const q = 'משרד להשכרה בחיפה עד 5000 שקל';
    const filters = readMarketSearchState(new URLSearchParams({ q })).filters;
    const params = writeMarketSearchParams({
      q, filters: { ...filters, city: 'נתניה', listingType: 'sale', maxPrice: undefined, minAreaSqm: 80 },
    });
    expect(readMarketSearchState(params).filters).toMatchObject({
      city: 'נתניה', listingType: 'sale', maxPrice: undefined, minAreaSqm: 80, subtype: 'office',
    });
  });

  it('applies homepage q on first load', () => {
    const state = readMarketSearchState(new URLSearchParams('q=משרד להשכרה בחיפה עד 5000 שקל'));
    expect(state.filters.city).toBe('חיפה');
    expect(state.filters.listingType).toBe('rent');
    expect(state.filters.subtype).toBe('office');
    expect(state.parsedLabels.length).toBeGreaterThan(0);
  });

  it('maps category links and keeps empty query open', () => {
    const offices = readMarketSearchState(new URLSearchParams('category=משרדים'));
    expect(offices.filters.subtype).toBe('office');
    const empty = readMarketSearchState(new URLSearchParams());
    expect(empty.q).toBe('');
    expect(empty.unrecognized).toBe(false);
  });

  it('marks unknown free text without inventing filters', () => {
    const state = readMarketSearchState(new URLSearchParams('q=נכס עם נוף מיוחד מאוד'));
    expect(state.unrecognized).toBe(true);
    expect(state.filters.query).toBe('נכס עם נוף מיוחד מאוד');
  });

  it('writes q and type for refresh and history', () => {
    const params = writeMarketSearchParams({
      q: 'דירה בתל אביב',
      filters: { listingType: 'sale' },
    });
    expect(params.get('q')).toBe('דירה בתל אביב');
    expect(params.get('type')).toBe('sale');
  });
});
