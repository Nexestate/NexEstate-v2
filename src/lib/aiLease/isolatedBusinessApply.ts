export type IsolatedBusinessRecord = {
  id: string;
  kind: 'tenant' | 'unit' | 'lease';
  label: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

const PREFIX = 'nexestate-ai-lease-isolated-business:';

function key(userId: string): string {
  return `${PREFIX}${userId || 'anon'}`;
}

export function loadIsolatedBusinessRecords(userId: string): IsolatedBusinessRecord[] {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as IsolatedBusinessRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Isolated ledger only. Never writes production tenants, units, or the 29 live leases. */
export function applyIsolatedBusinessActions(input: {
  userId: string;
  actions: Array<Omit<IsolatedBusinessRecord, 'id' | 'createdAt'>>;
}): IsolatedBusinessRecord[] {
  const current = loadIsolatedBusinessRecords(input.userId);
  const created = input.actions.map((action) => ({
    ...action,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }));
  const next = [...created, ...current];
  localStorage.setItem(key(input.userId), JSON.stringify(next));
  return next;
}
