import { describe, expect, it } from 'vitest';
import {
  explainListingForClient,
  type BrokerListingForMatch,
  type ClientProfileForMatch,
} from './clientMatchExplain';
import { MARKETING_ATTR_SCHEMA_VERSION } from './marketingListingAttributes';

const baseListing: BrokerListingForMatch = {
  id: 'l1',
  title: 'דירה במרכז',
  listingType: 'sale',
  city: 'תל אביב',
  region: 'מרכז',
  neighborhood: 'רמת אביב',
  askingPrice: 2_500_000,
  areaSqm: 85,
  attributes: {
    schemaVersion: MARKETING_ATTR_SCHEMA_VERSION,
    subtype: 'apartment',
    rooms: 4,
    amenities: { parking: true, elevator: false, mamad: true, balcony: true },
  },
};

const baseClient: ClientProfileForMatch = {
  type: 'buyer',
  budget_max: 3_000_000,
  preferred_cities: ['תל אביב'],
  min_rooms: 3,
  min_area: 70,
};

describe('clientMatchExplain', () => {
  it('excludes wrong deal type entirely', () => {
    const rentListing = { ...baseListing, listingType: 'rent' as const };
    const out = explainListingForClient(
      { ...baseClient, matching_preferences: { schemaVersion: 1, dealType: 'sale' } },
      rentListing,
    );
    expect(out).toBeNull();
  });

  it('distinguishes missing data from mismatch on required amenity', () => {
    const client: ClientProfileForMatch = {
      ...baseClient,
      matching_preferences: { schemaVersion: 1, requiredAmenities: ['elevator'] },
    };
    expect(explainListingForClient(client, baseListing)).toBeNull();

    const unknownAttrs: BrokerListingForMatch = {
      ...baseListing,
      attributes: {
        schemaVersion: MARKETING_ATTR_SCHEMA_VERSION,
        subtype: 'apartment',
        rooms: 4,
        amenities: {},
      },
    };
    const partial = explainListingForClient(client, unknownAttrs);
    expect(partial).not.toBeNull();
    expect(partial!.unknown.some((u) => u.includes('מעלית'))).toBe(true);
    expect(partial!.gaps.length).toBe(0);
  });

  it('hard-excludes over budget', () => {
    const expensive = { ...baseListing, askingPrice: 4_000_000 };
    expect(explainListingForClient(baseClient, expensive)).toBeNull();
  });

  it('reports strong fit when criteria met', () => {
    const out = explainListingForClient(baseClient, baseListing);
    expect(out).not.toBeNull();
    expect(out!.fitLevel).toBe('strong');
    expect(out!.met.some((m) => m.includes('מחיר'))).toBe(true);
  });
});