import type { AiLeaseExtraction, AiLeaseExtractionFields, AiLeaseTenantHint } from './types';
import { fieldWasUserEdited } from './extractionMerge';

export type FieldMergeOrigin = 'rescan' | 'reparse';

export type FieldMergeConflict = {
  key: string;
  prior: string;
  fresh: string;
  kept: 'prior' | 'fresh';
  origin: FieldMergeOrigin;
};

export type FieldMergeTally = {
  freshNew: number;
  improved: number;
  unchanged: number;
  retainedFromPrior: number;
  conflicts: number;
};

type AnyField = NonNullable<AiLeaseExtractionFields[keyof AiLeaseExtractionFields]>;

const UNKNOWN_TENANT = 'לא זוהה שם שוכר';
/** Confidence assigned to a kept value whose alternative disagrees — below the review threshold. */
const CONFLICT_CONFIDENCE = 0.5;
/** A value only an earlier pass found is plausible but unconfirmed — keep it, but route it to review. */
const RETAINED_CONFIDENCE = 0.6;

function hasValue(field: AnyField | undefined): field is AnyField {
  if (!field || typeof field !== 'object' || !('value' in field)) return false;
  const v = field.value;
  if (v == null || v === '') return false;
  if (typeof v === 'object' && !Array.isArray(v)) {
    return Object.values(v as Record<string, unknown>).some((x) => x != null && x !== '' && x !== 'unknown');
  }
  return true;
}

function display(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value).trim();
}

function sameValue(a: unknown, b: unknown): boolean {
  return display(a).replace(/\s+/g, ' ') === display(b).replace(/\s+/g, ' ');
}

function strength(field: AnyField): number {
  const conf = typeof field.confidence === 'number' ? field.confidence : 0.55;
  const inferred = 'value_kind' in field && field.value_kind === 'inferred' ? -0.2 : 0;
  return conf + inferred;
}

function mergeOneField(
  key: string,
  prior: AnyField | undefined,
  fresh: AnyField | undefined,
  origin: FieldMergeOrigin,
  tally: FieldMergeTally,
  conflicts: FieldMergeConflict[],
): AnyField | undefined {
  if (prior && fieldWasUserEdited(prior)) return prior;
  const p = hasValue(prior);
  const f = hasValue(fresh);
  if (!p && !f) return fresh ?? prior;
  if (!p && f) {
    tally.freshNew += 1;
    return fresh;
  }
  if (p && !f) {
    tally.retainedFromPrior += 1;
    return {
      ...prior!,
      confidence: Math.min(prior!.confidence ?? RETAINED_CONFIDENCE, RETAINED_CONFIDENCE),
      retained_from: origin === 'rescan' ? 'prior_scan' : 'prior_parse',
    } as AnyField;
  }
  if (sameValue(prior!.value, fresh!.value)) {
    tally.unchanged += 1;
    return strength(fresh!) >= strength(prior!) ? fresh : prior;
  }
  tally.conflicts += 1;
  // Existing values get no seniority: the newer read is shown unless the earlier one is clearly stronger.
  // Either way the field is flagged as a conflict and the user decides.
  const keepFresh = strength(prior!) <= strength(fresh!) + 0.05;
  const kept = keepFresh ? fresh! : prior!;
  const other = keepFresh ? prior! : fresh!;
  if (keepFresh) tally.improved += 1;
  conflicts.push({
    key,
    prior: display(prior!.value),
    fresh: display(fresh!.value),
    kept: keepFresh ? 'fresh' : 'prior',
    origin,
  });
  return {
    ...kept,
    confidence: Math.min(kept.confidence ?? CONFLICT_CONFIDENCE, CONFLICT_CONFIDENCE),
    alternate_values: [...((kept as { alternate_values?: unknown[] }).alternate_values ?? []), other.value],
  } as AnyField;
}

function manualTenantKeys(extraction: AiLeaseExtraction): string[] {
  return extraction.document_meta.manual_tenant_hint_keys ?? [];
}

function mergeTenantHint(
  prior: AiLeaseExtraction,
  fresh: AiLeaseExtraction,
  origin: FieldMergeOrigin,
  tally: FieldMergeTally,
  conflicts: FieldMergeConflict[],
): AiLeaseTenantHint {
  const manual = new Set(manualTenantKeys(prior));
  const p = prior.tenant_hint as Record<string, unknown>;
  const f = fresh.tenant_hint as Record<string, unknown>;
  const out: Record<string, unknown> = { ...f };
  // A read that found a registered company number identifies the party better than one that did not;
  // without this a contact person from a weak read would outlive a correct company read.
  const hasHp = (h: Record<string, unknown>) => typeof h.company_number === 'string' && /^\d{9}$/.test(h.company_number);
  const preferFresh = hasHp(f) && !hasHp(p);
  const keys = new Set([...Object.keys(p), ...Object.keys(f)]);
  for (const key of keys) {
    if (manual.has(key)) {
      out[key] = p[key];
      continue;
    }
    const pv = typeof p[key] === 'string' ? (p[key] as string).trim() : '';
    const fv = typeof f[key] === 'string' ? (f[key] as string).trim() : '';
    const pReal = Boolean(pv) && !(key === 'display_name' && pv === UNKNOWN_TENANT);
    const fReal = Boolean(fv) && !(key === 'display_name' && fv === UNKNOWN_TENANT);
    if (!pReal && !fReal) continue;
    if (pReal && !fReal) {
      out[key] = p[key];
      tally.retainedFromPrior += 1;
    } else if (!pReal && fReal) {
      tally.freshNew += 1;
    } else if (pv === fv) {
      tally.unchanged += 1;
    } else {
      tally.conflicts += 1;
      out[key] = preferFresh ? f[key] : p[key];
      conflicts.push({ key: `tenant.${key}`, prior: pv, fresh: fv, kept: preferFresh ? 'fresh' : 'prior', origin });
    }
  }
  return out as AiLeaseTenantHint;
}

/**
 * Field-level merge shared by rescans and parser upgrades.
 * - user corrections always win
 * - a value missing from the new pass never erases a prior value
 * - disagreeing values are kept for review (lowered confidence + alternate), never silently replaced
 */
export function mergeExtractionsFieldLevel(
  prior: AiLeaseExtraction,
  fresh: AiLeaseExtraction,
  origin: FieldMergeOrigin,
): { extraction: AiLeaseExtraction; tally: FieldMergeTally; conflicts: FieldMergeConflict[] } {
  const tally: FieldMergeTally = { freshNew: 0, improved: 0, unchanged: 0, retainedFromPrior: 0, conflicts: 0 };
  const conflicts: FieldMergeConflict[] = [];
  const fields: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(prior.fields), ...Object.keys(fresh.fields)]);
  for (const key of keys) {
    const merged = mergeOneField(
      key,
      prior.fields[key as keyof AiLeaseExtractionFields] as AnyField | undefined,
      fresh.fields[key as keyof AiLeaseExtractionFields] as AnyField | undefined,
      origin,
      tally,
      conflicts,
    );
    if (merged !== undefined) fields[key] = merged;
  }
  const tenant_hint = mergeTenantHint(prior, fresh, origin, tally, conflicts);
  const manualKeys = manualTenantKeys(prior);
  return {
    extraction: {
      ...fresh,
      tenant_hint,
      fields: fields as AiLeaseExtractionFields,
      document_meta: {
        ...fresh.document_meta,
        ...(manualKeys.length ? { manual_tenant_hint_keys: manualKeys } : {}),
        field_conflicts: conflicts,
      },
    },
    tally,
    conflicts,
  };
}
