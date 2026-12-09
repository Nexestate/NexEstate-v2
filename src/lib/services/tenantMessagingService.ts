import type { TenantMessageKind } from '../tenantMessaging';
import { requireSupabase, throwIfError } from './serviceHelpers';

export async function createTenantMessageBatchInApp(params: {
  idempotencyKey: string;
  propertyId?: string;
  tenantIds: string[];
  kind: TenantMessageKind;
  subject: string;
  body: string;
}): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_tenant_message_batch', {
    p_idempotency_key: params.idempotencyKey,
    p_property_id: params.propertyId ?? null,
    p_tenant_ids: params.tenantIds,
    p_channel: 'in_app',
    p_template_key: params.kind,
    p_subject: params.subject,
    p_body: params.body,
  });
  throwIfError(error);
  if (!data) throw new Error('create_tenant_message_batch returned no id');
  return String(data);
}