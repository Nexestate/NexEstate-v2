import { pngBuffer, serviceClient, suffix } from './helpers';

const BUCKET = 'marketing-listing-images';

export async function seedMarketingListingWithImages(
  brokerId: string,
  title: string,
  imageCount = 2,
  imageBuffers?: Buffer[],
): Promise<{ listingId: string; propertyId: string; imageRowCount: number }> {
  const admin = serviceClient();
  const tag = suffix();
  const { data: prop } = await admin
    .from('properties')
    .insert({
      title: `VS prop ${tag}`,
      address: 'רחוב 1',
      city: 'תל אביב',
      broker_id: brokerId,
      owner_id: brokerId,
      created_by: brokerId,
      price: 1_200_000,
      visibility: 'private',
      kind: 'apartment',
      status: 'for_sale',
    })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({
      property_id: prop!.id,
      broker_id: brokerId,
      unit_number: `VS-${tag}`,
      unit_status: 'available',
    })
    .select('id')
    .single();
  const { data: listing } = await admin
    .from('marketing_listings')
    .insert({
      property_id: prop!.id,
      unit_id: unit!.id,
      listing_type: 'sale',
      lifecycle_status: 'draft',
      title,
      marketing_city: 'תל אביב',
      asking_price: 1_200_000,
    })
    .select('id')
    .single();
  const listingId = listing!.id as string;

  for (let i = 0; i < imageCount; i++) {
    const path = `${listingId}/vs-${tag}-${i}.png`;
    const body = imageBuffers?.[i] ?? pngBuffer();
    const { error: upErr } = await admin.storage.from(BUCKET).upload(path, body, {
      contentType: 'image/png',
      upsert: true,
    });
    if (upErr) throw upErr;
    const { error: rowErr } = await admin.from('marketing_listing_images').insert({
      listing_id: listingId,
      storage_path: path,
      sort_order: i,
    });
    if (rowErr) throw rowErr;
  }

  const { count } = await admin
    .from('marketing_listing_images')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId);
  return { listingId, propertyId: prop!.id as string, imageRowCount: count ?? imageCount };
}