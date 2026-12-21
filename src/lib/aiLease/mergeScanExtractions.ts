import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';
import { extractionRichnessScore } from './extractionRichness';
import { mergeExtractionsFieldLevel, type FieldMergeConflict } from './fieldLevelMerge';
import { LEASE_IMPORT_CRITICAL_KEYS, LEASE_IMPORT_FIELD_GROUPS } from './leaseImportFieldGroups';
import { pageTextQualityScore } from './pdfTextQuality';

export type ScanMergeSummary = {
  freshNew: number;
  improved: number;
  unchanged: number;
  retainedFromPrior: number;
  conflicts: number;
  priorRichness: number;
  freshRichness: number;
  mergedRichness: number;
  conflictDetails?: FieldMergeConflict[];
  missingCriticalKeys?: string[];
  /** Pages whose text was replaced because the new read scored higher. */
  pagesImproved?: number[];
};

const FIELD_LABELS: Record<string, string> = Object.fromEntries(
  LEASE_IMPORT_FIELD_GROUPS.flatMap((g) => g.keys.map((k) => [k.key as string, k.labelHe])),
);

const TENANT_LABELS: Record<string, string> = {
  display_name: 'שם השוכר',
  company_name: 'שם החברה',
  company_number: 'ח.פ.',
  id_number: 'ת.ז.',
  contact_name: 'איש קשר',
  signatory_name: 'מורשה חתימה',
  phone: 'טלפון',
  email: 'דוא״ל',
};

export function mergeFieldLabelHe(key: string): string {
  if (key.startsWith('tenant.')) return TENANT_LABELS[key.slice(7)] ?? key.slice(7);
  return FIELD_LABELS[key] ?? key;
}

const PAGE_MARK = /^--- עמוד (\d+) ---/;

function splitPages(text: string): Map<number, string> {
  const byPage = new Map<number, string>();
  for (const block of text.split(/(?=--- עמוד \d+ ---)/)) {
    const m = block.match(PAGE_MARK);
    if (m) byPage.set(Number(m[1]), block.trim());
  }
  return byPage;
}

/** Per page, keep whichever read scores higher on readable lease content (not the longer one). */
export function mergeDocumentTextsScored(prior: string, fresh: string): { text: string; pagesImproved: number[] } {
  if (!prior.trim()) return { text: fresh, pagesImproved: [] };
  if (!fresh.trim()) return { text: prior, pagesImproved: [] };
  const a = splitPages(prior);
  const b = splitPages(fresh);
  const pages = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
  const improved: number[] = [];
  const out = pages.map((p) => {
    const pa = a.get(p);
    const pb = b.get(p);
    if (!pa) return pb!;
    if (!pb) return pa;
    if (pageTextQualityScore(pb) > pageTextQualityScore(pa)) {
      improved.push(p);
      return pb;
    }
    return pa;
  });
  return { text: out.join('\n\n'), pagesImproved: improved };
}

export function mergeDocumentTexts(prior: string, fresh: string): string {
  return mergeDocumentTextsScored(prior, fresh).text;
}

function missingCritical(extraction: AiLeaseExtraction): string[] {
  return LEASE_IMPORT_CRITICAL_KEYS.filter((key) => {
    const node = extraction.fields[key as keyof AiLeaseExtractionFields];
    return !node || node.value == null || node.value === '';
  }) as string[];
}

/** Field-level merge after rescan — never drop a good prior field because OCR missed it once. */
export function mergeScanExtractions(
  prior: AiLeaseExtraction,
  fresh: AiLeaseExtraction,
): { extraction: AiLeaseExtraction; summary: ScanMergeSummary } {
  const { extraction, tally, conflicts } = mergeExtractionsFieldLevel(prior, fresh, 'rescan');
  return {
    extraction,
    summary: {
      ...tally,
      priorRichness: extractionRichnessScore(prior),
      freshRichness: extractionRichnessScore(fresh),
      mergedRichness: extractionRichnessScore(extraction),
      conflictDetails: conflicts,
      missingCriticalKeys: missingCritical(extraction),
    },
  };
}

/** One business sentence; counts of unchanged fields are deliberately not shown. */
export function scanMergeSummaryHe(summary: ScanMergeSummary): string {
  const meaningful = summary.freshNew + summary.improved + summary.retainedFromPrior + summary.conflicts;
  if (meaningful === 0) return 'הסריקה הנוספת לא זיהתה פרטים חדשים. הנתונים הקודמים נשמרו.';
  const parts: string[] = [];
  if (summary.freshNew) parts.push(`זוהו ${summary.freshNew} פרטים חדשים`);
  if (summary.improved) parts.push(`${summary.improved} פרטים עודכנו לערך ודאי יותר`);
  if (summary.retainedFromPrior) parts.push(`${summary.retainedFromPrior} פרטים לא נמצאו שוב ונשמרו מהסריקה הקודמת`);
  if (summary.conflicts) parts.push(`${summary.conflicts} סתירות דורשות בחירה`);
  if (summary.pagesImproved?.length) {
    parts.push(`קריאה טובה יותר בעמודים ${summary.pagesImproved.join(', ')}`);
  }
  return `${parts.join(' · ')}.`;
}
