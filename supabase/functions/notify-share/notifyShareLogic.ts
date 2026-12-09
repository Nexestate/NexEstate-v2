export type NotifyShareBody = {
  recipientEmail: string;
  recipientName?: string;
  sharedByUserId?: string;
  entityType: string;
  entityId: string;
  entityName: string;
  permissionLevel: string;
  intendedRole?: string;
  isInvitation?: boolean;
  expiresAt?: string;
  idempotencyKey?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateNotifyShareBody(body: NotifyShareBody): string | null {
  if (!body.recipientEmail || !normalizeEmail(body.recipientEmail)) {
    return 'Missing required fields';
  }
  if (!EMAIL_RE.test(normalizeEmail(body.recipientEmail))) {
    return 'Invalid recipient email';
  }
  if (!body.entityId || !UUID_RE.test(body.entityId)) {
    return 'Invalid entity id';
  }
  if (!body.entityName?.trim()) {
    return 'Missing entity name';
  }
  if (!body.permissionLevel?.trim()) {
    return 'Missing permission level';
  }
  const level = body.permissionLevel.trim().toLowerCase();
  if (!['view', 'edit', 'admin'].includes(level)) {
    return 'Invalid permission level';
  }
  return null;
}

export function buildIdempotencyKey(actorId: string, body: NotifyShareBody): string {
  if (body.idempotencyKey?.trim()) {
    return `client:${body.idempotencyKey.trim()}`;
  }
  return [
    actorId,
    body.entityId,
    normalizeEmail(body.recipientEmail),
    body.isInvitation ? 'invite' : 'share',
  ].join(':');
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSec: number };

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxHits: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    const windowStart = now - this.windowMs;
    const times = (this.hits.get(key) ?? []).filter((t) => t > windowStart);
    if (times.length >= this.maxHits) {
      const oldest = times[0] ?? now;
      const retryAfterSec = Math.ceil((oldest + this.windowMs - now) / 1000);
      return { allowed: false, retryAfterSec: Math.max(1, retryAfterSec) };
    }
    times.push(now);
    this.hits.set(key, times);
    return { allowed: true };
  }
}

export class TtlIdempotencyCache {
  private readonly seen = new Map<string, number>();

  constructor(private readonly ttlMs: number) {}

  /** Returns true if this is a new request; false if duplicate within TTL. */
  register(key: string, now = Date.now()): boolean {
    const prev = this.seen.get(key);
    if (prev !== undefined && now - prev < this.ttlMs) {
      return false;
    }
    this.seen.set(key, now);
    if (this.seen.size > 5000) {
      for (const [k, t] of this.seen) {
        if (now - t > this.ttlMs) this.seen.delete(k);
      }
    }
    return true;
  }
}

export function detectImpersonationAttempt(body: NotifyShareBody, actorId: string): boolean {
  if (!body.sharedByUserId) return false;
  return body.sharedByUserId !== actorId;
}