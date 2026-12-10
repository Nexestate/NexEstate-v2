import { expect } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MARKETING_ATTR_SCHEMA_VERSION } from '../src/lib/marketingListingAttributes';

export async function seedPublishedListing(
  admin: SupabaseClient,
  brokerId: string,
  tag: string,
  opts?: {
    title?: string;
    city?: string;
    price?: number;
    rooms?: number;
    lifecycle?: 'published' | 'paused' | 'sold' | 'rented';
    elevator?: boolean;
  },
) {
  const title = opts?.title ?? `מודעת ${tag}`;
  const prop = await admin
    .from('properties')
    .insert({
      title: `נכס ${tag}`,
      address: 'רחוב 1',
      city: opts?.city ?? 'תל אביב',
      broker_id: brokerId,
      owner_id: brokerId,
      price: opts?.price ?? 2_000_000,
      visibility: 'private',
      kind: 'apartment',
      status: 'for_sale',
      created_by: brokerId,
    })
    .select('id')
    .single();
  expect(prop.error).toBeNull();

  const unit = await admin
    .from('property_units')
    .insert({
      property_id: prop.data!.id,
      broker_id: brokerId,
      unit_number: `U-${tag}`,
      unit_status: 'available',
    })
    .select('id')
    .single();
  expect(unit.error).toBeNull();

  const listing = await admin
    .from('marketing_listings')
    .insert({
      property_id: prop.data!.id,
      unit_id: unit.data!.id,
      listing_type: 'sale',
      title,
      lifecycle_status: opts?.lifecycle ?? 'published',
      created_by: brokerId,
      marketing_city: opts?.city ?? 'תל אביב',
      marketing_region: 'מרכז',
      asking_price: opts?.price ?? 2_000_000,
      marketing_area_sqm: 90,
      attributes: {
        schemaVersion: MARKETING_ATTR_SCHEMA_VERSION,
        subtype: 'apartment',
        rooms: opts?.rooms ?? 4,
        amenities: {
          parking: true,
          mamad: true,
          elevator: opts?.elevator === false ? false : true,
        },
      },
    })
    .select('id')
    .single();
  expect(listing.error).toBeNull();
  return { listingId: listing.data!.id as string, title };
}

export async function seedDemandClient(
  admin: SupabaseClient,
  brokerId: string,
  tag: string,
  prefs?: Record<string, unknown>,
) {
  const clientName = `קונה ${tag}`;
  const client = await admin
    .from('clients')
    .insert({
      broker_id: brokerId,
      full_name: clientName,
      type: 'buyer',
      budget_max: 2_500_000,
      preferred_cities: ['תל אביב'],
      min_rooms: 3,
      matching_preferences: {
        schemaVersion: 1,
        dealType: 'sale',
        regions: ['מרכז'],
        ...prefs,
      },
    })
    .select('id, full_name, matching_preferences')
    .single();
  expect(client.error).toBeNull();
  return { clientId: client.data!.id as string, clientName, row: client.data! };
}