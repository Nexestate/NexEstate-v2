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
});