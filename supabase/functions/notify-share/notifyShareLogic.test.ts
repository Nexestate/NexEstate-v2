import { describe, expect, it } from 'vitest';
import {
  buildIdempotencyKey,
  detectImpersonationAttempt,
  normalizeEmail,
  SlidingWindowRateLimiter,
  TtlIdempotencyCache,
  validateNotifyShareBody,
  type NotifyShareBody,
} from './notifyShareLogic';

const ACTOR = '11111111-1111-4111-8111-111111111111';
const PROPERTY = '22222222-2222-4222-8222-222222222222';

function baseBody(overrides: Partial<NotifyShareBody> = {}): NotifyShareBody {
  return {
    recipientEmail: 'buyer@example.com',
    entityType: 'נכס',
    entityId: PROPERTY,
    entityName: 'דירת בדיקה',
    permissionLevel: 'view',
    ...overrides,
  };
}

describe('validateNotifyShareBody', () => {
  it('accepts a valid share payload', () => {
    expect(validateNotifyShareBody(baseBody())).toBeNull();
  });

  it('rejects invalid email', () => {
    expect(validateNotifyShareBody(baseBody({ recipientEmail: 'not-an-email' }))).toBeTruthy();
  });

  it('rejects foreign property id', () => {
    expect(validateNotifyShareBody(baseBody({ entityId: 'not-a-uuid' }))).toBeTruthy();
  });

  it('rejects invalid permission level', () => {
    expect(validateNotifyShareBody(baseBody({ permissionLevel: 'superuser' }))).toBeTruthy();
  });
});

describe('impersonation detection', () => {
  it('flags when client sends a different sharedByUserId', () => {
    const other = '33333333-3333-4333-8333-333333333333';
    expect(detectImpersonationAttempt(baseBody({ sharedByUserId: other }), ACTOR)).toBe(true);
  });

  it('allows omitted sharedByUserId', () => {
    expect(detectImpersonationAttempt(baseBody(), ACTOR)).toBe(false);
  });

  it('allows matching sharedByUserId', () => {
    expect(detectImpersonationAttempt(baseBody({ sharedByUserId: ACTOR }), ACTOR)).toBe(false);
  });
});

describe('idempotency', () => {
  it('treats duplicate keys within TTL as duplicates', () => {
    const cache = new TtlIdempotencyCache(60_000);
    const key = buildIdempotencyKey(ACTOR, baseBody({ isInvitation: true }));
    expect(cache.register(key, 1_000)).toBe(true);
    expect(cache.register(key, 1_500)).toBe(false);
  });

  it('builds stable keys for duplicate request detection', () => {
    const a = buildIdempotencyKey(ACTOR, baseBody());
    const b = buildIdempotencyKey(ACTOR, baseBody({ recipientEmail: ' Buyer@Example.com ' }));
    expect(a).toBe(b);
    expect(normalizeEmail(' Buyer@Example.com ')).toBe('buyer@example.com');
  });
});

describe('rate limiting', () => {
  it('blocks after max hits in window', () => {
    const limiter = new SlidingWindowRateLimiter(2, 10_000);
    const key = 'actor-1';
    expect(limiter.check(key, 0).allowed).toBe(true);
    expect(limiter.check(key, 1).allowed).toBe(true);
    const third = limiter.check(key, 2);
    expect(third.allowed).toBe(false);
    if (!third.allowed) {
      expect(third.retryAfterSec).toBeGreaterThan(0);
    }
  });
});