export type LinkedRecordSnapshot = {
  tenant: Record<string, unknown> | null;
  unit: Record<string, unknown> | null;
  lease: Record<string, unknown> | null;
};

export type ApprovedImportField = {
  key: string;
  approved: boolean;
  documentValue: unknown;
  foundInDocument: boolean;
};

export type AtomicImportPlan = {
  writes: LinkedRecordSnapshot;
  untouchedKeys: string[];
  inferredPayment: false;
};

const PAYMENT_KEYS = new Set(['payment_received', 'paid', 'amount_paid']);

function applyApproved(
  existing: Record<string, unknown> | null,
  fields: ApprovedImportField[],
  prefix: string,
): { next: Record<string, unknown> | null; untouched: string[] } {
  if (!existing && fields.every((f) => !f.approved)) return { next: existing, untouched: fields.map((f) => f.key) };
  const next = { ...(existing ?? {}) };
  const untouched: string[] = [];
  for (const field of fields) {
    if (!field.key.startsWith(prefix)) continue;
    const shortKey = field.key.slice(prefix.length);
    if (PAYMENT_KEYS.has(shortKey)) {
      untouched.push(field.key);
      continue;
    }
    if (!field.approved || !field.foundInDocument || field.documentValue == null || field.documentValue === '') {
      untouched.push(field.key);
      continue;
    }
    next[shortKey] = field.documentValue;
  }
  return { next, untouched };
}

/** Missing document fields never overwrite existing values. Payment is never inferred from a lease. */
export function buildAtomicImportPlan(
  existing: LinkedRecordSnapshot,
  fields: ApprovedImportField[],
): AtomicImportPlan {
  const tenant = applyApproved(existing.tenant, fields, 'tenant.');
  const unit = applyApproved(existing.unit, fields, 'unit.');
  const lease = applyApproved(existing.lease, fields, 'lease.');
  return {
    writes: { tenant: tenant.next, unit: unit.next, lease: lease.next },
    untouchedKeys: [...tenant.untouched, ...unit.untouched, ...lease.untouched],
    inferredPayment: false,
  };
}

export function applyAtomicImportPlan<T>(
  snapshot: T,
  write: (current: T) => T,
  failAfterWrite = false,
): T {
  const before = structuredClone(snapshot);
  try {
    const next = write(structuredClone(snapshot));
    if (failAfterWrite) throw new Error('simulated_partial_failure');
    return next;
  } catch (err) {
    void before;
    throw err;
  }
}
