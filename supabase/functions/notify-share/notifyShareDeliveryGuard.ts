import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

export type DeliveryGuardResult =
  | { ok: true }
  | { duplicate: true }
  | { rateLimited: true; retryAfterSec: number };

export async function assertDeliveryAllowed(
  admin: SupabaseClient,
  input: {
    actorId: string;
    idempotencyKey: string;
    recipientEmail: string;
    entityId: string;
    isInvitation?: boolean;
  },
  now = Date.now(),
): Promise<DeliveryGuardResult> {
  const since = new Date(now - RATE_LIMIT_WINDOW_MS).toISOString();

  const { count, error: countError } = await admin
    .from('notify_share_deliveries')
    .select('id', { count: 'exact', head: true })
    .eq('actor_id', input.actorId)
    .gte('created_at', since);

  if (!countError && (count ?? 0) >= RATE_LIMIT_MAX) {
    return { rateLimited: true, retryAfterSec: 60 };
  }

  const { error: insertError } = await admin.from('notify_share_deliveries').insert({
    actor_id: input.actorId,
    idempotency_key: input.idempotencyKey,
    recipient_email: input.recipientEmail,
    entity_id: input.entityId,
    is_invitation: Boolean(input.isInvitation),
  });

  if (insertError?.code === '23505') {
    return { duplicate: true };
  }

  if (insertError) {
    // Table missing in env without migration — fail closed (no email)
    console.error('notify_share_deliveries insert failed', insertError.message);
    throw new Error('delivery_guard_unavailable');
  }

  return { ok: true };
}