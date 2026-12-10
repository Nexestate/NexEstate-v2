/** ב-DB: legacy URL ציבורי, או nexestate-private:{propertyId}/{file} */

export const PRIVATE_REF_PREFIX = 'nexestate-private:';
export const PRIVATE_BUCKET = 'property-media-private';

export type ParsedPropertyImageRef =
  | { kind: 'external'; url: string }
  | { kind: 'legacy-public'; url: string; path: string }
  | { kind: 'private'; path: string; propertyId: string };

export function encodePrivatePropertyImageRef(propertyId: string, objectPath: string): string {
  const normalized = objectPath.startsWith(`${propertyId}/`) ? objectPath : `${propertyId}/${objectPath}`;
  return `${PRIVATE_REF_PREFIX}${normalized}`;
}

export function parsePropertyImageRef(value: string): ParsedPropertyImageRef {
  if (!value) return { kind: 'external', url: '' };
  if (value.startsWith(PRIVATE_REF_PREFIX)) {
    const path = value.slice(PRIVATE_REF_PREFIX.length);
    const propertyId = path.split('/')[0] ?? '';
    return { kind: 'private', path, propertyId };
  }
  if (/^https?:\/\//i.test(value)) {
    const legacy = extractLegacyPublicPath(value);
    if (legacy) return { kind: 'legacy-public', url: value, path: legacy };
    return { kind: 'external', url: value };
  }
  return { kind: 'external', url: value };
}

function extractLegacyPublicPath(publicUrl: string): string | null {
  const marker = '/object/public/property-images/';
  const idx = publicUrl.indexOf(marker);
  if (idx < 0) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length));
}

export function isPrivatePropertyImageRef(value: string): boolean {
  return value.startsWith(PRIVATE_REF_PREFIX);
}