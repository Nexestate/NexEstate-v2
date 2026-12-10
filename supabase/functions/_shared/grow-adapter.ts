import { requireFields, safeFetchJson } from './payment-provider-adapter.ts';

const GROW_SANDBOX = 'https://sandbox.meshulam.co.il/api/light/server/1.0';

export async function growAdapterTest(credentials: Record<string, unknown>) {
  const missing = requireFields(credentials, ['api_key', 'user_id']);
  if (missing) return missing;

  const apiKey = String(credentials.api_key).trim();
  const userId = String(credentials.user_id).trim();

  const res = await safeFetchJson(`${GROW_SANDBOX}/getPaymentProcessInfo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, apiKey, pageCode: 'sandbox_ping' }),
  });

  if (res.ok) return { ok: true as const, detail: 'תגובה מ-Sandbox של GROW התקבלה' };
  if (res.status === 0) return { ok: false as const, code: 'network' as const, detail: res.body };
  return {
    ok: false as const,
    code: res.status >= 500 ? 'network' : 'rejected',
    detail: res.body.slice(0, 200) || `HTTP ${res.status}`,
  };
}

export const growAdapter = { testConnection: growAdapterTest };