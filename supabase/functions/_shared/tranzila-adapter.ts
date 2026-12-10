import { requireFields } from './payment-provider-adapter.ts';

/** Tranzila: validate credential shape; live handshake requires merchant terminal allowlist. */
export async function tranzilaAdapterTest(credentials: Record<string, unknown>) {
  const missing = requireFields(credentials, ['supplier', 'tranzila_token']);
  if (missing) return missing;

  const supplier = String(credentials.supplier).trim();
  if (!/^\d+$/.test(supplier)) {
    return { ok: false as const, code: 'rejected' as const, detail: 'מספר ספק (supplier) אינו תקין' };
  }

  return {
    ok: true as const,
    detail: 'מבנה פרטי Tranzila תקין — אימות מלא דורש IP מאושר אצל הספק (ללא חיוב בבדיקה זו)',
  };
}

export const tranzilaAdapter = { testConnection: tranzilaAdapterTest };