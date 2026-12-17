import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  countEnabledFinanceAutomations,
  DEFAULT_FINANCE_AUTOMATION_PREFS,
  FINANCE_AUTOMATION_PREFS_STORAGE_KEY,
  loadFinanceAutomationPrefs,
  mergeFinanceAutomationPrefs,
  saveFinanceAutomationPrefs,
} from './financeAutomationPrefs';

const KEY = FINANCE_AUTOMATION_PREFS_STORAGE_KEY;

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
    expect(loadFinanceAutomationPrefs()).toEqual(DEFAULT_FINANCE_AUTOMATION_PREFS);
  });

  it('merges partial stored prefs', () => {
    localStorage.setItem(KEY, JSON.stringify({ overdue_payment_alerts: false }));
    expect(loadFinanceAutomationPrefs().overdue_payment_alerts).toBe(false);
    expect(loadFinanceAutomationPrefs().lease_ending_alerts).toBe(true);
  });

  it('persists round-trip', () => {
    const next = { ...DEFAULT_FINANCE_AUTOMATION_PREFS, weekly_finance_digest: true };
    saveFinanceAutomationPrefs(next);
    expect(loadFinanceAutomationPrefs()).toEqual(next);
  });

  it('mergeFinanceAutomationPrefs ignores unknown keys and keeps defaults', () => {
    expect(
      mergeFinanceAutomationPrefs({
        overdue_payment_alerts: false,
        unknown_flag: true,
        weekly_finance_digest: 'yes',
      }),
    ).toEqual({
      ...DEFAULT_FINANCE_AUTOMATION_PREFS,
      overdue_payment_alerts: false,
    });
  });

  it('counts enabled toggles', () => {
    expect(countEnabledFinanceAutomations(DEFAULT_FINANCE_AUTOMATION_PREFS)).toBe(2);
    expect(
      countEnabledFinanceAutomations({
        ...DEFAULT_FINANCE_AUTOMATION_PREFS,
        weekly_finance_digest: true,
      }),
    ).toBe(3);
  });
});