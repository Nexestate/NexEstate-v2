import { describe, expect, it } from 'vitest';
import { checkProviderEventReplay, createBoundedReplayStore } from './replayProtection';

describe('checkProviderEventReplay', () => {
  const now = 1_700_000_000;

  it('accepts first sight of event id', () => {
    const store = createBoundedReplayStore(10);
    expect(
      checkProviderEventReplay({ eventId: 'evt_a', timestampSec: now, nowSec: now, store }),
    ).toEqual({ ok: true });
  });

  it('rejects duplicate svix-id in store', () => {
    const store = createBoundedReplayStore(10);
    const input = { eventId: 'evt_dup', timestampSec: now, nowSec: now, store };
    expect(checkProviderEventReplay(input)).toEqual({ ok: true });
    expect(checkProviderEventReplay(input)).toEqual({ ok: false, reason: 'duplicate_event' });
  });

  it('rejects stale events beyond maxAgeSec', () => {
    const store = createBoundedReplayStore(10);
    expect(
      checkProviderEventReplay({
        eventId: 'evt_old',
        timestampSec: now - 100_000,
        nowSec: now,
        maxAgeSec: 86_400,
        store,
      }),
    ).toEqual({ ok: false, reason: 'stale_event' });
  });

  it('bounds store size by evicting oldest insertion', () => {
    const store = createBoundedReplayStore(1);
    expect(checkProviderEventReplay({ eventId: 'e1', timestampSec: now, nowSec: now, store })).toEqual({
      ok: true,
    });
    expect(checkProviderEventReplay({ eventId: 'e1', timestampSec: now, nowSec: now, store })).toEqual({
      ok: false,
      reason: 'duplicate_event',
    });
    expect(checkProviderEventReplay({ eventId: 'e2', timestampSec: now, nowSec: now, store })).toEqual({
      ok: true,
    });
    expect(checkProviderEventReplay({ eventId: 'e1', timestampSec: now, nowSec: now, store })).toEqual({
      ok: true,
    });
  });
});