/** The client names an existing invite or share; everything else is read from the database. */
export type NotifyTargetRef = { kind: 'invite' | 'share'; id: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rate caps live in reserve_notify_share_delivery; only the idempotency window is computed here. */
export const NOTIFY_LIMITS = {
  targetCooldownMs: 10 * 60_000,
} as const;

export function parseNotifyRequest(body: unknown): NotifyTargetRef | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((key) => key !== 'inviteId' && key !== 'shareId')) return null;
  const inviteId = typeof b.inviteId === 'string' ? b.inviteId : undefined;
  const shareId = typeof b.shareId === 'string' ? b.shareId : undefined;
  if (Boolean(inviteId) === Boolean(shareId)) return null;
  const id = (inviteId ?? shareId)!;
  if (!UUID_RE.test(id)) return null;
  return { kind: inviteId ? 'invite' : 'share', id };
}

export function isActive(expiresAt: string | null | undefined, now = Date.now()): boolean {
  return !expiresAt || Date.parse(expiresAt) > now;
}

/** One delivery per target per cooldown window; repeats inside the window are idempotent no-ops. */
export function deliveryKey(ref: NotifyTargetRef, now = Date.now()): string {
  return `${targetKeyPrefix(ref)}${Math.floor(now / NOTIFY_LIMITS.targetCooldownMs)}`;
}

export function targetKeyPrefix(ref: NotifyTargetRef): string {
  return `${ref.kind}:${ref.id}:`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** One bare address only: no display name, list separators or whitespace the provider could interpret. */
export function isPlainEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s<>,;:"'()[\]\\@]+@[^\s<>,;:"'()[\]\\@]+\.[^\s<>,;:"'()[\]\\@]{2,}$/.test(email);
}

/**
 * User-controlled text (property title, sender name, address) must not become a clickable link in mail
 * clients that auto-link bare domains. Schemes are dropped and dots before a TLD-like run get a zero-width space.
 */
export function neutralizeLinks(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\//gi, '')
    .replace(/\bwww\./gi, 'www\u200B.')
    .replace(/([\p{L}\p{N}-])\.(?=\p{L}{2,})/gu, '$1.\u200B')
    .replace(/@/g, '@\u200B')
    .trim()
    .slice(0, maxLength);
}
