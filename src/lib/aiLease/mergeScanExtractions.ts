import type { AiLeaseExtraction, AiLeaseExtractionFields, AiLeaseTenantHint } from './types';
import { fieldWasUserEdited, mergeExtractionAfterReparse } from './extractionMerge';
import { extractionRichnessScore } from './extractionRichness';

export type ScanFieldChangeKind =
  | 'fresh_new'
  | 'fresh_improved'
  | 'unchanged'
  | 'retained_from_prior'
  | 'conflict';

export type ScanMergeSummary = {
  freshNew: number;
  improved: number;
  unchanged: number;
  retainedFromPrior: number;
  conflicts: number;
  priorRichness: number;
  freshRichness: number;
  mergedRichness: number;
};

function fieldStrength(
  field: AiLeaseExtractionFields[keyof AiLeaseExtractionFields] | undefined,
): number {
  if (!field || typeof field !== 'object') return 0;
  if (fieldWasUserEdited(field)) return 10_000;
  const v = field.value;
  if (v == null || v === '') return 0;
  const conf = typeof field.confidence === 'number' ? field.confidence : 0.55;
  const len = typeof v === 'string' ? v.trim().length : String(v).length;
  return conf * 100 + Math.min(len, 80);
}

function valuesConflict(a: unknown, b: unknown): boolean {
  if (a == null || b == null || a === '' || b === '') return false;
  return String(a).trim() !== String(b).trim();
}

function pickField<T extends AiLeaseExtractionFields[keyof AiLeaseExtractionFields]>(
  prior: T | undefined,
  fresh: T | undefined,
  tally: ScanMergeSummary,
): T | undefined {
  const ps = fieldStrength(prior);
  const fs = fieldStrength(fresh);
  const meaningful = (s: number) => s > 0;
  if (prior && fieldWasUserEdited(prior)) return prior;
  if (!meaningful(ps) && !meaningful(fs)) return meaningful(fs) ? fresh : prior;
  if (!prior && fresh) {
    if (meaningful(fs)) tally.freshNew += 1;
    return fresh;
  }
  if (prior && !fresh) {
    if (meaningful(ps)) tally.retainedFromPrior += 1;
    return prior;
  }
  if (!prior && !fresh) return undefined;
  if (!valuesConflict(prior!.value, fresh!.value)) {
    if (meaningful(ps) || meaningful(fs)) tally.unchanged += 1;
    return fs >= ps ? fresh : prior;
  }
  tally.conflicts += 1;
  if (fs > ps + 5) {
    tally.improved += 1;
    return fresh;
  }
  if (ps > fs + 5) {
    tally.retainedFromPrior += 1;
    return prior;
  }
  tally.retainedFromPrior += 1;
  return prior;
}

function mergeTenantHint(prior: AiLeaseTenantHint, fresh: AiLeaseTenantHint, tally: ScanMergeSummary): AiLeaseTenantHint {
  const keys = Object.keys({ ...prior, ...fresh }) as Array<keyof AiLeaseTenantHint>;
  const out: AiLeaseTenantHint = { ...fresh };
  for (const key of keys) {
    if (key === 'display_name') continue;
    const p = prior[key];
    const f = fresh[key];
    if (typeof p === 'string' && typeof f === 'string') {
      if (!f.trim() && p.trim()) {
        (out as Record<string, string>)[key] = p;
        tally.retainedFromPrior += 1;
      } else if (f.trim() && !p.trim()) {
        tally.freshNew += 1;
      } else if (p.trim() && f.trim() && p.trim() !== f.trim()) {
        tally.conflicts += 1;
        (out as Record<string, string>)[key] = p.length >= f.length ? p : f;
      }
    }
  }
  const pName = prior.display_name?.trim();
  const fName = fresh.display_name?.trim();
  const unknown = 'לא זוהה שם שוכר';
  if (pName && pName !== unknown && (!fName || fName === unknown)) {
    out.display_name = pName;
    tally.retainedFromPrior += 1;
  } else if (fName && fName !== unknown) {
    if (!pName || pName === unknown) tally.freshNew += 1;
    else if (pName === fName) tally.unchanged += 1;
    else {
      tally.conflicts += 1;
      out.display_name = (pName?.length ?? 0) >= (fName?.length ?? 0) ? pName! : fName!;
    }
  } else {
    out.display_name = unknown;
  }
  if (prior.company_name?.trim() && !fresh.company_name?.trim()) {
    out.company_name = prior.company_name;
    tally.retainedFromPrior += 1;
  }
  if (prior.company_number?.trim() && !fresh.company_number?.trim()) {
    out.company_number = prior.company_number;
    tally.retainedFromPrior += 1;
  }
  return out;
}

