const STORAGE_KEY = 'nexestate-admin-tech-log';
const MAX_ENTRIES = 40;

export type AdminTechLogEntry = {
  at: string;
  code: string;
  route: string;
};

function canUseSession(): boolean {
  return typeof sessionStorage !== 'undefined';
}

export function recordAdminTechEvent(code: string, route = typeof location !== 'undefined' ? location.pathname : ''): void {
  if (!canUseSession()) return;
  try {
    const next: AdminTechLogEntry[] = [
      { at: new Date().toISOString(), code: code.slice(0, 40), route: route.slice(0, 120) },
      ...readAdminTechLog(),
    ].slice(0, MAX_ENTRIES);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}

export function readAdminTechLog(): AdminTechLogEntry[] {
  if (!canUseSession()) return [];
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AdminTechLogEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => row && typeof row.code === 'string' && typeof row.at === 'string');
  } catch {
    return [];
  }
}
