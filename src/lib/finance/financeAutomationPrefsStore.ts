import {
  loadFinanceAutomationPrefsFromStorage,
  mergeFinanceAutomationPrefs,
  saveFinanceAutomationPrefsLocal,
  type FinanceAutomationPrefs,
} from './financeAutomationPrefs';
import { isDemoMode, requireSupabase } from '../services/serviceHelpers';

const TABLE = 'finance_automation_prefs';

/** Abstraction for per-user finance automation toggles (local adapter today; Supabase when migration applies). */
export interface FinanceAutomationPrefsStore {
  load(userId: string | null | undefined): Promise<FinanceAutomationPrefs>;
  save(userId: string | null | undefined, prefs: FinanceAutomationPrefs): Promise<void>;
}

function isMissingRelationError(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('finance_automation_prefs') &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  );
}

/** In-memory + localStorage mirror only. */
export function createLocalFinanceAutomationPrefsStore(): FinanceAutomationPrefsStore {
  return {
    async load(userId) {
      return loadFinanceAutomationPrefsFromStorage(userId);
    },
    async save(userId, prefs) {
      saveFinanceAutomationPrefsLocal(prefs, userId);
    },
  };
}

/**
 * Best-effort Supabase own-row read/write with local fallback.
 * Never touches rent/VAT columns or ledger history tables.
 */
export function createSupabaseBackedFinanceAutomationPrefsStore(
  local: FinanceAutomationPrefsStore = createLocalFinanceAutomationPrefsStore(),
): FinanceAutomationPrefsStore {
  return {
    async load(userId) {
      const localPrefs = await local.load(userId);
      if (isDemoMode() || !userId) return localPrefs;

      try {
        const client = requireSupabase();
        const { data, error } = await client
          .from(TABLE)
          .select('prefs')
          .eq('user_id', userId)
          .maybeSingle();

        if (error) {
          if (isMissingRelationError(error.message)) return localPrefs;
          console.warn('[FinanceAutomationPrefsStore.load]', error.message);
          return localPrefs;
        }

        if (!data?.prefs) return localPrefs;
        return mergeFinanceAutomationPrefs(data.prefs as Record<string, unknown>);
      } catch {
        return localPrefs;
      }
    },

    async save(userId, prefs) {
      await local.save(userId, prefs);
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
          console.warn('[FinanceAutomationPrefsStore.save]', error.message);
        }
      } catch {
        /* local mirror already saved */
      }
    },
  };
}