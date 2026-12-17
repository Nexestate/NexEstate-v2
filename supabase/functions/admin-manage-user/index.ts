/**
 * Sprint E — Auth Admin session revoke companion.
 * Role/ban mutations stay in SECURITY DEFINER RPCs only.
 * verify_jwt=true; service_role never reaches the browser.
 *
 * Session revoke: official auth.admin.signOut requires the *target user's JWT*,
 * not a UUID. We therefore call admin_force_revoke_sessions (UUID delete of
 * auth.sessions / auth.refresh_tokens). Access JWTs remain cryptographically
 * valid until expiry; ban gate (RESTRICTIVE RLS + require_active_user) denies
 * protected data for banned users regardless.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

type Body = {
  action?: 'revoke_sessions';
  targetId?: string;
  reason?: string;
  actionId?: string;
};

/**
 * Fail-closed admin gate. Trusts live is_admin() RPC only.
 * No profiles.role fallback, no JWT role claim, no soft-fail on RPC error.
 */
async function assertAdmin(authHeader: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const userClient = createUserClient(authHeader);
  const { data, error } = await userClient.rpc('is_admin');
  if (error) {
    return { ok: false, status: 403, error: 'admin_check_failed' };
  }
  if (data !== true) {
    return { ok: false, status: 403, error: 'forbidden' };
  }
  return { ok: true };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    const admin = createAdminClient();
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user) {
      return jsonResponse({ error: 'invalid_session' }, 401);
    }

    const actorId = userData.user.id;
    const gate = await assertAdmin(authHeader);
    if (!gate.ok) {
      return jsonResponse({ error: gate.error }, gate.status);
    }

    const body = (await req.json().catch(() => ({}))) as Body;
    if (body.action !== 'revoke_sessions') {
      return jsonResponse({ error: 'unsupported_action' }, 400);
    }

    const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
    if (!targetId) return jsonResponse({ error: 'missing_target' }, 400);
    if (targetId === actorId) {
      return jsonResponse({
        error: 'self_change_forbidden',
        message: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
      }, 400);
    }

    // Prefer actor-scoped RPC (re-checks is_admin + ban + audit) over Auth Admin API.
    const userClient = createUserClient(authHeader);
    const { data, error: rpcError } = await userClient.rpc('admin_force_revoke_sessions', {
      p_target: targetId,
      p_reason: typeof body.reason === 'string' ? body.reason : null,
      p_action_id: typeof body.actionId === 'string' ? body.actionId : null,
    });

    if (rpcError) {
      const msg = rpcError.message || '';
      if (msg.includes('forbidden')) {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
      if (msg.includes('self_change_forbidden')) {
        return jsonResponse({
          error: 'self_change_forbidden',
          message: 'לא ניתן לבצע פעולה זו בחשבון שלך.',
        }, 400);
      }
      return jsonResponse({
        ok: false,
        error: 'revoke_failed',
        message: 'לא הצלחנו לנתק את הסשנים. ניתן לנסות שוב.',
        detail: rpcError.message,
      }, 500);
    }

    const result = (data ?? {}) as {
      ok?: boolean;
      partial?: boolean;
      sessions_revoked?: number;
      sessions_revoke_status?: string;
      sessions_revoke_failed?: boolean;
      action_id?: string;
    };

    if (result.sessions_revoke_failed || result.ok === false) {
      return jsonResponse({
        ok: false,
        partial: true,
        error: 'sessions_revoke_failed',
        message: 'פעולת ניתוק הסשנים נכשלה. ניתן לנסות שוב.',
        sessions_revoked: result.sessions_revoked ?? 0,
        sessions_revoke_status: result.sessions_revoke_status ?? 'failed',
        action_id: result.action_id,
        targetId,
      }, 500);
    }

    return jsonResponse({
      ok: true,
      action: 'revoke_sessions',
      targetId,
      sessions_revoked: result.sessions_revoked ?? 0,
      sessions_revoke_status: result.sessions_revoke_status ?? 'ok',
      action_id: result.action_id,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: 'unexpected',
      message: 'לא הצלחנו להשלים את הפעולה. ניתן לנסות שוב.',
      detail: err instanceof Error ? err.message : String(err),
    }, 500);
  }
});
