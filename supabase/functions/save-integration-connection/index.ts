import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';
import { morningAdapter } from '../_shared/morning-adapter.ts';

type Body = {
  provider_slug: string;
  label?: string;
  credentials?: Record<string, unknown>;
  test_only?: boolean;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'נדרשת התחברות' }, 401);
  }

  try {
    const userClient = createUserClient(authHeader);
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return jsonResponse({ error: 'נדרשת התחברות' }, 401);

    const body = (await req.json()) as Body;
    const slug = body.provider_slug?.trim();
    if (!slug) return jsonResponse({ error: 'חסר ספק' }, 400);

    const admin = createAdminClient();
    const creds = body.credentials ?? {};

    let testResult: { ok: boolean; detail?: string; code?: string } = { ok: false, detail: 'ספק לא נתמך' };
    if (slug === 'morning') {
      const r = await morningAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    }

    if (body.test_only) {
      return jsonResponse({
        tested: true,
        ok: testResult.ok,
        detail: testResult.detail,
        code: testResult.code,
      });
    }

    if (!testResult.ok && Object.keys(creds).length > 0) {
      return jsonResponse({ error: testResult.detail ?? 'בדיקת חיבור נכשלה', code: testResult.code }, 400);
    }

    const row = {
      manager_id: user.id,
      provider_slug: slug,
      label: body.label?.trim() || null,
      status: testResult.ok ? 'connected' : 'disconnected',
      credentials_encrypted: creds,
      last_tested_at: new Date().toISOString(),
      last_error: testResult.ok ? null : testResult.detail ?? null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await admin
      .from('business_integration_connections')
      .upsert(row, { onConflict: 'manager_id,provider_slug' })
      .select('id, provider_slug, status, last_tested_at, last_error')
      .single();

    if (error) return jsonResponse({ error: error.message }, 500);

    return jsonResponse({ success: true, connection: data });
  } catch (e) {
    console.error(e);
    return jsonResponse({ error: 'שגיאה פנימית' }, 500);
  }
});