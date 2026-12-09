import { requireSupabase, throwIfError } from './serviceHelpers';
import type { TenantShareSection } from '../tenantCardShare';

export async function createTenantCardShare(params: {
  tenantId: string;
  sections: TenantShareSection[];
  recipientEmail: string;
  expiresInDays?: number;
}): Promise<{ shareId: string; token: string; expiresAt: string }> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_tenant_card_share', {
    p_tenant_id: params.tenantId,
    p_sections: params.sections,
    p_expires_in_days: params.expiresInDays ?? 7,
    p_recipient_email: params.recipientEmail.trim(),
  });
  throwIfError(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.share_id || !row?.token) throw new Error('create_tenant_card_share returned no token');
  return {
    shareId: String(row.share_id),
    token: String(row.token),
    expiresAt: String(row.expires_at),
  };
}