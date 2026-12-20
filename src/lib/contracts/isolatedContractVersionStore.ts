export type IsolatedContractVersion = {
  id: string;
  lease_id: string;
  version_number: number;
  source: 'lease' | 'annex' | 'renewal' | 'manual';
  effective_from: string | null;
  snapshot: Record<string, unknown>;
  diff_summary: Record<string, unknown> | null;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
  supersedes_version_id: string | null;
};

const KEY = 'nexestate-isolated-contract-versions';

function read(): IsolatedContractVersion[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as IsolatedContractVersion[]) : [];
  } catch {
    return [];
  }
}

function write(rows: IsolatedContractVersion[]) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(rows));
}

export function listIsolatedVersions(leaseId: string): IsolatedContractVersion[] {
  return read()
    .filter((v) => v.lease_id === leaseId)
    .sort((a, b) => b.version_number - a.version_number);
}

export function appendIsolatedVersion(input: Omit<IsolatedContractVersion, 'id' | 'created_at'>): IsolatedContractVersion {
  const rows = read();
  const dup = rows.some(
    (v) => v.lease_id === input.lease_id && v.version_number === input.version_number,
  );
  if (dup) throw new Error('גרסה כפולה — מניעת דריסה');
  const row: IsolatedContractVersion = {
    ...input,
    id: `cv-${Math.random().toString(36).slice(2, 10)}`,
    created_at: new Date().toISOString(),
  };
  write([row, ...rows]);
  return row;
}