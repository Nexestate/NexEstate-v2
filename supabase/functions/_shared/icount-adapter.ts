/** iCount API v3 — connection test (no document issuance in QA). */
export type IcountEnv = 'sandbox' | 'production';

const BASE: Record<IcountEnv, string> = {
  sandbox: 'https://api.icount.co.il/api/v3.php',
  production: 'https://api.icount.co.il/api/v3.php',
};

export async function icountAdapterTest(credentials: Record<string, unknown>, env: IcountEnv = 'sandbox') {
  const cid = String(credentials?.company_id ?? credentials?.cid ?? '').trim();
  const apiKey = String(credentials?.api_key ?? '').trim();
  if (!cid || !apiKey) {
    return {
      ok: false as const,
      code: 'missing_credentials' as const,
      detail: 'נדרשים מזהה חברה (cid) ומפתח API מ-iCount.',
    };
  }

  const url = BASE[env] ?? BASE.sandbox;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        cid,
        user: cid,
        pass: apiKey,
        version: '3',
        method: 'get_company_info',
      }),
    });
    const text = await res.text().catch(() => '');
    if (res.ok && !/error|invalid/i.test(text.slice(0, 120))) {
      return { ok: true as const, detail: 'אימות מול iCount הצליח' };
    }
    return {
      ok: false as const,
      code: 'rejected' as const,
      detail: text.slice(0, 200) || `HTTP ${res.status}`,
    };
  } catch (err) {
    return { ok: false as const, code: 'network' as const, detail: (err as Error).message };
  }
}

export const icountAdapter = { testConnection: icountAdapterTest };