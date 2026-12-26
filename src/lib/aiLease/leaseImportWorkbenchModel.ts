import { buildCommercialRentBreakdown } from './commercialRentBreakdown';
import { catalogSystemValueForField, type CatalogPrefillSlice } from './leaseImportCatalogPrefill';
import { LEASE_IMPORT_FIELD_GROUPS } from './leaseImportFieldGroups';
import {
  buildLeaseImportReviewRows,
  sourceLabelHe,
  type FieldValueSource,
  type LeaseImportReviewRow,
} from './leaseImportReviewModel';
import type { AiLeaseExtraction, AiLeaseExistingLeaseSnapshot } from './types';
import type { LeaseImportOperationKind } from './leaseImportOperationKind';

export type FieldTier = 'A' | 'B' | 'C' | 'D';

export type WorkbenchFieldRow = LeaseImportReviewRow & {
  tier: FieldTier;
  displayValue: string;
  catalogSystemValue: string | null;
  hasDocumentValue: boolean;
  empty: boolean;
};

export type WorkbenchViewMode = 'focus' | 'all' | 'advanced';

export type WorkbenchStats = {
  identifiedFromDocument: number;
  filledFromSystem: number;
  conflicts: number;
  needsReview: number;
  missingCritical: number;
  optionalEmptyHidden: number;
};

function hasRealValue(v: string | null | undefined): boolean {
  return Boolean(v && v !== '—' && v.trim() !== '');
}

export function classifyFieldTier(row: LeaseImportReviewRow, catalogSystem: string | null): FieldTier {
  const doc = hasRealValue(row.documentValue) && row.documentValue !== '—';
  const sys = hasRealValue(row.systemValue) || hasRealValue(catalogSystem);
  if (row.conflict || (row.needsReview && row.critical && !doc)) return 'C';
  if (row.needsReview || row.conflict) return 'C';
  if (row.source === 'inferred') return 'C';
  if (doc && !row.conflict) return 'A';
  if (!doc && sys) return 'B';
  if (!row.critical && !doc && !sys) return 'D';
  if (row.critical && !doc) return 'C';
  return 'D';
}

export function buildWorkbenchRows(input: {
  extraction: AiLeaseExtraction;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  catalogSlice?: CatalogPrefillSlice;
  operationKind?: LeaseImportOperationKind;
  documentText?: string | null;
}): WorkbenchFieldRow[] {
  const base = buildLeaseImportReviewRows({
    extraction: input.extraction,
    existingLease: input.existingLease,
    documentText: input.documentText,
  });
  const slice = input.catalogSlice ?? {};

  return base.map((row) => {
    const catalogSystemValue = catalogSystemValueForField(row.key, slice, input.operationKind);
    const tier = classifyFieldTier(row, catalogSystemValue);
    const hasDocumentValue = hasRealValue(row.documentValue) && row.documentValue !== '—';
    const displayValue = hasDocumentValue
      ? row.documentValue
      : catalogSystemValue || row.systemValue || (tier === 'C' && row.critical ? 'חסר — נדרש אימות' : '—');
    const empty = !hasDocumentValue && !hasRealValue(catalogSystemValue) && !hasRealValue(row.systemValue);
    return {
      ...row,
      tier,
      catalogSystemValue,
      hasDocumentValue,
      displayValue,
      empty,
      systemValue: row.systemValue ?? catalogSystemValue,
    };
  });
}

export function computeWorkbenchStats(rows: WorkbenchFieldRow[], mode: WorkbenchViewMode): WorkbenchStats {
  const optionalEmpty = rows.filter((r) => r.tier === 'D' && r.empty);
  return {
    identifiedFromDocument: rows.filter((r) => r.tier === 'A').length,
    filledFromSystem: rows.filter((r) => r.tier === 'B').length,
    conflicts: rows.filter((r) => r.conflict).length,
    needsReview: rows.filter((r) => r.tier === 'C').length,
    missingCritical: rows.filter((r) => r.critical && r.empty).length,
    optionalEmptyHidden: mode === 'focus' ? optionalEmpty.length : 0,
  };
}

export function rowVisibleInMode(row: WorkbenchFieldRow, mode: WorkbenchViewMode): boolean {
  if (mode === 'advanced') return true;
  if (mode === 'all') return !row.empty || row.tier !== 'D';
  // focus
  if (row.tier === 'D' && row.empty) return false;
  if (row.tier === 'A') return true;
  if (row.tier === 'B') return true;
  if (row.tier === 'C') return true;
  return !row.empty;
}

export function groupSummaryHe(
  groupId: string,
  rows: WorkbenchFieldRow[],
  mode: WorkbenchViewMode,
): {
  visible: WorkbenchFieldRow[];
  reviewCount: number;
  conflictCount: number;
  missingCritical: number;
  hidden: boolean;
  summaryLine: string;
} {
  const visible = rows.filter((r) => rowVisibleInMode(r, mode));
  const reviewCount = visible.filter((r) => r.needsReview && !r.conflict).length;
  const conflictCount = visible.filter((r) => r.conflict).length;
  const missingCritical = visible.filter((r) => r.critical && r.empty).length;
  if (visible.length === 0) {
    return { visible: [], reviewCount: 0, conflictCount: 0, missingCritical: 0, hidden: true, summaryLine: '' };
  }
  const parts: string[] = [];
  if (missingCritical > 0) parts.push(`${missingCritical} חסרים`);
  if (conflictCount > 0) parts.push(`${conflictCount} סתירות`);
  if (reviewCount > 0) parts.push(`${reviewCount} לאישור`);
  const summaryLine =
    parts.length > 0 ? parts.join(' · ') : 'אין פעולות נדרשות';
  void groupId;
  return { visible, reviewCount, conflictCount, missingCritical, hidden: false, summaryLine };
}

export function shouldGroupOpenDefault(
  _groupId: string,
  _visible: WorkbenchFieldRow[],
  _reviewCount: number,
  _mode: WorkbenchViewMode,
): boolean {
  return false;
}

export function buildFinancialSummaryLines(extraction: AiLeaseExtraction): Array<{
  label: string;
  value: string;
  source: FieldValueSource;
  note?: string;
}> {
  return buildCommercialRentBreakdown(extraction)
    .filter((r) => r.source !== 'missing' || /שטח|מחיר|מע״מ|גוש/.test(r.label))
    .map((r) => ({
      label: r.label,
      value: r.value,
      source: r.source === 'inferred' ? 'inferred' : r.source === 'missing' ? 'missing' : 'document',
      note: r.note,
    }));
}

export { sourceLabelHe };

export function groupRowsBySection(rows: WorkbenchFieldRow[]): Map<string, WorkbenchFieldRow[]> {
  const map = new Map<string, WorkbenchFieldRow[]>();
  for (const group of LEASE_IMPORT_FIELD_GROUPS) {
    if (group.id === 'tenant') continue;
    const list: WorkbenchFieldRow[] = [];
    for (const { key } of group.keys) {
      const hit = rows.find((r) => r.key === key);
      if (hit) list.push(hit);
    }
    map.set(group.id, list);
  }
  return map;
}