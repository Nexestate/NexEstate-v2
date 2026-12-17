import type { UserRole } from '../../types';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export interface AdminProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at: string;
  updated_at?: string | null;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
  is_banned?: boolean;
  email_confirmed_at?: string | null;
}

export interface AdminRoleChangeImpact {
  target_id: string;
  current_role: UserRole;
  properties: number;
  leases: number;
  clients: number;
  shares: number;
  significant: boolean;
}

export interface AdminActionAuditRow {
  id: string;
  action_id: string;
  actor_id: string | null;
  target_id: string | null;
  action_type: string;
  previous_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
  reason: string | null;
  result: string;
  created_at: string;
}

export type AdminUserActionResult = {
  ok: boolean;
  partial?: boolean;
  action_id?: string;
  previous_role?: UserRole;
  new_role?: UserRole;
  banned_until?: string | null;
  sessions_revoked?: number;
  sessions_revoke_status?: 'ok' | 'not_needed' | 'failed' | string;
  sessions_revoke_failed?: boolean;
  impact?: AdminRoleChangeImpact;
  unchanged?: boolean;
  action?: string;
};

export function adminActionFlashMessage(
  result: AdminUserActionResult,
  kind: 'role' | 'ban' | 'unban',
): { tone: 'success' | 'warning'; text: string } {
  if (result.sessions_revoke_failed || result.partial) {
    const base =
      kind === 'role'
        ? 'התפקיד עודכן, אך ניתוק הסשנים נכשל.'
        : kind === 'ban'
          ? 'המשתמש נחסם, אך ניתוק הסשנים נכשל.'
          : 'החסימה הוסרה, אך פעולת הסשנים לא הושלמה במלואה.';
    return {
      tone: 'warning',
      text: `${base} הגישה לנתונים מוגנים נחסמת בשרת; מומלץ לנסות ניתוק סשנים שוב.`,
    };
  }
  if (kind === 'role') {
    return { tone: 'success', text: 'הרשאות המשתמש עודכנו בהצלחה.' };
  }
  if (kind === 'ban') {
    return { tone: 'success', text: 'המשתמש נחסם בהצלחה.' };
  }
  return { tone: 'success', text: 'חסימת המשתמש הוסרה.' };
}

const HEBREW_ERROR: Record<string, string> = {
  forbidden: 'אין הרשאה לבצע פעולה זו.',
  self_change_forbidden: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
  self_ban_forbidden: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
  last_admin_protected: 'לא ניתן לשנות את הרשאות המנהל האחרון במערכת.',
  superadmin_protected: 'פעולה זו שמורה למנהל על בלבד.',
  impact_ack_required:
    'שינוי התפקיד עלול לגרום לאובדן גישה עסקית. יש לאשר את האזהרה לפני המשך.',
  profile_not_found: 'המשתמש לא נמצא.',
  auth_user_not_found: 'חשבון האימות של המשתמש לא נמצא.',
};

function mapRpcError(err: { message?: string; code?: string } | null): never {
  const raw = err?.message ?? '';
  const key = Object.keys(HEBREW_ERROR).find((k) => raw.includes(k));
  throw new ServiceError(
    key ? HEBREW_ERROR[key] : 'לא הצלחנו להשלים את הפעולה. ניתן לנסות שוב.',
    key ?? err?.code ?? 'ADMIN_USER_ACTION_FAILED',
  );
}

/** @deprecated Prefer fetchAdminManagedUsers — kept for ImportPage compatibility. */
export async function fetchAdminProfiles(search?: string): Promise<AdminProfileRow[]> {
  const rows = await fetchAdminManagedUsers();
  const q = search?.trim();
  if (!q) return rows;
  return rows.filter(
    (u) =>
      u.full_name?.includes(q) ||
      u.email?.toLowerCase().includes(q.toLowerCase()),
  );
}

export async function fetchAdminManagedUsers(): Promise<AdminProfileRow[]> {
  if (isDemoMode()) return [];

  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_managed_users');
  if (error) {
    // Fallback for environments before Sprint E migration.
    if (/function .* does not exist/i.test(error.message) || error.code === 'PGRST202') {
      const legacy = await client
        .from('profiles')
        .select('id, full_name, email, role, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(500);
      throwIfError(legacy.error);
      return (legacy.data ?? []) as AdminProfileRow[];
    }
    mapRpcError(error);
  }
  return (data ?? []) as AdminProfileRow[];
}

export async function fetchAdminRoleChangeImpact(
  targetId: string,
): Promise<AdminRoleChangeImpact> {
  if (isDemoMode()) {
    return {
      target_id: targetId,
      current_role: 'buyer',
      properties: 0,
      leases: 0,
      clients: 0,
      shares: 0,
      significant: false,
    };
  }
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_role_change_impact', {
    p_target: targetId,
  });
  if (error) mapRpcError(error);
  return data as AdminRoleChangeImpact;
}

export async function assignAdminUserRole(input: {
  targetId: string;
  role: UserRole;
  reason?: string;
  acknowledgeImpact?: boolean;
  actionId?: string;
}): Promise<AdminUserActionResult> {
  if (isDemoMode()) throw new ServiceError('מצב הדגמה — אין שינוי תפקידים', 'DEMO');
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_assign_user_role', {
    p_target: input.targetId,
    p_role: input.role,
    p_reason: input.reason ?? null,
    p_acknowledge_impact: Boolean(input.acknowledgeImpact),
    p_action_id: input.actionId ?? null,
  });
  if (error) mapRpcError(error);
  return (data ?? { ok: true }) as AdminUserActionResult;
}

export async function setAdminUserBan(input: {
  targetId: string;
  bannedUntil: string | null;
  reason?: string;
  actionId?: string;
}): Promise<AdminUserActionResult> {
  if (isDemoMode()) throw new ServiceError('מצב הדגמה — אין חסימות', 'DEMO');
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_set_user_ban', {
    p_target: input.targetId,
    p_banned_until: input.bannedUntil,
    p_reason: input.reason ?? null,
    p_action_id: input.actionId ?? null,
  });
  if (error) mapRpcError(error);
  return (data ?? { ok: true }) as AdminUserActionResult;
}

export async function fetchAdminActionAudit(limit = 50): Promise<AdminActionAuditRow[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_action_audit', {
    p_limit: limit,
  });
  if (error) {
    if (/function .* does not exist/i.test(error.message) || error.code === 'PGRST202') {
      return [];
    }
    mapRpcError(error);
  }
  return (data ?? []) as AdminActionAuditRow[];
}

/** Indefinite ban sentinel accepted by Postgres timestamptz. */
export const INDEFINITE_BAN_UNTIL = '9999-12-31T23:59:59.999Z';
