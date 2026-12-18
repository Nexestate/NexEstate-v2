/**
 * Stale-event check + in-memory replay store for unit tests only.
 * Production Edge uses durable support_inbound_messages (see durableStore.ts).
 *
 * Stale policy:
 * - Svix signature already rejects timestamp skew beyond ±300s (401).
 * - Events whose signed timestamp is older than 24h return 200 `stale_event`
 *   so the provider does not retry forever; they are not processed.
 */

export type ReplayStore = {
  has(key: string): boolean;
  add(key: string): void;
};

export function createBoundedReplayStore(maxSize: number): ReplayStore {
  const keys = new Set<string>();
  return {
    has(key: string) {
      return keys.has(key);
    },
    add(key: string) {
      if (keys.has(key)) return;
      keys.add(key);
      if (keys.size > maxSize) {
        const first = keys.values().next().value;
        if (first) keys.delete(first);
      }
    },
  };
}

export type ReplayCheckResult =
  | { ok: true }
  | { ok: false; reason: 'duplicate_event' | 'stale_event' };

export function isStaleProviderEvent(input: {
  timestampSec: number;
  nowSec?: number;
  maxAgeSec?: number;
}): boolean {
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAge = input.maxAgeSec ?? 86_400;
  return nowSec - input.timestampSec > maxAge;
}

export function checkProviderEventReplay(input: {
  eventId: string;
  timestampSec: number;
  nowSec?: number;
  maxAgeSec?: number;
  store?: ReplayStore;
}): ReplayCheckResult {
  if (isStaleProviderEvent(input)) {
    return { ok: false, reason: 'stale_event' };
  }

  const store = input.store;
  if (store?.has(input.eventId)) {
    return { ok: false, reason: 'duplicate_event' };
  }
  store?.add(input.eventId);
  return { ok: true };
}
