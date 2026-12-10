import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { createAdminClient, createUserClient } from '../_shared/supabase-admin.ts';
import { morningAdapter } from '../_shared/morning-adapter.ts';
import { icountAdapter } from '../_shared/icount-adapter.ts';
import { sumitAdapter } from '../_shared/sumit-adapter.ts';
import { growAdapter } from '../_shared/grow-adapter.ts';
import { cardcomAdapter } from '../_shared/cardcom-adapter.ts';
import { payplusAdapter } from '../_shared/payplus-adapter.ts';
import { tranzilaAdapter } from '../_shared/tranzila-adapter.ts';
import {
  encryptCredentials,
  encryptionConfigured,
  looksLikePlaintextCredentials,
  type CredentialEnvironment,
} from '../_shared/credential-crypto.ts';

type Body = {
  provider_slug: string;
  label?: string;
  credentials?: Record<string, unknown>;
  test_only?: boolean;
  disconnect?: boolean;
  environment?: CredentialEnvironment;
};

function isSyntheticQaCredentials(credentials: Record<string, unknown>) {
  const clientId = String(credentials?.client_id ?? '').trim();
  return clientId.startsWith('synthetic') && clientId.length < 64;
}

function auditDetail(body: Record<string, unknown>): Record<string, unknown> {
  const safe = { ...body };
  for (const k of ['client_secret', 'api_key', 'secret', 'password', 'token']) {
    if (k in safe) safe[k] = '[redacted]';
  }
  return safe;
}

async function writeAudit(
  admin: ReturnType<typeof createAdminClient>,
  row: {
    connection_id?: string | null;
    manager_id: string;
    provider_slug: string;
    action: string;
    actor_id: string;
    detail?: Record<string, unknown>;
  },
) {
  await admin.from('integration_connection_audit').insert({
    connection_id: row.connection_id ?? null,
    manager_id: row.manager_id,
    provider_slug: row.provider_slug,
    action: row.action,
    actor_id: row.actor_id,
    detail: row.detail ?? {},
  });
}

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
    const credEnv: CredentialEnvironment =
      body.environment === 'production' ? 'production' : 'sandbox';

    if (body.disconnect) {
      const { data: existing } = await admin
        .from('business_integration_connections')
        .select('id')
        .eq('manager_id', user.id)
        .eq('provider_slug', slug)
        .maybeSingle();

      await admin
        .from('business_integration_connections')
        .upsert(
          {
            manager_id: user.id,
            provider_slug: slug,
            status: 'disconnected',
            credentials_encrypted: {},
            last_error: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'manager_id,provider_slug' },
        );

      await writeAudit(admin, {
        connection_id: existing?.id ?? null,
        manager_id: user.id,
        provider_slug: slug,
        action: 'disconnect',
        actor_id: user.id,
      });

      return jsonResponse({ success: true, disconnected: true });
    }

    const creds = body.credentials ?? {};

    if (!body.test_only && Object.keys(creds).length > 0 && !encryptionConfigured()) {
      await writeAudit(admin, {
        manager_id: user.id,
        provider_slug: slug,
        action: 'save_blocked',
        actor_id: user.id,
        detail: { reason: 'encryption_key_missing' },
      });
      return jsonResponse(
        {
          error:
            'שמירת מפתחות API אינה זמינה כרגע. ניתן לבצע בדיקת חיבור בלבד (ללא שמירה) לאחר הגדרת האבטחה בשרת.',
          code: 'ENCRYPTION_NOT_CONFIGURED',
        },
        503,
      );
    }

    if (
      credEnv === 'production' &&
      Deno.env.get('INTEGRATION_ALLOW_PRODUCTION') !== 'true'
    ) {
      return jsonResponse(
        { error: 'חיבור Production לספקים חסום בסביבה זו. השתמשו ב-Sandbox בלבד.', code: 'PROD_BLOCKED' },
        403,
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const isLocalStack = /127\.0\.0\.1|localhost/.test(supabaseUrl);
    const allowSyntheticSave =
      isLocalStack && Deno.env.get('INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE') === 'true';

    if (!body.test_only && isSyntheticQaCredentials(creds) && !allowSyntheticSave) {
      return jsonResponse(
        { error: 'לא ניתן לשמור מפתחות סינתטיים. השתמשו במפתחות Sandbox אמיתיים מהספק.', code: 'SYNTHETIC_REJECTED' },
        400,
      );
    }

    let testResult: { ok: boolean; detail?: string; code?: string } = { ok: false, detail: 'ספק לא נתמך' };
    if (slug === 'morning') {
      const syntheticQa =
        credEnv === 'sandbox' &&
        isSyntheticQaCredentials(creds) &&
        (body.test_only || allowSyntheticSave);
      if (syntheticQa) {
        testResult = {
          ok: true,
          detail: 'בדיקה פנימית סינתטית — אינה חיבור אמיתי ל-Morning Sandbox',
          code: 'SYNTHETIC_QA',
        };
      } else {
        const r = await morningAdapter.testConnection(creds, credEnv);
        testResult = r.ok
          ? { ok: true, detail: r.detail }
          : { ok: false, detail: r.detail, code: r.code };
      }
    } else if (slug === 'icount') {
      const r = await icountAdapter.testConnection(creds, credEnv === 'production' ? 'production' : 'sandbox');
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    } else if (slug === 'sumit') {
      const r = await sumitAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    } else if (slug === 'grow') {
      const r = await growAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    } else if (slug === 'cardcom') {
      const r = await cardcomAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    } else if (slug === 'payplus') {
      const r = await payplusAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    } else if (slug === 'tranzila') {
      const r = await tranzilaAdapter.testConnection(creds);
      testResult = r.ok
        ? { ok: true, detail: r.detail }
        : { ok: false, detail: r.detail, code: r.code };
    }

    await writeAudit(admin, {
      manager_id: user.id,
      provider_slug: slug,
      action: testResult.ok ? 'test' : 'test_failed',
      actor_id: user.id,
      detail: auditDetail({ environment: credEnv, ok: testResult.ok }),
    });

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

    let credentialsPayload: unknown = {};
    if (Object.keys(creds).length > 0) {
      credentialsPayload = await encryptCredentials(creds, credEnv);
    }

    if (looksLikePlaintextCredentials(credentialsPayload)) {
      return jsonResponse({ error: 'שגיאת אבטחה פנימית', code: 'PLAINTEXT_REJECTED' }, 500);
    }

    const row = {
      manager_id: user.id,
      provider_slug: slug,
      label: body.label?.trim() || null,
      status: testResult.ok ? 'connected' : 'disconnected',
      credentials_encrypted: credentialsPayload,
      credentials_environment: credEnv,
      last_tested_at: new Date().toISOString(),
      last_error: testResult.ok ? null : testResult.detail ?? null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await admin
      .from('business_integration_connections')
      .upsert(row, { onConflict: 'manager_id,provider_slug' })
      .select('id, provider_slug, status, credentials_environment, last_tested_at, last_error')
      .single();

    if (error) return jsonResponse({ error: error.message }, 500);

    await writeAudit(admin, {
      connection_id: data.id,
      manager_id: user.id,
      provider_slug: slug,
      action: Object.keys(creds).length ? 'rotate' : 'save',
      actor_id: user.id,
      detail: { environment: credEnv },
    });

    return jsonResponse({ success: true, connection: data });
  } catch (e) {
    console.error('save-integration-connection error', (e as Error).message);
    return jsonResponse({ error: 'שגיאה פנימית' }, 500);
  }
});