/** Finance automation toggles — persisted via `financeAutomationPrefsService` (local now; Supabase when held SQL ships). */

export type FinanceAutomationId =
  | 'lease_ending_alerts'
  | 'overdue_payment_alerts'
  | 'debt_escalation_alerts'
  | 'indexation_review_alerts'
  | 'lease_option_expiry_alerts'
  | 'weekly_finance_digest';

export type FinanceAutomationPrefs = Record<FinanceAutomationId, boolean>;

export const FINANCE_AUTOMATION_PREFS_STORAGE_KEY = 'nexestate-finance-automation-prefs';

export function financeAutomationPrefsStorageKey(userId?: string | null): string {
  if (userId) return `${FINANCE_AUTOMATION_PREFS_STORAGE_KEY}.${userId}`;
  return FINANCE_AUTOMATION_PREFS_STORAGE_KEY;
}

export const DEFAULT_FINANCE_AUTOMATION_PREFS: FinanceAutomationPrefs = {
  lease_ending_alerts: true,
  overdue_payment_alerts: true,
  debt_escalation_alerts: true,
  indexation_review_alerts: false,
  lease_option_expiry_alerts: false,
  weekly_finance_digest: false,
};

export function mergeFinanceAutomationPrefs(
  partial: Partial<FinanceAutomationPrefs> | Record<string, unknown> | null | undefined,
): FinanceAutomationPrefs {
  if (!partial || typeof partial !== 'object') return { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
  const merged = { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
  for (const id of Object.keys(DEFAULT_FINANCE_AUTOMATION_PREFS) as FinanceAutomationId[]) {
    const v = (partial as Record<string, unknown>)[id];
    if (typeof v === 'boolean') merged[id] = v;
  }
  return merged;
}

export const FINANCE_AUTOMATION_META: Record<
  FinanceAutomationId,
  { title: string; description: string; planned: boolean }
> = {
  lease_ending_alerts: {
    title: 'התראות לפני סיום חוזה',
    description: 'סריקת חוזים פעילים לפי תאריך סיום — התראות פנימיות בלבד, ללא שינוי חוזה.',
    planned: false,
  },
  overdue_payment_alerts: {
    title: 'תשלומי שכירות באיחור',
    description: 'זיהוי lease_payments במצב overdue — ללא יצירת חיובים או גבייה אוטומטית.',
    planned: false,
  },
  debt_escalation_alerts: {
    title: 'הסלמת חוב (מעקב)',
    description: 'תשלומים באיחור מעבר לסף ימים — הכנה להתראת debt.escalation; אין גבייה אוטומטית.',
    planned: false,
  },
  indexation_review_alerts: {
    title: 'בדיקת הצמדה מתוכננת',
    description: 'לפי תאריך סקירה אופציונלי בחוזה (finance_hints) — dry-run בלבד, ללא שינוי מדד/מע״מ.',
    planned: true,
  },
  lease_option_expiry_alerts: {
    title: 'אופציות והארכה',
    description: 'תזכורת לפני מועד אופציה (finance_hints) — ללא הפעלת אופציה אוטומטית.',
    planned: true,
  },
  weekly_finance_digest: {
    title: 'דוח כספים שבועי (מייל)',
    description: 'תכנון בלבד — נשען על WP-D והרשאות מייל; כבוי כברירת מחדל.',
    planned: true,
  },
};

export function loadFinanceAutomationPrefsFromStorage(userId?: string | null): FinanceAutomationPrefs {
  try {
    const raw = localStorage.getItem(financeAutomationPrefsStorageKey(userId));
    if (!raw) return { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<FinanceAutomationPrefs>;
    return mergeFinanceAutomationPrefs(parsed);
  } catch {
    return { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
  }
}

export function saveFinanceAutomationPrefsLocal(prefs: FinanceAutomationPrefs, userId?: string | null): void {
  localStorage.setItem(financeAutomationPrefsStorageKey(userId), JSON.stringify(prefs));
}

/** Synchronous read from device storage (used for banners). Prefer async service on settings pages. */
export function loadFinanceAutomationPrefs(userId?: string | null): FinanceAutomationPrefs {
  return loadFinanceAutomationPrefsFromStorage(userId);
}

/** @deprecated Use `saveFinanceAutomationPrefs` from financeAutomationPrefsService. */
export function saveFinanceAutomationPrefs(prefs: FinanceAutomationPrefs, userId?: string | null): void {
  saveFinanceAutomationPrefsLocal(prefs, userId);
}

export function countEnabledFinanceAutomations(prefs: FinanceAutomationPrefs): number {
  return (Object.keys(DEFAULT_FINANCE_AUTOMATION_PREFS) as FinanceAutomationId[]).filter((id) => prefs[id])
    .length;
}