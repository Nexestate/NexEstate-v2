import { requireSupabase, ServiceError } from './serviceHelpers';

export type TenantMessageDbChannel = 'in_app' | 'email';
export type TenantMessageBatchStatus = 'queued' | 'sending' | 'sent' | 'partial' | 'failed';
export type TenantMessageRecipientStatus = 'pending' | 'sent' | 'failed' | 'skipped';

export type TenantMessageBatchRow = {
  id: string;
  property_id: string | null;
  template_key: string;
  channel: TenantMessageDbChannel;
  subject: string;
  body: string;
  status: TenantMessageBatchStatus;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  skipped_count: number;
  provider: string | null;
  created_at: string;
  completed_at: string | null;
};

export type TenantMessageRecipientRow = {
  id: string;
  batch_id: string;
  tenant_id: string | null;
  recipient_name: string;
  recipient_email: string | null;
  status: TenantMessageRecipientStatus;
  error: string | null;
  sent_at: string | null;
};

export type TenantMessageHistoryEntry = TenantMessageRecipientRow & {
  batch: Pick<TenantMessageBatchRow, 'subject' | 'channel' | 'created_at' | 'status'>;
};

export const TENANT_MESSAGE_BATCH_STATUS_LABELS: Record<TenantMessageBatchStatus, string> = {
  queued: 'ממתין לשליחה',
  sending: 'בשליחה',
  sent: 'נשלח',
  partial: 'נשלח חלקית',
  failed: 'נכשל',
};

export const TENANT_MESSAGE_RECIPIENT_STATUS_LABELS: Record<TenantMessageRecipientStatus, string> = {
  pending: 'ממתין',
  sent: 'נשלח',
  failed: 'נכשל',
  skipped: 'דולג (אין אימייל)',
};

const RPC_ERRORS: Record<string, string> = {
  not_authenticated: 'יש להתחבר מחדש',
  no_recipients: 'לא נבחרו נמענים',
  too_many_recipients: 'ניתן לשלוח עד 200 נמענים בכל פעם',
  invalid_channel: 'ערוץ לא נתמך',
  tenant_not_permitted: 'אין הרשאה לשלוח לחלק מהשוכרים שנבחרו',
  property_not_permitted: 'אין הרשאה לנכס',
  rate_limited: 'הגעתם למגבלת השליחה לשעה — נסו מאוחר יותר',
  messaging_provider_not_configured: 'שליחת אימייל לשוכרים עדיין לא הופעלה בסביבה זו',
};

function mapError(message: string | undefined): ServiceError {
  const code = Object.keys(RPC_ERRORS).find((k) => message?.includes(k));
  return new ServiceError(code ? RPC_ERRORS[code] : 'שליחת ההודעה נכשלה', code ?? 'TENANT_MESSAGING');
}

export async function createTenantMessageBatch(input: {
  idempotencyKey: string;
  propertyId?: string | null;
  tenantIds: string[];
  channel: TenantMessageDbChannel;
  templateKey: string;
  subject: string;
  body: string;
}): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_tenant_message_batch', {
    p_idempotency_key: input.idempotencyKey,
    p_property_id: input.propertyId ?? null,
    p_tenant_ids: input.tenantIds,
    p_channel: input.channel,
    p_template_key: input.templateKey,
    p_subject: input.subject.trim(),
    p_body: input.body.trim(),
  });
  if (error) throw mapError(error.message);
  return data as string;
}

export type DispatchResult = {
  status: TenantMessageBatchStatus;
  sent_count: number;
  failed_count: number;
  skipped_count: number;
  alreadyProcessed?: boolean;
};

export async function dispatchTenantMessageBatch(batchId: string, retryFailed = false): Promise<DispatchResult> {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('send-tenant-messages', {
    body: { batchId, retryFailed },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const payload = ctx ? ((await ctx.json().catch(() => ({}))) as { error?: string }) : {};
    throw mapError(payload.error ?? error.message);
  }
  return data as DispatchResult;
}

export async function fetchTenantMessageBatch(batchId: string): Promise<TenantMessageBatchRow | null> {
  const client = requireSupabase();
  const { data, error } = await client.from('tenant_message_batches').select('*').eq('id', batchId).maybeSingle();
  if (error) throw new ServiceError(error.message, error.code);
  return data as TenantMessageBatchRow | null;
}

export async function fetchTenantMessageHistory(tenantId: string, limit = 50): Promise<TenantMessageHistoryEntry[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('tenant_message_recipients')
    .select('*, batch:tenant_message_batches!inner(subject, channel, created_at, status)')
    .eq('tenant_id', tenantId)
    .order('created_at', { referencedTable: 'tenant_message_batches', ascending: false })
    .limit(limit);
  if (error) throw new ServiceError(error.message, error.code);
  return ((data ?? []) as TenantMessageHistoryEntry[]).sort(
    (a, b) => new Date(b.batch.created_at).getTime() - new Date(a.batch.created_at).getTime(),
  );
}
