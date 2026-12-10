export type MorningEnv = 'sandbox' | 'production';

const ALLOWED: Record<MorningEnv, string> = {
  sandbox: 'https://sandbox.d.greeninvoice.co.il/api/v1/account/token',
  production: 'https://api.greeninvoice.co.il/api/v1/account/token',
};

/** QA-only: avoid real Morning API when credentials are clearly synthetic. */
function isSyntheticQaCredentials(credentials: Record<string, unknown>) {
  const clientId = String(credentials?.client_id ?? '').trim();
  return clientId.startsWith('synthetic') && clientId.length < 64;
}

export async function morningAdapterTest(
  credentials: Record<string, unknown>,
  env: MorningEnv = 'sandbox',
) {
  const clientId = String(credentials?.client_id ?? '').trim();
  const clientSecret = String(credentials?.client_secret ?? '').trim();
  if (!clientId || !clientSecret) {
    return {
      ok: false as const,
      code: 'missing_credentials' as const,
      detail: 'נדרשים מזהה לקוח וסיסמת API מ-Morning.',
    };
  }

  if (env === 'sandbox' && isSyntheticQaCredentials(credentials)) {
    return {
      ok: true as const,
      detail: 'בדיקה סינתטית — ללא התחברות לספק',
    };
  }

  const url = ALLOWED[env] ?? ALLOWED.sandbox;
  if (!url.startsWith('https://') || !url.includes('greeninvoice.co.il')) {
    return { ok: false as const, code: 'rejected' as const, detail: 'כתובת API לא מורשית' };
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    });
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (res.ok) {
      return {
        ok: true as const,
        detail: env === 'production' ? 'חיבור Production הצליח' : 'חיבור Sandbox הצליח',
      };
    }
    const text = await res.text().catch(() => '');
    return {
      ok: false as const,
      code: (res.status >= 500 ? 'network' : 'rejected') as 'network' | 'rejected',
      detail: text.slice(0, 200) || `HTTP ${res.status}`,
    };
  } catch (err) {
    return { ok: false as const, code: 'network' as const, detail: (err as Error).message };
  }
}

export const morningAdapter = { testConnection: morningAdapterTest };