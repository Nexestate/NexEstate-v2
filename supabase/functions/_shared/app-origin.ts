/** Treat www and apex as the same app origin for signing URLs. */
export function normalizeAppHostname(hostname: string): string {
  return hostname.replace(/^www\./i, '').toLowerCase();
}

export function isSameAppOrigin(urlA: string, urlB: string): boolean {
  try {
    const a = new URL(urlA);
    const b = new URL(urlB);
    return (
      normalizeAppHostname(a.hostname) === normalizeAppHostname(b.hostname) &&
      a.protocol === b.protocol
    );
  } catch {
    return false;
  }
}

export function extractSigningTokenFromUrl(url?: string): string | null {
  if (!url?.trim()) return null;
  try {
    const u = new URL(url.trim());
    const m = u.pathname.match(/\/sign\/([^/]+)\/?$/);
    return m?.[1]?.trim() || null;
  } catch {
    return null;
  }
}