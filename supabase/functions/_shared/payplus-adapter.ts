import { requireFields, safeFetchJson } from './payment-provider-adapter.ts';

const PAYPLUS_SANDBOX = 'https://restapi.payplus.co.il/api/v1.0/PaymentPages/generateLink';

export async function payplusAdapterTest(credentials: Record<string, unknown>) {
  const missing = requireFields(credentials, ['api_key', 'secret_key']);
  if (missing) return missing;

  const res = await safeFetchJson(PAYPLUS_SANDBOX, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': String(credentials.api_key).trim(),
      'secret-key': String(credentials.secret_key).trim(),
    },
    body: JSON.stringify({ amount: 0, currency_code: 'ILS', charge_method: 1 }),
  });

  if (res.status === 401 || res.status === 403) {
    return { ok: false as const, code: 'rejected' as const, detail: 'מפתחות PayPlus נדחו' };
  }
  if (res.ok || res.status === 400 || res.status === 422) {
    return { ok: true as const, detail: 'PayPlus הגיב — מפתחות נבדקו (ללא חיוב)' };
  }
  if (res.status === 0) return { ok: false as const, code: 'network' as const, detail: res.body };
  return { ok: false as const, code: 'rejected' as const, detail: res.body.slice(0, 200) || `HTTP ${res.status}` };
}

export const payplusAdapter = { testConnection: payplusAdapterTest };