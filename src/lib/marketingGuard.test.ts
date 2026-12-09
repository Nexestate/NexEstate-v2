import { describe, expect, it } from 'vitest';
import {
  canPublishWholeBuildingAsListing,
  isPubliclySearchableListing,
  sanitizeManagedPropertyUpdate,
} from './marketingGuard';

describe('marketingGuard', () => {
  it('strips featured and marketing status from managed saves', () => {
    const out = sanitizeManagedPropertyUpdate({
      title: 'x',
      featured: true,
      status: 'for_rent',
      visibility: 'public',
    });
    expect(out.featured).toBe(false);
    expect(out.status).toBeUndefined();
    expect(out.visibility).toBe('private');
  });

  it('blocks whole-building publish when many units occupied', () => {
    const res = canPublishWholeBuildingAsListing({
      units: [
        { id: '1', unit_status: 'occupied' } as never,
        { id: '2', unit_status: 'occupied' } as never,
      ],
    });
    expect(res.ok).toBe(false);
  });

  it('public search requires featured plus visibility', () => {
    expect(
      isPubliclySearchableListing({ featured: true, visibility: 'public', status: 'for_rent' }),
    ).toBe(true);
    expect(
      isPubliclySearchableListing({ featured: false, visibility: 'public', status: 'for_rent' }),
    ).toBe(false);
  });
});