export type DeliveryRecipientStatus =
  | 'preparing'
  | 'pending_send'
  | 'sent_to_provider'
  | 'delivered'
  | 'failed'
  | 'no_email'
  | 'not_applicable';

export type DeliveryRecipientState = {
  status: DeliveryRecipientStatus;
  at?: string;
  error?: string;
  provider_id?: string;
  email?: string;
};

export type SignedCopyDeliveryMeta = {
  broker?: DeliveryRecipientState;
  client?: DeliveryRecipientState;
  updated_at?: string;
};

export function parseHiddenJson(hidden: unknown): Record<string, unknown> {
  if (!hidden) return {};
  if (typeof hidden === 'object' && !Array.isArray(hidden)) return { ...(hidden as Record<string, unknown>) };
  try {
    return JSON.parse(String(hidden)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function readSignedCopyDelivery(hidden: unknown): SignedCopyDeliveryMeta | null {
  const meta = parseHiddenJson(hidden);
  const block = meta.signed_copy_delivery;
  if (!block || typeof block !== 'object') return null;
  return block as SignedCopyDeliveryMeta;
}

export function mergeSignedCopyDelivery(hidden: unknown, patch: SignedCopyDeliveryMeta): string {
  const meta = parseHiddenJson(hidden);
  const prev = readSignedCopyDelivery(hidden) ?? {};
  return JSON.stringify({
    ...meta,
    signed_copy_delivery: {
      ...prev,
      ...patch,
      updated_at: new Date().toISOString(),
    },
  });
}

export function mapProviderToDeliveryStatus(result: { ok: boolean; id?: string; error?: string }): DeliveryRecipientState {
  if (result.ok) {
    return {
      status: 'sent_to_provider',
      at: new Date().toISOString(),
      provider_id: result.id,
    };
  }
  return {
    status: 'failed',
    at: new Date().toISOString(),
    error: result.error?.slice(0, 500),
  };
}