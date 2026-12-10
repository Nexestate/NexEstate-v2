export type AdapterTestResult =
  | { ok: true; detail?: string }
  | { ok: false; code: 'missing_credentials' | 'unsupported' | 'network' | 'rejected'; detail: string };

/** Shared helpers for Israeli payment provider sandbox checks (no live charges). */

export function requireFields(
  credentials: Record<string, unknown>,
  keys: string[],
): AdapterTestResult | null {
  for (const k of keys) {
    if (!String(credentials[k] ?? '').trim()) {
      return { ok: false, code: 'missing_credentials', detail: `חסר שדה: ${k}` };
    }
  }
  return null;
}

export async function safeFetchJson(
  url: string,
  init: RequestInit,
): Promise<{ ok: boolean; status: number; body: string }> {
  try {
    const res = await fetch(url, init);
    const body = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, body: (err as Error).message };
  }
}