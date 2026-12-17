import {
  mergeFinanceAutomationPrefs,
  loadFinanceAutomationPrefs as loadFinanceAutomationPrefsFromStorage,
  saveFinanceAutomationPrefsLocal,
  type FinanceAutomationPrefs,
} from '../finance/financeAutomationPrefs';
import { isDemoMode, requireSupabase } from './serviceHelpers';

const TABLE = 'finance_automation_prefs';

function isMissingRelationError(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('finance_automation_prefs') &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  );
}

/**
 * Load finance automation toggles: Supabase own-row when authenticated and table exists;
 * otherwise merge with per-user localStorage. Never reads/writes rent/VAT or ledger history.
 */
export async function loadFinanceAutomationPrefs(userId?: string | null): Promise<FinanceAutomationPrefs> {
  const local = loadFinanceAutomationPrefsFromStorage(userId);

  if (isDemoMode() || !userId) return local;

  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from(TABLE)
      .select('prefs')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (isMissingRelationError(error.message)) return local;
      console.warn('[loadFinanceAutomationPrefs]', error.message);
      return local;
    }

    if (!data?.prefs) return local;
    return mergeFinanceAutomationPrefs(data.prefs as Record<string, unknown>);
  } catch {
    return local;
  }
}

/** Persist toggles to Supabase (best-effort) and always mirror to localStorage. */
export async function saveFinanceAutomationPrefs(
  userId: string | null | undefined,
  prefs: FinanceAutomationPrefs,
): Promise<void> {
  saveFinanceAutomationPrefsLocal(prefs, userId);

  if (isDemoMode() || !userId) return;

  try {
    const client = requireSupabase();
    const { error } = await client.from(TABLE).upsert(
      {
        user_id: userId,
        prefs,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );

    if (error && !isMissingRelationError(error.message)) {
      console.warn('[saveFinanceAutomationPrefs]', error.message);
    }
  } catch {
    /* local mirror already saved */
  }
}