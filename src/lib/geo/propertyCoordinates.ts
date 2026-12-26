export type PropertyCoordinateInput = {
  lat?: number | null;
  lng?: number | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type ResolvedPropertyCoordinates = {
  lat: number;
  lng: number;
  source: 'lat_lng' | 'latitude_longitude';
};

function isFiniteCoord(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Reads existing managed-property coordinates. Does not geocode or invent a point. */
export function resolvePropertyCoordinates(
  row: PropertyCoordinateInput,
): ResolvedPropertyCoordinates | null {
  if (isFiniteCoord(row.lat) && isFiniteCoord(row.lng)) {
    return { lat: row.lat, lng: row.lng, source: 'lat_lng' };
  }
  if (isFiniteCoord(row.latitude) && isFiniteCoord(row.longitude)) {
    return { lat: row.latitude, lng: row.longitude, source: 'latitude_longitude' };
  }
  return null;
}
