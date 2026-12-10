import { describe, expect, it } from 'vitest';
import {
  encodePrivatePropertyImageRef,
  parsePropertyImageRef,
  PRIVATE_REF_PREFIX,
} from './propertyImageRefs';

describe('propertyImageRefs', () => {
  it('round-trips private ref', () => {
    const ref = encodePrivatePropertyImageRef('prop-1', 'prop-1/abc.jpg');
    expect(ref.startsWith(PRIVATE_REF_PREFIX)).toBe(true);
    const parsed = parsePropertyImageRef(ref);
    expect(parsed.kind).toBe('private');
    if (parsed.kind === 'private') {
      expect(parsed.propertyId).toBe('prop-1');
      expect(parsed.path).toBe('prop-1/abc.jpg');
    }
  });

  it('parses legacy public url', () => {
    const url =
      'https://x.supabase.co/storage/v1/object/public/property-images/u1/p1/a.jpg';
    const parsed = parsePropertyImageRef(url);
    expect(parsed.kind).toBe('legacy-public');
  });
});