/**
 * Durable inbound idempotency. Production uses support_inbound_messages
 * UNIQUE (provider, provider_event_id) with idempotency_key = svix-id.
 * In-memory implementation is for unit tests only — never a production fallback.
 */

export const SUPPORT_INBOUND_PROVIDER = 'resend';

export type DurableClaimResult =
  | { ok: true; status: 'claimed' }
  | { ok: false; reason: 'duplicate_event' | 'store_unavailable' };

export type DurableInboundEventStore = {
  /**
   * Insert reservation BEFORE business processing.
   * Unique violation → duplicate_event. Missing table / write error → store_unavailable (fail-closed).
   */
  claim(input: { provider: string; eventId: string }): Promise<DurableClaimResult>;
  complete(input: { provider: string; eventId: string; row: Record<string, unknown> }): Promise<{ ok: boolean }>;
};

export type MemoryDurableBacking = {
  available: boolean;
  rows: Map<string, Record<string, unknown>>;
};

export function createMemoryDurableBacking(options?: { available?: boolean }): MemoryDurableBacking {
  return {
    available: options?.available ?? true,
    rows: new Map(),
  };
}

function memoryKey(provider: string, eventId: string): string {
  return `${provider}::${eventId}`;
}

/** Test double that survives "process restart" when the same backing Map is reused. */
export function createMemoryDurableInboundStore(backing: MemoryDurableBacking): DurableInboundEventStore {
  return {
    async claim({ provider, eventId }) {
      if (!backing.available) return { ok: false, reason: 'store_unavailable' };
      const key = memoryKey(provider, eventId);
      if (backing.rows.has(key)) return { ok: false, reason: 'duplicate_event' };
      backing.rows.set(key, {
        provider,
        provider_event_id: eventId,
        idempotency_key: eventId,
        processing_status: 'reserved',
      });
      return { ok: true, status: 'claimed' };
    },
    async complete({ provider, eventId, row }) {
      if (!backing.available) return { ok: false };
      const key = memoryKey(provider, eventId);
      if (!backing.rows.has(key)) return { ok: false };
      backing.rows.set(key, { ...backing.rows.get(key), ...row, processing_status: 'completed' });
      return { ok: true };
    },
  };
}

export function isMissingRelationError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204') return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('could not find the table') || msg.includes('schema cache');
}

export function isUniqueViolation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('duplicate key') || msg.includes('unique constraint');
}

type ServiceError = { code?: string; message?: string } | null;

export type InboundServiceClient = {
  from: (relation: string) => {
    select: (columns?: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: ServiceError }>;
      };
    };
    insert: (values: Record<string, unknown>) => Promise<{ error: ServiceError }>;
    update: (values: Record<string, unknown>) => {
      eq: (column: string, value: string) => Promise<{ error: ServiceError }>;
    };
  };
};

/** Production path: service_role client. Never falls back to in-memory. */
export function createServiceRoleDurableInboundStore(client: InboundServiceClient): DurableInboundEventStore {
  return {
    async claim({ provider, eventId }) {
      try {
        const { error } = await client.from('support_inbound_messages').insert({
          idempotency_key: eventId,
          provider,
          provider_event_id: eventId,
          processing_status: 'reserved',
        });
        if (!error) return { ok: true, status: 'claimed' };
        if (isUniqueViolation(error)) return { ok: false, reason: 'duplicate_event' };
        return { ok: false, reason: 'store_unavailable' };
      } catch {
        return { ok: false, reason: 'store_unavailable' };
      }
    },
    async complete({ eventId, row }) {
      try {
        const { error } = await client
          .from('support_inbound_messages')
          .update({ ...row, processing_status: 'completed' })
          .eq('idempotency_key', eventId);
        return { ok: !error };
      } catch {
        return { ok: false };
      }
    },
  };
}
