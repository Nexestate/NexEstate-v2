import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FINANCE_AUTOMATION_PREFS,
  financeAutomationPrefsStorageKey,
  mergeFinanceAutomationPrefs,
} from './financeAutomationPrefs';
import { createLocalFinanceAutomationPrefsStore } from './financeAutomationPrefsStore';

describe('financeAutomationPrefsStore (local)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
  });

  it('round-trips prefs per user id', async () => {
    const adapter = createLocalFinanceAutomationPrefsStore();
    const userId = 'user-a';
    const next = { ...DEFAULT_FINANCE_AUTOMATION_PREFS, lease_option_expiry_alerts: true };
    await adapter.save(userId, next);
    await expect(adapter.load(userId)).resolves.toEqual(next);
    expect(localStorage.getItem(financeAutomationPrefsStorageKey(userId))).toBeTruthy();
  });
});

describe('mergeFinanceAutomationPrefs', () => {
  it('ignores unknown keys from legacy storage', () => {
    const merged = mergeFinanceAutomationPrefs({ lease_ending_alerts: false, legacy_key: true });
    expect(merged.lease_ending_alerts).toBe(false);
    expect(merged.debt_escalation_alerts).toBe(true);
  });
});