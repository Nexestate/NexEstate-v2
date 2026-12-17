import type { FinanceAutomationPrefs } from '../finance/financeAutomationPrefs';
import {
  createSupabaseBackedFinanceAutomationPrefsStore,
  type FinanceAutomationPrefsStore,
} from '../finance/financeAutomationPrefsStore';

let store: FinanceAutomationPrefsStore = createSupabaseBackedFinanceAutomationPrefsStore();

/** Test hook — inject an in-memory store without Supabase. */
export function setFinanceAutomationPrefsStoreForTests(next: FinanceAutomationPrefsStore): void {
  store = next;
}

export function resetFinanceAutomationPrefsStore(): void {
  store = createSupabaseBackedFinanceAutomationPrefsStore();
}

export function loadFinanceAutomationPrefs(userId?: string | null): Promise<FinanceAutomationPrefs> {
  return store.load(userId);
}

export function saveFinanceAutomationPrefs(
  userId: string | null | undefined,
  prefs: FinanceAutomationPrefs,
): Promise<void> {
  return store.save(userId, prefs);
}