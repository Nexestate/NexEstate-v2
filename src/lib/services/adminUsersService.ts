import type { UserRole } from '../../types';
import { invokeEdgeFunction } from './edgeFunctions';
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
  is_owner_principal?: boolean;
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

export const REGULAR_ASSIGNABLE_ROLES: UserRole[] = [
  'buyer',
  'broker',
  'owner',
  'manager',
  'partner',
  'developer',
  'investor',
  'receiver',
];

export const OWNER_ASSIGNABLE_ROLES: UserRole[] = [...REGULAR_ASSIGNABLE_ROLES, 'admin'];

/** Indefinite ban sentinel accepted by Postgres timestamptz. */
export const INDEFINITE_BAN_UNTIL = '9999-12-31T23:59:59.999Z';

/** Max custom ban length (10 years). Prevents overflow / absurd dates. */
export const MAX_CUSTOM_BAN_DAYS = 3650;

export type BanDurationPreset = '1' | '7' | '30' | '90' | '365' | 'custom' | 'indefinite';

export const BAN_DURATION_OPTIONS: { value: BanDurationPreset; label: string }[] = [
  { value: '1', label: 'יום אחד' },
  { value: '7', label: '7 ימים' },
  { value: '30', label: '30 ימים' },
  { value: '90', label: '90 ימים' },
  { value: '365', label: 'שנה' },
  { value: 'custom', label: 'תקופה מותאמת אישית' },
  { value: 'indefinite', label: 'ללא הגבלת זמן' },
];

/** True when banned_until uses the indefinite sentinel (year 9999). */
export function isIndefiniteBanUntil(value?: string | null): boolean {
  if (!value) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  const year = new Date(ms).getUTCFullYear();
  return year >= 9999;
}

