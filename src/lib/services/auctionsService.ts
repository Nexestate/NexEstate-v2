import { DEMO_AUCTIONS, DEMO_LEASES, DEMO_PAYMENTS } from '../../data/demoData';
import { filterAuctionEligibleProperties, isPropertyEligibleForAuction } from '../auctionEligibility';
import { liveAuctionActivationBlocked } from '../auctionLiveBidding';
import type { Auction, Payment, PaymentMethod, PaymentStatus } from '../../types/domain';
import { fetchProperties } from './propertiesService';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type PaymentInsert = {
  lease_id: string;
  amount: number;
  due_date: string;
  status?: PaymentStatus;
  payment_method?: PaymentMethod;
  receipt_number?: string;
  notes?: string;
};

function mapPaymentRow(row: Record<string, unknown>): Payment {
  const lease = row.leases as {
    id?: string;
    property_id?: string;
    unit_id?: string;
    tenant_id?: string;
    tenants?: { full_name?: string } | null;
    properties?: { title?: string } | null;
    property_units?: { unit_number?: string } | null;
  } | null;

  return {
    id: row.id as string,
    tenant_name: lease?.tenants?.full_name ?? '',
    property_title: lease?.properties?.title ?? '',
    property_id: lease?.property_id,
    unit_number: lease?.property_units?.unit_number ?? '',
    unit_id: lease?.unit_id,
    tenant_id: lease?.tenant_id,
    lease_id: lease?.id,
    amount: row.amount as number,
    due_date: (row.due_date as string) ?? (row.payment_date as string),
    status: ((row.payment_status as Payment['status']) ?? 'pending') as Payment['status'],
    payment_method: (row.payment_method as PaymentMethod | null) ?? undefined,
    receipt_number: (row.receipt_number as string | null) ?? undefined,
    notes: (row.notes as string | null) ?? undefined,
    paid_at: (row.paid_at as string | null) ?? undefined,
  };
}

export async function fetchAuctions(): Promise<Auction[]> {
  if (isDemoMode()) return DEMO_AUCTIONS;

  const client = requireSupabase();
  const { data, error } = await client
    .from('auctions')
    .select('*, properties(title)')
    .order('starts_at', { ascending: false });

  throwIfError(error);

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    property_title: (row.properties as { title?: string } | null)?.title ?? '',
    start_price: row.start_price,
    current_bid: row.current_price ?? row.current_bid ?? undefined,
    status: row.status,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
  }));
}

export async function fetchPayments(propertyIds?: string[]): Promise<Payment[]> {
  if (isDemoMode()) {
    return DEMO_PAYMENTS.map((payment) => {
      const lease = DEMO_LEASES.find((l) => l.tenant_name === payment.tenant_name && l.is_active);
      return {
        ...payment,
        property_id: lease?.property_id,
        unit_id: lease?.unit_id,
        tenant_id: lease?.tenant_id,
        lease_id: lease?.id,
      };
    });
  }

  const client = requireSupabase();

  let leaseIds: string[] | undefined;
  if (propertyIds?.length) {
    const { data: leases, error: leasesError } = await client
      .from('leases')
      .select('id')
      .in('property_id', propertyIds);
    if (leasesError) {
      throwIfError(leasesError);
    }
    leaseIds = (leases ?? []).map((l) => l.id as string);
    if (!leaseIds.length) return [];
  }

  let query = client
    .from('lease_payments')
    .select(
      '*, leases(id, property_id, unit_id, tenant_id, tenants(full_name), properties(title), property_units(unit_number))',
    )
    .order('due_date', { ascending: false });

  if (leaseIds) query = query.in('lease_id', leaseIds);

  const { data, error } = await query;
  throwIfError(error);

  return (data ?? []).map((row) => mapPaymentRow(row as Record<string, unknown>));
}

export type AuctionInsert = {
  title: string;
  description?: string | null;
  start_price: number;
  reserve_price?: number | null;
  min_increment?: number | null;
  starts_at: string;
  ends_at: string;
  property_id?: string | null;
  creator_id: string;
  status?: string;
  deal_type?: 'sale' | 'rent';
  participation_terms?: string | null;
};

export async function fetchAuctionEligiblePropertyOptions(
  brokerId: string,
  dealType: import('../auctionEligibility').AuctionDealType = 'sale',
): Promise<Array<{ id: string; title: string }>> {
  const rows = await fetchProperties(brokerId);
  return filterAuctionEligibleProperties(rows, brokerId, dealType).map((p) => ({
    id: p.id,
    title: p.title,
  }));
}

