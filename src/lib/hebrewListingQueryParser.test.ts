import { describe, expect, it } from 'vitest';
import { parseHebrewListingQuery } from './hebrewListingQueryParser';

describe('parseHebrewListingQuery', () => {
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
});