import { describe, expect, it, vi, beforeEach } from 'vitest';
import { buildTenantPortalInbox } from './mergePortalMessages';

describe('mergePortalMessages', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      clear: () => store.clear(),
    });
  });

  it('includes demo messages when log empty', () => {
    const inbox = buildTenantPortalInbox();
    expect(inbox.length).toBeGreaterThanOrEqual(2);
    expect(inbox[0]?.subject).toBeTruthy();
  });
});