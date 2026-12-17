/**
 * Sprint E — Auth Admin session revoke companion.
 * Role/ban mutations stay in SECURITY DEFINER RPCs only.
 * verify_jwt=true; service_role never reaches the browser.
 */
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';

type Body = {
  action?: 'revoke_sessions';
  targetId?: string;
};

async function assertAdmin(authHeader: string, userId: string): Promise<boolean> {
  const userClient = createUserClient(authHeader);
  const { data: rpcAdmin } = await userClient.rpc('is_admin');
  if (rpcAdmin === true) return true;
  const { data } = await userClient.from('profiles').select('role').eq('id', userId).maybeSingle();
  const role = data?.role as string | undefined;
  return role === 'admin' || role === 'superadmin';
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
    if (!(await assertAdmin(authHeader, actorId))) {
      return jsonResponse({ error: 'forbidden' }, 403);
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

    const { error: signOutError } = await admin.auth.admin.signOut(targetId, 'global');
    if (signOutError) {
      return jsonResponse({
        ok: false,
        error: 'signout_failed',
        message: 'לא הצלחנו להשלים את הפעולה. ניתן לנסות שוב.',
        detail: signOutError.message,
      }, 500);
    }

    return jsonResponse({ ok: true, action: 'revoke_sessions', targetId });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: 'unexpected',
      message: 'לא הצלחנו להשלים את הפעולה. ניתן לנסות שוב.',
      detail: err instanceof Error ? err.message : String(err),
    }, 500);
  }
});