async function assertAuctionPropertyEligible(
  creatorId: string,
  propertyId: string | null | undefined,
  status: string | undefined,
  dealType: 'sale' | 'rent' = 'sale',
): Promise<void> {
  const needsProperty = status === 'active' || status === 'scheduled';
  if (needsProperty && !propertyId) {
    throw new ServiceError('יש לבחור נכס המאושר למכירה פומבית לפני פרסום המכרז.', 'AUCTION_NO_PROPERTY');
  }
  if (!propertyId) return;

  const rows = await fetchProperties(creatorId);
  const property = rows.find((p) => p.id === propertyId);
  if (!property || !isPropertyEligibleForAuction(property, creatorId, dealType)) {
    throw new ServiceError('הנכס שנבחר אינו מאושר למכירה פומבית.', 'AUCTION_PROPERTY_INELIGIBLE');
  }
}

export async function createAuction(payload: AuctionInsert): Promise<string> {
  const status = payload.status ?? 'scheduled';
  if (status === 'active' && liveAuctionActivationBlocked()) {
    throw new ServiceError('מכרז חי אינו זמין כרגע.', 'LIVE_AUCTION_BLOCKED');
  }

  await assertAuctionPropertyEligible(
    payload.creator_id,
    payload.property_id,
    status,
    payload.deal_type ?? 'sale',
  );

  if (isDemoMode()) {
    const id = `auc-${Date.now()}`;
    DEMO_AUCTIONS.unshift({
      id,
      title: payload.title,
      property_title: '',
      start_price: payload.start_price,
      status: (payload.status as Auction['status']) ?? 'scheduled',
      starts_at: payload.starts_at,
      ends_at: payload.ends_at,
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('auctions')
    .insert({
      ...payload,
      deal_type: payload.deal_type ?? 'sale',
      participation_terms: payload.participation_terms ?? null,
      status,
      current_price: payload.start_price,
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Auction insert returned no data');
  return data.id as string;
}

export async function createPayment(payload: PaymentInsert): Promise<string> {
  if (isDemoMode()) {
    const lease = DEMO_LEASES.find((l) => l.id === payload.lease_id);
    const id = `pay-${Date.now()}`;
    DEMO_PAYMENTS.unshift({
      id,
      tenant_name: lease?.tenant_name ?? '',
      property_title: lease?.property_title ?? '',
      property_id: lease?.property_id,
      unit_id: lease?.unit_id,
      tenant_id: lease?.tenant_id,
      lease_id: payload.lease_id,
      unit_number: lease?.unit_number ?? '',
      amount: payload.amount,
      due_date: payload.due_date,
      status: payload.status ?? 'pending',
      payment_method: payload.payment_method,
      receipt_number: payload.receipt_number,
      notes: payload.notes,
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('lease_payments')
    .insert({
      lease_id: payload.lease_id,
      amount: payload.amount,
      due_date: payload.due_date,
      payment_status: payload.status ?? 'pending',
      payment_method: payload.payment_method ?? null,
      receipt_number: payload.receipt_number ?? null,
      notes: payload.notes ?? null,
    })
    .select('id')
    .single();

  throwIfError(error);
  if (!data) throw new ServiceError('Payment insert returned no data');
  return data.id as string;
}

export async function fetchPaymentById(id: string): Promise<Payment | undefined> {
  const payments = await fetchPayments();
  return payments.find((p) => p.id === id);
}

export async function updatePayment(
  id: string,
  payload: {
    amount?: number;
    due_date?: string;
    status?: PaymentStatus;
    payment_method?: PaymentMethod;
    receipt_number?: string;
    notes?: string;
  },
): Promise<void> {
  if (isDemoMode()) {
    const payment = DEMO_PAYMENTS.find((p) => p.id === id);
    if (payment) Object.assign(payment, payload);
    return;
  }
  const client = requireSupabase();
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (payload.amount !== undefined) update.amount = payload.amount;
  if (payload.due_date !== undefined) update.due_date = payload.due_date;
  if (payload.status !== undefined) update.payment_status = payload.status;
  if (payload.payment_method !== undefined) update.payment_method = payload.payment_method;
  if (payload.receipt_number !== undefined) update.receipt_number = payload.receipt_number;
  if (payload.notes !== undefined) update.notes = payload.notes;
  const { error } = await client.from('lease_payments').update(update).eq('id', id);
  throwIfError(error);
}
