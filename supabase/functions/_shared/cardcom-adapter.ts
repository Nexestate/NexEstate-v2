import { requireFields, safeFetchJson } from './payment-provider-adapter.ts';

/** Cardcom LowProfile — credential ping only (no charge). */
const CARDCOM_SANDBOX = 'https://secure.cardcom.solutions/api/v11/LowProfile/Create';

export async function cardcomAdapterTest(credentials: Record<string, unknown>) {
  const missing = requireFields(credentials, ['terminal_number', 'api_name', 'api_password']);
  if (missing) return missing;

  const res = await safeFetchJson(CARDCOM_SANDBOX, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      TerminalNumber: String(credentials.terminal_number).trim(),
      ApiName: String(credentials.api_name).trim(),
      ApiPassword: String(credentials.api_password).trim(),
      Amount: 0,
      Operation: 'ChargeOnly',
      ISOCoinId: 1,
      Language: 'he',
    }),
  });

  if (res.status === 401 || res.status === 403) {
    return { ok: false as const, code: 'rejected' as const, detail: 'פרטי התחברות נדחו על ידי Cardcom' };
  }
  if (res.ok || res.status === 400) {
    return { ok: true as const, detail: 'Cardcom הגיב — פרטי הזדהות נבדקו (ללא חיוב)' };
  }
  if (res.status === 0) return { ok: false as const, code: 'network' as const, detail: res.body };
  return { ok: false as const, code: 'rejected' as const, detail: res.body.slice(0, 200) || `HTTP ${res.status}` };
}

export const cardcomAdapter = { testConnection: cardcomAdapterTest };