import type { TenantCardSnapshot, TenantShareSection } from '../tenantCardSnapshot';
import { requireSupabase, ServiceError } from './serviceHelpers';

export type TenantCardShareRow = {
  id: string;
  tenant_id: string;
  sections: TenantShareSection[];
  recipient_email: string | null;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  max_views: number;
  last_viewed_at: string | null;
  created_at: string;
};

export type TenantCardShareState = 'active' | 'expired' | 'revoked' | 'exhausted';

export const TENANT_CARD_SHARE_STATE_LABELS: Record<TenantCardShareState, string> = {
  active: 'פעיל',
  expired: 'פג תוקף',
  revoked: 'בוטל',
  exhausted: 'מוצו הצפיות',
};

export function tenantCardShareState(row: TenantCardShareRow, now = Date.now()): TenantCardShareState {
  if (row.revoked_at) return 'revoked';
  if (new Date(row.expires_at).getTime() <= now) return 'expired';
  if (row.view_count >= row.max_views) return 'exhausted';
  return 'active';
}

const ERRORS: Record<string, string> = {
  not_authenticated: 'יש להתחבר מחדש',
  tenant_not_permitted: 'אין הרשאה לשתף שוכר זה',
  invalid_sections: 'יש לבחור לפחות שדה אחד מהרשימה',
  invalid_expiry: 'תוקף הקישור חייב להיות בין יום ל-30 יום',
  rate_limited: 'נוצרו יותר מדי קישורים בשעה האחרונה',
  recipient_not_registered: 'כתובת הדוא״ל אינה של משתמש רשום במערכת',
  share_not_found: 'הקישור לא נמצא או כבר בוטל',
  share_unavailable: 'הקישור אינו זמין — ייתכן שפג תוקפו או שבוטל',
  share_requires_recipient_login: 'הקישור מיועד למשתמש מסוים — יש להתחבר עם החשבון המורשה',
};

function mapError(message?: string): ServiceError {
  const code = Object.keys(ERRORS).find((k) => message?.includes(k));
  return new ServiceError(code ? ERRORS[code] : 'הפעולה נכשלה', code ?? 'TENANT_CARD_SHARE');
}

const SHARE_COLUMNS =
  'id, tenant_id, sections, recipient_email, expires_at, revoked_at, view_count, max_views, last_viewed_at, created_at';

export function tenantCardShareUrl(token: string): string {
  const base = (import.meta.env.VITE_APP_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin;
  return `${base}/share/tenant/${token}`;
}

export async function createTenantCardShare(input: {
  tenantId: string;
  sections: TenantShareSection[];
  expiresInDays: number;
  recipientEmail?: string;
}): Promise<{ shareId: string; token: string; expiresAt: string }> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_tenant_card_share', {
    p_tenant_id: input.tenantId,
    p_sections: input.sections,
    p_expires_in_days: input.expiresInDays,
    p_recipient_email: input.recipientEmail?.trim() || null,
  });
  if (error) throw mapError(error.message);
  const row = (data as { share_id: string; token: string; expires_at: string }[])[0];
  return { shareId: row.share_id, token: row.token, expiresAt: row.expires_at };
}

export async function revokeTenantCardShare(shareId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('revoke_tenant_card_share', { p_share_id: shareId });
  if (error) throw mapError(error.message);
}

export async function fetchTenantCardShares(tenantId: string): Promise<TenantCardShareRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('tenant_card_shares')
    .select(SHARE_COLUMNS)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new ServiceError(error.message, error.code);
  return (data ?? []) as TenantCardShareRow[];
}

export async function fetchSharedTenantCard(token: string): Promise<TenantCardSnapshot> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_shared_tenant_card', { p_token: token });
  if (error) throw mapError(error.message);
  return data as TenantCardSnapshot;
}
