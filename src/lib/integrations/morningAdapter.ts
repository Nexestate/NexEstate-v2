import type { IntegrationProviderAdapter } from './providerAdapter';

const MORNING_SANDBOX_BASE = 'https://sandbox.d.greeninvoice.co.il/api/v1';

export const morningAdapter: IntegrationProviderAdapter = {
  slug: 'morning',
  async testConnection(credentials) {
    const clientId = String(credentials?.client_id ?? '').trim();
    const clientSecret = String(credentials?.client_secret ?? '').trim();
    if (!clientId || !clientSecret) {
      return { ok: false, code: 'missing_credentials', detail: 'נדרשים מזהה לקוח וסיסמת API מ-Morning.' };
    }
    try {
      const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'client_credentials',
      });
      const res = await fetch(`${MORNING_SANDBOX_BASE}/account/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      if (res.ok) return { ok: true, detail: 'חיבור Sandbox הצליח' };
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        code: res.status >= 500 ? 'network' : 'rejected',
        detail: text.slice(0, 200) || `HTTP ${res.status}`,
      };
    } catch (err) {
      return { ok: false, code: 'network', detail: (err as Error).message };
    }
  },
};