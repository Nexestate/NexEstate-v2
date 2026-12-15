/** Allow only same-origin relative paths after login (preserve support/settings deep links). */
export function sanitizeInternalNext(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const next = raw.trim();
  if (!next.startsWith('/') || next.startsWith('//')) return null;
  if (next.startsWith('/sign/')) return null;
  return next;
}