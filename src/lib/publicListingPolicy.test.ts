import { describe, expect, it } from 'vitest';
import { clearMarketingListingFields } from './marketingGuard';
import { MARKETING_UNPUBLISH_PATCH_KEYS, rowMatchesPublicPropertySearch } from './publicListingPolicy';

describe('publicListingPolicy', () => {
  it('includes intentional published listings', () => {
    expect(
      rowMatchesPublicPropertySearch({
        featured: true,
        visibility: 'public',
        status: 'for_rent',
      }),
    ).toBe(true);
    expect(
      rowMatchesPublicPropertySearch({
        featured: true,
        visibility: 'auction',
        status: 'for_sale',
      }),
    ).toBe(true);
  });

  it('excludes legacy public-only rows without featured', () => {
    expect(
      rowMatchesPublicPropertySearch({
        featured: false,
        visibility: 'public',
        status: 'for_rent',
      }),
    ).toBe(false);
  });

  it('excludes off-market and managed-private rows', () => {
    expect(
      rowMatchesPublicPropertySearch({
        featured: true,
        visibility: 'off_market',
        status: 'for_rent',
      }),
    ).toBe(false);
    expect(
      rowMatchesPublicPropertySearch({
        featured: false,
        visibility: 'private',
        status: 'for_rent',
      }),
    ).toBe(false);
  });

  it('unpublish touches only marketing exposure fields', () => {
    const patch = clearMarketingListingFields();
    expect(Object.keys(patch).sort()).toEqual([...MARKETING_UNPUBLISH_PATCH_KEYS].sort());
    expect(patch.featured).toBe(false);
    expect(patch.visibility).toBe('private');
  });
});