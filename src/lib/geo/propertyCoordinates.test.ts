import { describe, expect, it } from 'vitest';
import { resolvePropertyCoordinates } from './propertyCoordinates';

describe('resolvePropertyCoordinates', () => {
  it('prefers lat/lng and does not invent a point', () => {
    expect(resolvePropertyCoordinates({ lat: 32.08, lng: 34.78 })).toEqual({
      lat: 32.08,
      lng: 34.78,
      source: 'lat_lng',
    });
    expect(resolvePropertyCoordinates({ latitude: 31.77, longitude: 35.21 })).toEqual({
      lat: 31.77,
      lng: 35.21,
      source: 'latitude_longitude',
    });
    expect(resolvePropertyCoordinates({})).toBeNull();
  });
});
