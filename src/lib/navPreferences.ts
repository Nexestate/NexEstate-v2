export type NavPreferences = {
  pinned: string[];
  sectionOrder: string[];
  itemOrder: Record<string, string[]>;
  collapsedSections: string[];
  sidebarCollapsed: boolean;
};

export const NAV_PREFS_STORAGE_PREFIX = 'nexestate.navPrefs';

export function defaultNavPreferences(): NavPreferences {
  return {
    pinned: [],
    sectionOrder: [],
    itemOrder: {},
    collapsedSections: [],
    sidebarCollapsed: false,
  };
}

export function navPrefsStorageKey(userId?: string | null, role?: string | null): string {
  return `${NAV_PREFS_STORAGE_PREFIX}.${role ?? 'any'}.${userId ?? 'anon'}`;
}

export function parseNavPreferences(raw: unknown): NavPreferences {
  const base = defaultNavPreferences();
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, unknown>;
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const itemOrder: Record<string, string[]> = {};
  if (rec.itemOrder && typeof rec.itemOrder === 'object') {
    for (const [key, value] of Object.entries(rec.itemOrder as Record<string, unknown>)) {
      itemOrder[key] = strings(value);
    }
  }
  return {
    pinned: strings(rec.pinned),
    sectionOrder: strings(rec.sectionOrder),
    itemOrder,
    collapsedSections: strings(rec.collapsedSections),
    sidebarCollapsed: rec.sidebarCollapsed === true,
  };
}

export function readNavPreferences(userId?: string | null, role?: string | null): NavPreferences {
  try {
    const raw = localStorage.getItem(navPrefsStorageKey(userId, role));
    if (!raw) return defaultNavPreferences();
    return parseNavPreferences(JSON.parse(raw));
  } catch {
    return defaultNavPreferences();
  }
}

export function writeNavPreferences(
  prefs: NavPreferences,
  userId?: string | null,
  role?: string | null,
): void {
  try {
    localStorage.setItem(navPrefsStorageKey(userId, role), JSON.stringify(prefs));
  } catch {
    /* ignore quota */
  }
}

export function togglePinned(prefs: NavPreferences, path: string): NavPreferences {
  const pinned = prefs.pinned.includes(path)
    ? prefs.pinned.filter((item) => item !== path)
    : [...prefs.pinned, path];
  return { ...prefs, pinned };
}

export function moveInList(list: string[], from: string, to: string): string[] {
  if (from === to) return list;
  const next = list.filter((item) => item !== from);
  const idx = next.indexOf(to);
  if (idx < 0) return [...next, from];
  next.splice(idx, 0, from);
  return next;
}

export function shiftInList(list: string[], path: string, direction: -1 | 1): string[] {
  const idx = list.indexOf(path);
  if (idx < 0) return list;
  const target = idx + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item!);
  return next;
}

export function applyAllowedPaths(prefs: NavPreferences, allowed: Set<string>): NavPreferences {
  return {
    ...prefs,
    pinned: prefs.pinned.filter((path) => allowed.has(path)),
    itemOrder: Object.fromEntries(
      Object.entries(prefs.itemOrder).map(([section, paths]) => [
        section,
        paths.filter((path) => allowed.has(path)),
      ]),
    ),
  };
}

export function orderByPreference<T extends { to: string }>(items: T[], preferred: string[] | undefined): T[] {
  if (!preferred?.length) return items;
  const rank = new Map(preferred.map((path, index) => [path, index]));
  return [...items].sort((a, b) => {
    const ai = rank.has(a.to) ? rank.get(a.to)! : Number.MAX_SAFE_INTEGER;
    const bi = rank.has(b.to) ? rank.get(b.to)! : Number.MAX_SAFE_INTEGER;
    if (ai !== bi) return ai - bi;
    return 0;
  });
}

export function orderSections<T extends { title: string }>(sections: T[], preferred: string[] | undefined): T[] {
  if (!preferred?.length) return sections;
  const rank = new Map(preferred.map((title, index) => [title, index]));
  return [...sections].sort((a, b) => {
    const ai = rank.has(a.title) ? rank.get(a.title)! : Number.MAX_SAFE_INTEGER;
    const bi = rank.has(b.title) ? rank.get(b.title)! : Number.MAX_SAFE_INTEGER;
    if (ai !== bi) return ai - bi;
    return 0;
  });
}

export function toggleCollapsedSection(prefs: NavPreferences, title: string): NavPreferences {
  const collapsedSections = prefs.collapsedSections.includes(title)
    ? prefs.collapsedSections.filter((item) => item !== title)
    : [...prefs.collapsedSections, title];
  return { ...prefs, collapsedSections };
}
