const PREFIX = 'nexestate-lease-alert-prefs:';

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
  dueDate: string,
  today: string,
  prefs: Record<string, LeaseAlertPref>,
): boolean {
  const pref = prefs[alertId];
  if (pref?.done) return false;
  if (pref?.snoozeUntil && pref.snoozeUntil > today) return false;
  if (pref?.leadDays != null) return dueDate >= today;
  return true;
}
