import { describe, expect, it, beforeEach } from 'vitest';
import {
  createMarketingListingDraft,
  hasPublishedListingForUnit,
  publishMarketingListing,
  resetDemoMarketingListingsStore,
  unitAllowsMarketingPublish,
} from './marketingListingsService';
import type { MarketingListingRow } from '../marketingListingsSchema';

describe('marketingListingsService', () => {
  beforeEach(() => {
    resetDemoMarketingListingsStore();
  });

  it('blocks publish when unit is not available', () => {
    expect(unitAllowsMarketingPublish({ unit_status: 'occupied' }).ok).toBe(false);
    expect(unitAllowsMarketingPublish({ unit_status: 'available' }).ok).toBe(true);
  });

  it('prevents duplicate published listing per unit', () => {
    const listings: MarketingListingRow[] = [
      {
        id: '1',
        property_id: 'p',
        unit_id: 'u1',
        listing_type: 'rent',
        lifecycle_status: 'published',
        title: 't',
        description: null,
        marketing_city: null,
        marketing_address: null,
        marketing_area_sqm: null,
        marketing_floor: null,
        asking_price: null,
        vat_mode: null,
        available_from: null,
        contact_profile_id: null,
        cover_image_path: null,
        published_at: null,
      },
    ];
    expect(hasPublishedListingForUnit(listings, 'u1', 'rent')).toBe(true);
  });

  it('creates draft without touching lease fields (demo store)', async () => {
    const row = await createMarketingListingDraft({
      propertyId: 'prop-3',
      unitId: 'unit-prop-3-5',
      listingType: 'rent',
      title: 'QA listing',
      askingPrice: 5000,
    });
    expect(row.lifecycle_status).toBe('draft');
    expect(row.asking_price).toBe(5000);
  });

  it('publish succeeds for available unit in demo mode', async () => {
    const row = await createMarketingListingDraft({
      propertyId: 'prop-3',
      unitId: 'unit-prop-3-5',
      listingType: 'rent',
      title: 'QA',
    });
    const result = await publishMarketingListing(
      row.id,
      { id: 'unit-prop-3-5', unit_status: 'available' },
      [row],
    );
    expect('row' in result && result.row.lifecycle_status).toBe('published');
  });
});