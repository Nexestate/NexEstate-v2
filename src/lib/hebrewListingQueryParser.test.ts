import { describe, expect, it } from 'vitest';
import { parseHebrewListingQuery } from './hebrewListingQueryParser';

describe('parseHebrewListingQuery', () => {
  it('does not infer optional features or turn a minimum into a ceiling', () => {
    expect(parseHebrewListingQuery('מחסן').industrialTruckAccess).toBeUndefined();
    expect(parseHebrewListingQuery('חנות').storeDisplayWindow).toBeUndefined();
    expect(parseHebrewListingQuery('דירה עם מחסן דירתי').subtype).toBe('apartment');
    expect(parseHebrewListingQuery('משרד מעל 4 אלף שקל')).toMatchObject({ minPrice: 4000, maxPrice: undefined });
    expect(parseHebrewListingQuery('דירה עד 2.5 מיליון').maxPrice).toBe(2500000);
  });

  it('parses rooms city budget and amenities', () => {
    const p = parseHebrewListingQuery('דירת 4 חדרים בכרמיאל עד מיליון וחצי עם חניה ומעלית');
    expect(p.city).toBe('כרמיאל');
    expect(p.minRooms).toBe(4);
    expect(p.maxPrice).toBe(1_500_000);
    expect(p.amenityHints.map((a) => a.key)).toContain('parking');
    expect(p.amenityHints.map((a) => a.key)).toContain('elevator');
  });

  it('parses office rent and commercial flags', () => {
    const p = parseHebrewListingQuery('משרד להשכרה בחיפה עד 5,000 שקל בחודש עם חניה ומעלית');
    expect(p.listingType).toBe('rent');
    expect(p.city).toBe('חיפה');
    expect(p.subtype).toBe('office');
    expect(p.maxPrice).toBe(5000);
  });

  it('parses warehouse truck access', () => {
    const p = parseHebrewListingQuery('מחסן עם גישה למשאית');
    expect(p.subtype).toBe('warehouse');
    expect(p.industrialTruckAccess).toBe(true);
  });

  it('parses commercial, investment, and contractor intent', () => {
    expect(parseHebrewListingQuery('פנטהאוז למכירה בירושלים').subtype).toBe('penthouse');
    expect(parseHebrewListingQuery('נכס מניב להשקעה בבאר שבע').subtype).toBe('income_property');
    expect(parseHebrewListingQuery('דירה מקבלן בנתניה').condition).toBe('new_from_contractor');
    expect(parseHebrewListingQuery('משרד מעל 4000 שקל בחיפה').minPrice).toBe(4000);
  });
});
