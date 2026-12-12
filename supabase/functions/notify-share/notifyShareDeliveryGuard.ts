import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { deliveryKey, NOTIFY_LIMITS, targetKeyPrefix, type NotifyTargetRef } from './notifyShareLogic.ts';

export type DeliveryGuardResult =
  | { ok: true }
  | { duplicate: true }
  | { rateLimited: true; retryAfterSec: number };

/** Records the attempt before sending, so concurrent retries and floods are bounded even if delivery fails. */
export async function assertDeliveryAllowed(
  admin: SupabaseClient,
  input: { actorId: string; ref: NotifyTargetRef; recipientHash: string; propertyId: string },
  now = Date.now(),
): Promise<DeliveryGuardResult> {
  const hourAgo = new Date(now - 3_600_000).toISOString();
  const dayAgo = new Date(now - 86_400_000).toISOString();

  const { count: actorCount, error: actorError } = await admin
    .from('notify_share_deliveries')
    .select('id', { count: 'exact', head: true })
    .eq('actor_id', input.actorId)
    .gte('created_at', hourAgo);
  if (actorError) throw new Error('delivery_guard_unavailable');
  if ((actorCount ?? 0) >= NOTIFY_LIMITS.actorPerHour) return { rateLimited: true, retryAfterSec: 3600 };

  const { count: targetCount, error: targetError } = await admin
    .from('notify_share_deliveries')
    .select('id', { count: 'exact', head: true })
    .eq('actor_id', input.actorId)
    .like('idempotency_key', `${targetKeyPrefix(input.ref)}%`)
    .gte('created_at', dayAgo);
  if (targetError) throw new Error('delivery_guard_unavailable');
  if ((targetCount ?? 0) >= NOTIFY_LIMITS.targetPerDay) return { rateLimited: true, retryAfterSec: 86_400 };

  const { error: insertError } = await admin.from('notify_share_deliveries').insert({
    actor_id: input.actorId,
    idempotency_key: deliveryKey(input.ref, now),
    recipient_email: input.recipientHash,
    entity_id: input.propertyId,
    is_invitation: input.ref.kind === 'invite',
  });
  if (insertError?.code === '23505') return { duplicate: true };
  if (insertError) throw new Error('delivery_guard_unavailable');
  return { ok: true };
}

/** A failed send must not turn the user's retry into a silent "duplicate" success. */
export async function releaseDelivery(
  admin: SupabaseClient,
  input: { actorId: string; ref: NotifyTargetRef },
  now = Date.now(),
): Promise<void> {
  await admin
    .from('notify_share_deliveries')
    .delete()
    .eq('actor_id', input.actorId)
    .eq('idempotency_key', deliveryKey(input.ref, now));
}
