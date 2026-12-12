import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { deliveryKey, targetKeyPrefix, type NotifyTargetRef } from './notifyShareLogic.ts';

export type DeliveryGuardResult = { ok: true } | { duplicate: true } | { rateLimited: true };

/** Reserves the delivery before sending (limits in reserve_notify_share_delivery), so retries and floods are bounded. */
export async function assertDeliveryAllowed(
  admin: SupabaseClient,
  input: { actorId: string; ref: NotifyTargetRef; recipientHash: string; propertyId: string },
  now = Date.now(),
): Promise<DeliveryGuardResult> {
  const { data, error } = await admin.rpc('reserve_notify_share_delivery', {
    p_actor: input.actorId,
    p_key: deliveryKey(input.ref, now),
    p_target_prefix: targetKeyPrefix(input.ref),
    p_recipient_hash: input.recipientHash,
    p_entity: input.propertyId,
    p_is_invitation: input.ref.kind === 'invite',
  });
  if (error) throw new Error('delivery_guard_unavailable');
  if (data === 'duplicate') return { duplicate: true };
  if (data === 'rate_limited') return { rateLimited: true };
  if (data === 'ok') return { ok: true };
  throw new Error('delivery_guard_unavailable');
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
