import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export type ClientListingOfferStatus = 'offered' | 'dismissed';

export type ClientListingOfferRow = {
  id: string;
  clientId: string;
  listingId: string;
  brokerId: string;
  status: ClientListingOfferStatus;
  note: string | null;
  offeredAt: string;
};

export async function fetchClientListingOffers(clientId: string): Promise<ClientListingOfferRow[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('client_listing_offers')
    .select('id, client_id, listing_id, broker_id, status, note, offered_at')
    .eq('client_id', clientId)
    .order('offered_at', { ascending: false });
  throwIfError(error);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      clientId: r.client_id as string,
      listingId: r.listing_id as string,
      brokerId: r.broker_id as string,
      status: r.status as ClientListingOfferStatus,
      note: (r.note as string | null) ?? null,
      offeredAt: r.offered_at as string,
    };
  });
}

export async function recordClientListingOffer(input: {
  clientId: string;
  listingId: string;
  brokerId: string;
  note?: string;
}): Promise<ClientListingOfferRow> {
  if (isDemoMode()) {
    return {
      id: 'demo-offer',
      clientId: input.clientId,
      listingId: input.listingId,
      brokerId: input.brokerId,
      status: 'offered',
      note: input.note ?? null,
      offeredAt: new Date().toISOString(),
    };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('client_listing_offers')
    .upsert(
      {
        client_id: input.clientId,
        listing_id: input.listingId,
        broker_id: input.brokerId,
        status: 'offered',
        note: input.note?.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'client_id,listing_id' },
    )
    .select('id, client_id, listing_id, broker_id, status, note, offered_at')
    .single();
  throwIfError(error);
  const r = data as Record<string, unknown>;
  return {
    id: r.id as string,
    clientId: r.client_id as string,
    listingId: r.listing_id as string,
    brokerId: r.broker_id as string,
    status: r.status as ClientListingOfferStatus,
    note: (r.note as string | null) ?? null,
    offeredAt: r.offered_at as string,
  };
}

export async function dismissClientListingOffer(offerId: string): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client
    .from('client_listing_offers')
    .update({ status: 'dismissed', updated_at: new Date().toISOString() })
    .eq('id', offerId);
  throwIfError(error);
}