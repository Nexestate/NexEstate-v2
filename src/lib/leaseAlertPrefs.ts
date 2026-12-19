const PREFIX = 'nexestate-lease-alert-prefs:';
const LEAD_PREFIX = 'nexestate-lease-alert-lead-days:';
export const LEASE_ALERT_LEAD_DAY_OPTIONS = [120, 90, 60, 30, 14, 7] as const;

export type LeaseAlertPref = {
  done?: boolean;
  snoozeUntil?: string;
  leadDays?: number;
};

function key(userId: string): string {
  return `${PREFIX}${userId || 'anon'}`;
}

export function loadLeaseAlertPrefs(userId: string): Record<string, LeaseAlertPref> {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LeaseAlertPref>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLeaseAlertPrefs(userId: string, prefs: Record<string, LeaseAlertPref>): void {
  localStorage.setItem(key(userId), JSON.stringify(prefs));
}

export function markLeaseAlertDone(userId: string, alertId: string): Record<string, LeaseAlertPref> {
  const prefs = loadLeaseAlertPrefs(userId);
  prefs[alertId] = { ...prefs[alertId], done: true };
  saveLeaseAlertPrefs(userId, prefs);
  return prefs;
}

export function snoozeLeaseAlert(userId: string, alertId: string, untilYmd: string): Record<string, LeaseAlertPref> {
  const prefs = loadLeaseAlertPrefs(userId);
  prefs[alertId] = { ...prefs[alertId], done: false, snoozeUntil: untilYmd };
  saveLeaseAlertPrefs(userId, prefs);
  return prefs;
}

export function visibleLeaseAlert(
  alertId: string,
  _dueDate: string,
  today: string,
  prefs: Record<string, LeaseAlertPref>,
  daysUntil?: number,
  leadDays?: number,
): boolean {
  const pref = prefs[alertId];
  if (pref?.done) return false;
  if (pref?.snoozeUntil && pref.snoozeUntil > today) return false;
  const horizon = pref?.leadDays ?? leadDays;
  if (horizon != null && daysUntil != null && daysUntil > horizon) return false;
  return true;
}

export function loadLeaseAlertLeadDays(userId: string): number {
  try {
    const raw = localStorage.getItem(`${LEAD_PREFIX}${userId || 'anon'}`);
    const value = raw ? Number(raw) : 180;
    return LEASE_ALERT_LEAD_DAY_OPTIONS.includes(value as (typeof LEASE_ALERT_LEAD_DAY_OPTIONS)[number]) ? value : 180;
  } catch {
    return 180;
  }
}

export function saveLeaseAlertLeadDays(userId: string, days: number): void {
  localStorage.setItem(`${LEAD_PREFIX}${userId || 'anon'}`, String(days));
}
