import type { InboundContextLookup } from './contextLookup.ts';
import {
  createServiceRoleDurableInboundStore,
  type DurableInboundEventStore,
  type InboundServiceClient,
} from './durableStore.ts';

type ServiceError = { code?: string; message?: string } | null;

async function maybeRow(
  client: InboundServiceClient,
  table: string,
  column: string,
  value: string,
  columns: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await client.from(table).select(columns).eq(column, value).maybeSingle();
  if (error) throw error;
  return data;
}

export function createServiceRoleInboundLookup(client: InboundServiceClient): InboundContextLookup {
  return {
    async loadReply(replyId) {
      const data = await maybeRow(
        client,
        'support_outbound_replies',
        'id',
        replyId,
        'id, recipient_email, inquiry_id, ticket_id',
      );
      if (!data) return null;
      return {
        id: String(data.id),
        recipientEmail: (data.recipient_email as string | null) ?? null,
        inquiryId: (data.inquiry_id as string | null) ?? null,
        ticketId: (data.ticket_id as string | null) ?? null,
      };
    },
    async loadInquiry(inquiryId) {
      const data = await maybeRow(client, 'public_site_inquiries', 'id', inquiryId, 'id, email');
      if (!data) return null;
      return { id: String(data.id), email: (data.email as string | null) ?? null };
    },
    async loadTicket(ticketId) {
      const data = await maybeRow(client, 'support_tickets', 'id', ticketId, 'id');
      if (!data) return null;
      return { id: String(data.id) };
    },
    async findReplyByProviderMessageId(providerMessageId) {
      const data = await maybeRow(
        client,
        'support_outbound_replies',
        'provider_message_id',
        providerMessageId,
        'id, recipient_email, inquiry_id, ticket_id',
      );
      if (!data) return null;
      return {
        id: String(data.id),
        recipientEmail: (data.recipient_email as string | null) ?? null,
        inquiryId: (data.inquiry_id as string | null) ?? null,
        ticketId: (data.ticket_id as string | null) ?? null,
      };
    },
  };
}

export async function readSupportInboundIngestFlag(client: InboundServiceClient): Promise<{
  value: string | null;
  error: boolean;
  rowMissing: boolean;
}> {
  try {
    const { data, error } = await client
      .from('support_runtime_flags')
      .select('value')
      .eq('key', 'support_inbound_ingest_disabled')
      .maybeSingle();
    if (error) return { value: null, error: true, rowMissing: false };
    if (!data) return { value: null, error: false, rowMissing: true };
    return { value: typeof data.value === 'string' ? data.value : null, error: false, rowMissing: false };
  } catch {
    return { value: null, error: true, rowMissing: false };
  }
}

export function createServiceRoleInboundRuntime(client: InboundServiceClient): {
  durableStore: DurableInboundEventStore;
  contextLookup: InboundContextLookup;
} {
  return {
    durableStore: createServiceRoleDurableInboundStore(client),
    contextLookup: createServiceRoleInboundLookup(client),
  };
}

/** Adapt supabase-js into the minimal inbound client used by C2. */
export function asInboundServiceClient(client: {
  from: (relation: string) => unknown;
}): InboundServiceClient {
  return {
    from(relation: string) {
      const table = client.from(relation) as {
        select: (columns?: string) => {
          eq: (column: string, value: string) => {
            maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: ServiceError }>;
          };
        };
        insert: (values: Record<string, unknown>) => PromiseLike<{ error: ServiceError }>;
        update: (values: Record<string, unknown>) => {
          eq: (column: string, value: string) => PromiseLike<{ error: ServiceError }>;
        };
      };
      return {
        select: (columns?: string) => table.select(columns),
        insert: (values: Record<string, unknown>) => Promise.resolve(table.insert(values)),
        update: (values: Record<string, unknown>) => ({
          eq: (column: string, value: string) => Promise.resolve(table.update(values).eq(column, value)),
        }),
      };
    },
  };
}