const PAGE_MARK = /^--- עמוד (\d+) ---/;

export function mergeDocumentTexts(prior: string, fresh: string): string {
  if (!prior.trim()) return fresh;
  if (!fresh.trim()) return prior;
  const byPage = new Map<number, string>();
  for (const block of prior.split(/(?=--- עמוד \d+ ---)/)) {
    const m = block.match(PAGE_MARK);
    if (m) byPage.set(Number(m[1]), block.trim());
  }
  for (const block of fresh.split(/(?=--- עמוד \d+ ---)/)) {
    const m = block.match(PAGE_MARK);
    if (!m) continue;
    const page = Number(m[1]);
    const existing = byPage.get(page);
    const compact = (s: string) => s.replace(/\s+/g, '').length;
    if (!existing || compact(block) > compact(existing)) byPage.set(page, block.trim());
  }
  const pages = [...byPage.keys()].sort((a, b) => a - b);
  return pages.map((p) => byPage.get(p)!).join('\n\n');
}

/**
 * Field-level merge after rescan — never drop a good prior field because OCR missed it once.
 */
export function mergeScanExtractions(
  prior: AiLeaseExtraction,
  fresh: AiLeaseExtraction,
): { extraction: AiLeaseExtraction; summary: ScanMergeSummary } {
  const tally: ScanMergeSummary = {
    freshNew: 0,
    improved: 0,
    unchanged: 0,
    retainedFromPrior: 0,
    conflicts: 0,
    priorRichness: extractionRichnessScore(prior),
    freshRichness: extractionRichnessScore(fresh),
    mergedRichness: 0,
  };

  const mergedFields: AiLeaseExtractionFields = {};
  const keys = [
    ...new Set([...Object.keys(prior.fields), ...Object.keys(fresh.fields)]),
  ] as Array<keyof AiLeaseExtractionFields>;

  for (const key of keys) {
    const picked = pickField(prior.fields[key], fresh.fields[key], tally);
    if (picked !== undefined) {
      (mergedFields as Record<string, unknown>)[key as string] = picked;
    }
  }

  const base = mergeExtractionAfterReparse(prior, { ...fresh, fields: mergedFields });
  const tenant_hint = mergeTenantHint(prior.tenant_hint, base.tenant_hint, tally);
  const extraction = { ...base, fields: mergedFields, tenant_hint };
  tally.mergedRichness = extractionRichnessScore(extraction);
  return { extraction, summary: tally };
}

export function scanMergeSummaryHe(summary: ScanMergeSummary): string {
  const meaningful =
    summary.freshNew + summary.improved + summary.retainedFromPrior + summary.conflicts;
  if (meaningful === 0) {
    return 'הסריקה הנוספת לא זיהתה פרטים חדשים. הנתונים הקודמים נשמרו.';
  }
  const parts: string[] = [];
  if (summary.freshNew) parts.push(`זוהו ${summary.freshNew} פרטים חדשים`);
  if (summary.improved) parts.push(`${summary.improved} פרטים השתפרו`);
  if (summary.retainedFromPrior) parts.push(`${summary.retainedFromPrior} נשמרו מהסריקה הקודמת`);
  if (summary.conflicts) parts.push(`${summary.conflicts} סתירות דורשות אימות`);
  if (summary.freshRichness < summary.priorRichness - 1) {
    parts.push('הסריקה החדשה חלשה יותר — לא הוחלפו שדות טובים');
  }
  return parts.join(' · ');
}