export function formatBanUntilLabel(value?: string | null): string {
  if (!value) return '—';
  if (isIndefiniteBanUntil(value)) return 'ללא הגבלת זמן';
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return '—';
  try {
    return new Date(ms).toLocaleString('he-IL', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return '—';
  }
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  assign_role: 'שינוי תפקיד',
  ban_user: 'חסימת משתמש',
  unban_user: 'הסרת חסימה',
  revoke_sessions: 'ניתוק סשנים',
  bootstrap_owner: 'הגדרת בעלים ראשי',
  transfer_owner: 'העברת בעלים ראשי',
  support_reply_send: 'שליחת מענה לתמיכה',
  support_reply_retry: 'ניסיון חוזר למענה',
  admin_property_inspect: 'צפיית נכס (פלטפורמה)',
  admin_property_view: 'צפיית נכס (פלטפורמה)',
};

const AUDIT_RESULT_LABELS: Record<string, string> = {
  success: 'הצלחה',
  failed: 'נכשל',
  partial: 'חלקי',
  denied: 'נדחה',
  error: 'שגיאה',
};

/** Human-readable audit action for admin UI (never expose raw enum to operators). */
export function adminAuditActionLabel(actionType: string | null | undefined): string {
  const key = String(actionType ?? '').trim();
  if (!key) return 'פעולה';
  return AUDIT_ACTION_LABELS[key] ?? 'פעולת מערכת';
}

export function adminAuditResultLabel(result: string | null | undefined): string {
  const key = String(result ?? '').trim().toLowerCase();
  if (!key) return '—';
  return AUDIT_RESULT_LABELS[key] ?? 'לא ידוע';
}

export type ParseCustomBanDaysResult =
  | { ok: true; days: number }
  | { ok: false; error: string };

/** Strict positive integer days; rejects NaN, floats, zero, negatives, and oversize. */
export function parseCustomBanDays(raw: string | number | null | undefined): ParseCustomBanDaysResult {
  const text = String(raw ?? '').trim();
  if (!text) {
    return { ok: false, error: 'יש להזין מספר ימים חיובי שלם.' };
  }
  if (!/^\d+$/.test(text)) {
    return { ok: false, error: 'מספר הימים חייב להיות מספר שלם חיובי בלבד.' };
  }
  const days = Number(text);
  if (!Number.isSafeInteger(days) || days < 1) {
    return { ok: false, error: 'מספר הימים חייב להיות מספר שלם חיובי.' };
  }
  if (days > MAX_CUSTOM_BAN_DAYS) {
    return {
      ok: false,
      error: `מספר הימים המרבי הוא ${MAX_CUSTOM_BAN_DAYS} (כ־10 שנים). לטווח ארוך יותר בחרו ״ללא הגבלת זמן״.`,
    };
  }
  return { ok: true, days };
}

export type ComputeBanUntilResult =
  | { ok: true; iso: string }
  | { ok: false; error: string };

/**
 * Compute ban expiry from preset.
 * Duration always starts from `nowMs` and writes a new banned_until directly (no Unban).
 */
export function computeBanUntilIso(
  preset: BanDurationPreset,
  customDays?: number | string,
  nowMs: number = Date.now(),
): string {
  const result = computeBanUntilResult(preset, customDays, nowMs);
  if (!result.ok) {
    throw new ServiceError(result.error, 'invalid_ban_duration');
  }
  return result.iso;
}

export function computeBanUntilResult(
  preset: BanDurationPreset,
  customDays?: number | string,
  nowMs: number = Date.now(),
): ComputeBanUntilResult {
  if (!Number.isFinite(nowMs)) {
    return { ok: false, error: 'זמן הבסיס לחישוב החסימה אינו תקין.' };
  }
  if (preset === 'indefinite') {
    return { ok: true, iso: INDEFINITE_BAN_UNTIL };
  }

  let days: number;
  if (preset === 'custom') {
    const parsed = parseCustomBanDays(customDays);
    if (!parsed.ok) return parsed;
    days = parsed.days;
  } else {
    days = Number(preset);
    if (!Number.isSafeInteger(days) || days < 1) {
      return { ok: false, error: 'משך החסימה שנבחר אינו תקין.' };
    }
  }

  const untilMs = nowMs + days * 86_400_000;
  if (!Number.isFinite(untilMs)) {
    return { ok: false, error: 'תאריך סיום החסימה אינו תקין.' };
  }
  const iso = new Date(untilMs).toISOString();
  if (!Number.isFinite(Date.parse(iso))) {
    return { ok: false, error: 'תאריך סיום החסימה אינו תקין.' };
  }
  return { ok: true, iso };
}

/** Ignore sub-second clock/rounding noise when comparing ban end times. */
const BAN_SHORTEN_TOLERANCE_MS = 2000;

/** True when proposed expiry is meaningfully earlier than the current active ban end. */
export function isBanShortening(
  currentBannedUntil?: string | null,
  proposedBannedUntil?: string | null,
): boolean {
  if (!currentBannedUntil || !proposedBannedUntil) return false;
  if (isIndefiniteBanUntil(currentBannedUntil)) {
    return !isIndefiniteBanUntil(proposedBannedUntil);
  }
  if (isIndefiniteBanUntil(proposedBannedUntil)) return false;
  const currentMs = Date.parse(currentBannedUntil);
  const proposedMs = Date.parse(proposedBannedUntil);
  if (!Number.isFinite(currentMs) || !Number.isFinite(proposedMs)) return false;
  // Require a clear gap so same-duration re-locks / second-level drift do not warn.
  return proposedMs < currentMs - BAN_SHORTEN_TOLERANCE_MS;
}

export function adminActionFlashMessage(
  result: AdminUserActionResult,
  kind: 'role' | 'ban' | 'unban' | 'revoke',
): { tone: 'success' | 'warning'; text: string } {
  if (result.sessions_revoke_failed || result.partial || result.ok === false) {
    const base =
      kind === 'role'
        ? 'התפקיד עודכן, אך ניתוק הסשנים נכשל.'
        : kind === 'ban'
          ? 'החסימה עודכנה, אך ניתוק הסשנים נכשל.'
          : kind === 'unban'
            ? 'החסימה הוסרה, אך פעולת הסשנים לא הושלמה במלואה.'
            : 'ניתוק הסשנים נכשל או לא אומת.';
    return {
      tone: 'warning',
      text: `${base} הגישה לנתונים מוגנים נחסמת בשרת; מומלץ לנסות ניתוק סשנים שוב.`,
    };
  }
  if (kind === 'role') {
    return { tone: 'success', text: 'הרשאות המשתמש עודכנו בהצלחה.' };
  }
  if (kind === 'ban') {
    return { tone: 'success', text: 'החסימה עודכנה בהצלחה.' };
  }
  if (kind === 'revoke') {
    const status = result.sessions_revoke_status;
    const n = result.sessions_revoked;
    if (status !== 'ok' || typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
      return {
        tone: 'warning',
        text: 'תוצאת ניתוק הסשנים לא אומתה במלואה. מומלץ לנסות שוב ולבדוק את ה־Audit.',
      };
    }
    if (n === 0) {
      return {
        tone: 'success',
        text: 'הפעולה הצליחה: לא נמצאו סשנים פעילים לניתוק.',
      };
    }
    return { tone: 'success', text: `נותקו ${n} סשנים בהצלחה.` };
  }
  return { tone: 'success', text: 'חסימת המשתמש הוסרה.' };
}

const HEBREW_ERROR: Record<string, string> = {
  forbidden: 'אין הרשאה לבצע פעולה זו.',
  self_change_forbidden: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
  self_ban_forbidden: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
  last_admin_protected: 'לא ניתן לשנות את הרשאות המנהל האחרון במערכת.',
  superadmin_protected: 'פעולה זו שמורה לבעלים הראשי בלבד.',
  owner_principal_only: 'פעולה זו זמינה לבעלים הראשי בלבד.',
  owner_principal_required: 'טרם הוגדר בעלים ראשי — פעולות ניהול מנהלים חסומות.',
  owner_principal_protected: 'לא ניתן לשנות את חשבון הבעלים הראשי ממסך זה.',
  owner_principal_already_set: 'הבעלים הראשי כבר הוגדר.',
  bootstrap_service_role_only: 'אתחול בעלים ראשי מותר רק בפעולה תפעולית מורשית.',
  owner_candidate_not_admin: 'המועמד לבעלות חייב להיות מנהל פעיל.',
  owner_candidate_banned: 'המועמד לבעלות חסום.',
  impact_ack_required:
    'שינוי התפקיד עלול לגרום לאובדן גישה עסקית. יש לאשר את האזהרה לפני המשך.',
  profile_not_found: 'המשתמש לא נמצא.',
  auth_user_not_found: 'חשבון האימות של המשתמש לא נמצא.',
  reason_required: 'נדרשת סיבה לפעולה.',
  sessions_revoke_failed: 'ניתוק הסשנים נכשל. ניתן לנסות שוב.',
  revoke_failed: 'לא הצלחנו לנתק את הסשנים. ניתן לנסות שוב.',
  admin_check_failed: 'בדיקת הרשאות מנהל נכשלה. אין לבצע פעולה.',
  owner_check_failed: 'בדיקת בעלים ראשי נכשלה. אין לבצע פעולות רגישות.',
  invalid_ban_duration: 'משך החסימה אינו תקין.',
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

/** Isolated demo fixtures for local visual QA only — never written to production. */
const DEMO_MANAGED_USERS: AdminProfileRow[] = [
  {
    id: 'demo-owner-1',
    full_name: 'בעלים ראשי (דמו)',
    email: 'owner.admin@demo.nexestate.local',
    role: 'admin',
    created_at: '2026-01-01T00:00:00.000Z',
    last_sign_in_at: '2026-12-17T08:00:00.000Z',
    banned_until: null,
    is_banned: false,
    email_confirmed_at: '2026-01-01T00:00:00.000Z',
    is_owner_principal: true,
  },
  {
    id: 'demo-qa-banned',
    full_name: 'משתמש QA חסום (דמו)',
    email: 'phase1.qa.admin@demo.nexestate.local',
    role: 'admin',
    created_at: '2026-06-01T00:00:00.000Z',
    last_sign_in_at: '2026-12-10T08:00:00.000Z',
    banned_until: '2026-12-24T08:38:47.000Z',
    is_banned: true,
    email_confirmed_at: '2026-06-01T00:00:00.000Z',
    is_owner_principal: false,
  },
  {
    id: 'demo-broker-1',
    full_name: 'מתווך פעיל (דמו)',
    email: 'broker@demo.nexestate.local',
    role: 'broker',
    created_at: '2026-03-01T00:00:00.000Z',
    last_sign_in_at: '2026-12-16T12:00:00.000Z',
    banned_until: null,
    is_banned: false,
    email_confirmed_at: '2026-03-01T00:00:00.000Z',
    is_owner_principal: false,
  },
];

export async function fetchAdminManagedUsers(): Promise<AdminProfileRow[]> {
  if (isDemoMode()) return DEMO_MANAGED_USERS.map((u) => ({ ...u }));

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

/**
 * Owner Principal gate. Fail-closed: RPC errors throw so the UI can block sensitive actions.
 * Missing-function (pre-migration) returns false without throwing.
 */
export async function fetchIsOwnerPrincipal(): Promise<boolean> {
  if (isDemoMode()) {
    try {
      const raw = localStorage.getItem('nexestate-demo-user');
      const demo = raw ? (JSON.parse(raw) as { email?: string; role?: string }) : null;
      return Boolean(
        demo?.role === 'admin' &&
          typeof demo.email === 'string' &&
          (demo.email.includes('owner') || demo.email.startsWith('admin@')),
      );
    } catch {
      throw new ServiceError('בדיקת בעלים ראשי נכשלה.', 'owner_check_failed');
    }
  }
  const client = requireSupabase();
  const { data, error } = await client.rpc('is_owner_principal');
  if (error) {
    if (/function .* does not exist/i.test(error.message) || error.code === 'PGRST202') {
      return false;
    }
    throw new ServiceError('בדיקת בעלים ראשי נכשלה. אין לבצע פעולות רגישות.', 'owner_check_failed');
  }
  return data === true;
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

export async function revokeAdminUserSessions(input: {
  targetId: string;
  reason?: string;
  actionId?: string;
}): Promise<AdminUserActionResult> {
  if (isDemoMode()) throw new ServiceError('מצב הדגמה — אין ניתוק סשנים', 'DEMO');
  try {
    const data = await invokeEdgeFunction<{
      ok?: boolean;
      partial?: boolean;
      error?: string;
      message?: string;
      sessions_revoked?: number;
      sessions_revoke_status?: string;
      sessions_revoke_failed?: boolean;
      action_id?: string;
    }>('admin-manage-user', {
      action: 'revoke_sessions',
      targetId: input.targetId,
      reason: input.reason ?? null,
      actionId: input.actionId ?? null,
    });

    const revoked = data.sessions_revoked;
    const status = data.sessions_revoke_status;
    const verifiedOk =
      data.ok === true &&
      data.sessions_revoke_failed !== true &&
      data.partial !== true &&
      status === 'ok' &&
      typeof revoked === 'number' &&
      Number.isFinite(revoked) &&
      revoked >= 0;

    if (!verifiedOk) {
      return {
        ok: false,
        partial: true,
        sessions_revoked: typeof revoked === 'number' ? revoked : undefined,
        sessions_revoke_status: status ?? 'failed',
        sessions_revoke_failed: true,
        action_id: data.action_id,
        action: 'revoke_sessions',
      };
    }

    return {
      ok: true,
      sessions_revoked: revoked,
      sessions_revoke_status: 'ok',
      action_id: data.action_id,
      action: 'revoke_sessions',
    };
  } catch (err) {
    if (err instanceof ServiceError) {
      mapRpcError({ message: err.message, code: err.code });
    }
    mapRpcError({ message: err instanceof Error ? err.message : 'revoke_failed' });
  }
}

export async function fetchAdminActionAudit(limit = 50): Promise<AdminActionAuditRow[]> {
  if (isDemoMode()) {
    return [
      {
        id: 'demo-audit-1',
        action_id: 'demo-action-1',
        actor_id: 'demo-owner-1',
        target_id: 'demo-qa-banned',
        action_type: 'ban_user',
        previous_value: {},
        new_value: { banned_until: '2026-12-24T08:38:47.000Z' },
        reason: 'דמו — חסימת QA',
        result: 'success',
        created_at: '2026-12-10T08:00:00.000Z',
      },
    ].slice(0, limit);
  }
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

export function isPrivilegedAdminRole(role: UserRole | string | null | undefined): boolean {
  return role === 'admin' || role === 'superadmin';
}
