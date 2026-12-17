/** Planned finance automations — local preview only; no server-side money writes. */

export type FinanceAutomationId = 'lease_ending_alerts' | 'overdue_payment_alerts' | 'weekly_finance_digest';

export type FinanceAutomationPrefs = Record<FinanceAutomationId, boolean>;

const STORAGE_KEY = 'nexestate-finance-automation-prefs';

export const DEFAULT_FINANCE_AUTOMATION_PREFS: FinanceAutomationPrefs = {
  lease_ending_alerts: true,
  overdue_payment_alerts: true,
  weekly_finance_digest: false,
};

export const FINANCE_AUTOMATION_META: Record<
  FinanceAutomationId,
  { title: string; description: string; planned: boolean }
> = {
  lease_ending_alerts: {
    title: 'התראות לפני סיום חוזה',
    description: 'תזכורת כשחוזה פעיל מסתיים בטווח שהגדרתם (ייעודך: התראות פנימיות, לא מייל אוטומטי).',
    planned: true,
  },
  overdue_payment_alerts: {
    title: 'תשלומי שכירות באיחור',
    description: 'סיכום יומי לפי lease_payments ודוחות — ללא יצירת חיובים או גבייה אוטומטית.',
    planned: true,
  },
  weekly_finance_digest: {
    title: 'דוח כספים שבועי (מייל)',
    description: 'תכנון בלבד — נשען על WP-D והרשאות מייל; כבוי כברירת מחדל.',
    planned: true,
  },
};

export function loadFinanceAutomationPrefs(): FinanceAutomationPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<FinanceAutomationPrefs>;
    return { ...DEFAULT_FINANCE_AUTOMATION_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_FINANCE_AUTOMATION_PREFS };
  }
}

export function saveFinanceAutomationPrefs(prefs: FinanceAutomationPrefs): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export function countEnabledFinanceAutomations(prefs: FinanceAutomationPrefs): number {
  return (Object.keys(DEFAULT_FINANCE_AUTOMATION_PREFS) as FinanceAutomationId[]).filter((id) => prefs[id])
    .length;
}