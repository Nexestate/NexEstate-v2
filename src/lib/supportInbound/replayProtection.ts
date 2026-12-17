/** In-memory replay guard for dev Edge stubs; production uses support_inbound_messages.idempotency_key. */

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

export function checkProviderEventReplay(input: {
  eventId: string;
  timestampSec: number;
  nowSec?: number;
  maxAgeSec?: number;
  store?: ReplayStore;
}): ReplayCheckResult {
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAge = input.maxAgeSec ?? 86_400;
  if (nowSec - input.timestampSec > maxAge) {
    return { ok: false, reason: 'stale_event' };
  }

  const store = input.store;
  if (store?.has(input.eventId)) {
    return { ok: false, reason: 'duplicate_event' };
  }
  store?.add(input.eventId);
  return { ok: true };
}