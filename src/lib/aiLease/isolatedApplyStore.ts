import { applyApprovedDiffs } from './reconcileDiff';
import type { AiLeaseExistingLeaseSnapshot, AiLeaseFieldDiff } from './types';

const STORAGE_PREFIX = 'nexestate-ai-lease-isolated-apply:';

export type IsolatedApplyAuditEvent = {
  at: number;
  action: 'snapshot' | 'apply' | 'restore' | 'reject';
  leaseId: string;
  detail: string;
};

export type IsolatedApplyVersion = {
  at: number;
  snapshot: AiLeaseExistingLeaseSnapshot;
  note: string;
};

export type IsolatedApplyRecord = {
  leaseId: string;
  productionSnapshot: AiLeaseExistingLeaseSnapshot;
  current: AiLeaseExistingLeaseSnapshot;
  versions: IsolatedApplyVersion[];
  audit: IsolatedApplyAuditEvent[];
};

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId || 'anon'}`;
}

const memoryStore = new Map<string, string>();

function kvGet(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  } catch {
    /* fall through */
  }
  return memoryStore.get(key) ?? null;
}

function kvSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch {
    /* fall through */
  }
  memoryStore.set(key, value);
}

function kvRemove(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  memoryStore.delete(key);
}

function readAll(userId: string): Record<string, IsolatedApplyRecord> {
  try {
    const raw = kvGet(storageKey(userId));
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, IsolatedApplyRecord>;
  } catch {
    return {};
  }
}

function writeAll(userId: string, data: Record<string, IsolatedApplyRecord>): void {
  kvSet(storageKey(userId), JSON.stringify(data));
}

export function loadIsolatedApplyRecord(userId: string, leaseId: string): IsolatedApplyRecord | null {
  return readAll(userId)[leaseId] ?? null;
}

export function listIsolatedApplyRecords(userId: string): IsolatedApplyRecord[] {
  return Object.values(readAll(userId));
}

/** Isolated apply never writes to Production leases. Overlay lives in this browser only. */
export function applyIsolatedLeaseDiffs(input: {
  userId: string;
  lease: AiLeaseExistingLeaseSnapshot;
  items: AiLeaseFieldDiff[];
}): IsolatedApplyRecord {
  const now = Date.now();
  const all = readAll(input.userId);
  const existing = all[input.lease.id];
  const baseline = existing?.current ?? input.lease;
  const nextSnapshot = applyApprovedDiffs(baseline, input.items);
  const approved = input.items.filter((i) => i.humanApprove && !i.applyBlocked).map((i) => i.field);
  const record: IsolatedApplyRecord = {
    leaseId: input.lease.id,
    productionSnapshot: existing?.productionSnapshot ?? input.lease,
    current: nextSnapshot,
    versions: [
      ...(existing?.versions ?? [
        { at: now, snapshot: input.lease, note: 'תמונת מצב לפני יישום מבודד' },
      ]),
      { at: now, snapshot: nextSnapshot, note: `יישום מבודד: ${approved.join(', ') || 'ללא שדות'}` },
    ],
    audit: [
      ...(existing?.audit ?? []),
      {
        at: now,
        action: 'apply',
        leaseId: input.lease.id,
        detail: `שדות שאושרו: ${approved.join(', ') || 'אין'}`,
      },
    ],
  };
  all[input.lease.id] = record;
  writeAll(input.userId, all);
  return record;
}

export function restoreIsolatedLeaseVersion(input: {
  userId: string;
  leaseId: string;
  versionIndex: number;
}): IsolatedApplyRecord | null {
  const all = readAll(input.userId);
  const record = all[input.leaseId];
  if (!record) return null;
  const version = record.versions[input.versionIndex];
  if (!version) return null;
  const next: IsolatedApplyRecord = {
    ...record,
    current: version.snapshot,
    audit: [
      ...record.audit,
      {
        at: Date.now(),
        action: 'restore',
        leaseId: input.leaseId,
        detail: `שוחזרה גרסה ${input.versionIndex + 1}`,
      },
    ],
  };
  all[input.leaseId] = next;
  writeAll(input.userId, all);
  return next;
}

export function clearIsolatedApplyForTests(userId: string): void {
  kvRemove(storageKey(userId));
}
