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

function parseHidden(hidden: string | null | undefined): Record<string, unknown> {
  if (!hidden) return {};
  try {
    return JSON.parse(hidden) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function readSignedCopyDelivery(hidden: string | null | undefined): SignedCopyDeliveryMeta | null {
  const meta = parseHidden(hidden);
  const block = meta.signed_copy_delivery;
  if (!block || typeof block !== 'object') return null;
  return block as SignedCopyDeliveryMeta;
}

const STATUS_HE: Record<DeliveryRecipientStatus, string> = {
  preparing: 'בהכנת המסמך',
  pending_send: 'ממתין לשליחה',
  sent_to_provider: 'נמסר לספק המייל',
  delivered: 'אומת מסירה מהספק (לא אימות תיבת דואר)',
  failed: 'השליחה נכשלה',
  no_email: 'כתובת מייל חסרה',
  not_applicable: 'לא רלוונטי',
};

export function labelDeliveryRecipient(state: DeliveryRecipientState | undefined): string | null {
  if (!state) return null;
  return STATUS_HE[state.status] ?? state.status;
}

export function summarizeSignedCopyDelivery(meta: SignedCopyDeliveryMeta | null): string | null {
  if (!meta) return null;
  const broker = labelDeliveryRecipient(meta.broker);
  const client = labelDeliveryRecipient(meta.client);
  if (broker && client) return `מתווך: ${broker} · לקוח: ${client}`;
  if (broker) return `מתווך: ${broker}`;
  if (client) return `לקוח: ${client}`;
  return null;
}