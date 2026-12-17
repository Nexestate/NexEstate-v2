import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  countEnabledFinanceAutomations,
  DEFAULT_FINANCE_AUTOMATION_PREFS,
  financeAutomationPrefsStorageKey,
  loadFinanceAutomationPrefsFromStorage,
  mergeFinanceAutomationPrefs,
  saveFinanceAutomationPrefsLocal,
} from './financeAutomationPrefs';

describe('financeAutomationPrefs', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      clear: () => store.clear(),
    });
  });

  it('returns defaults when storage empty', () => {
    expect(loadFinanceAutomationPrefsFromStorage()).toEqual(DEFAULT_FINANCE_AUTOMATION_PREFS);
  });

  it('merges partial stored prefs', () => {
    localStorage.setItem(
      financeAutomationPrefsStorageKey(),
      JSON.stringify({ overdue_payment_alerts: false }),
    );
    expect(loadFinanceAutomationPrefsFromStorage().overdue_payment_alerts).toBe(false);
    expect(loadFinanceAutomationPrefsFromStorage().lease_ending_alerts).toBe(true);
  });

  it('persists round-trip per user key', () => {
    const next = { ...DEFAULT_FINANCE_AUTOMATION_PREFS, weekly_finance_digest: true };
    saveFinanceAutomationPrefsLocal(next, 'uid-1');
    expect(loadFinanceAutomationPrefsFromStorage('uid-1')).toEqual(next);
  });

  it('counts enabled toggles', () => {
    expect(countEnabledFinanceAutomations(DEFAULT_FINANCE_AUTOMATION_PREFS)).toBe(3);
    expect(
      countEnabledFinanceAutomations({
        ...DEFAULT_FINANCE_AUTOMATION_PREFS,
        weekly_finance_digest: true,
        indexation_review_alerts: true,
      }),
    ).toBe(5);
  });

  it('merge adds new automation keys for legacy JSON blobs', () => {
    const legacy = { lease_ending_alerts: false };
    expect(mergeFinanceAutomationPrefs(legacy).debt_escalation_alerts).toBe(true);
  });
});