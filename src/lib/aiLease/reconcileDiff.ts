import type {
  AiLeaseExistingLeaseSnapshot,
  AiLeaseExtraction,
  AiLeaseFieldDiff,
  AiLeaseReconcileFieldKey,
  AiLeaseReconcileResult,
} from './types';

const RECONCILE_KEYS: AiLeaseReconcileFieldKey[] = [
  'start_date',
  'end_date',
  'monthly_rent',
  'deposit',
  'include_vat',
  'vat_rate',
  'monthly_rent_includes_vat',
];

/** Fields tied to historical VAT / rent ledger — never auto-applied from extraction. */
const HISTORICAL_VAT_FIELDS = new Set<AiLeaseReconcileFieldKey>([
  'vat_rate',
  'include_vat',
  'monthly_rent_includes_vat',
  'monthly_rent',
]);

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  return false;
}

function readExtractedScalar(
  extracted: AiLeaseExtraction,
  key: AiLeaseReconcileFieldKey,
): { value: unknown; source_page?: number; confidence?: number } | null {
  const field = extracted.fields[key];
  if (!field) return null;
  return {
    value: field.value,
    source_page: field.source_page,
    confidence: field.confidence,
  };
}

function readExisting(existing: AiLeaseExistingLeaseSnapshot, key: AiLeaseReconcileFieldKey): unknown {
  return existing[key];
}

/**
 * Builds a human-review diff only. Never sets humanApprove to true and never mutates the lease.
 * Does not propose values for fields absent from the extraction payload.
 */
export function reconcileDiff(
  existingLease: AiLeaseExistingLeaseSnapshot,
  extracted: AiLeaseExtraction,
): AiLeaseReconcileResult {
  const items: AiLeaseFieldDiff[] = [];

  for (const field of RECONCILE_KEYS) {
    const existingValue = readExisting(existingLease, field);
    const fromDoc = readExtractedScalar(extracted, field);

    if (!fromDoc) {
      items.push({
        field,
        status: 'missing_in_extraction',
        existingValue,
        extractedValue: undefined,
        humanApprove: false,
        applyBlocked: false,
      });
      continue;
    }

    if (fromDoc.value === null || fromDoc.value === undefined) {
      items.push({
        field,
        status: 'missing_in_extraction',
        existingValue,
        extractedValue: fromDoc.value,
        source_page: fromDoc.source_page,
        confidence: fromDoc.confidence,
        humanApprove: false,
        applyBlocked: true,
        applyBlockedReason: 'missing_extracted_value',
      });
      continue;
    }

    const hasExisting = existingValue !== undefined && existingValue !== null;

    if (!hasExisting) {
      items.push({
        field,
        status: 'extracted_only',
        existingValue,
        extractedValue: fromDoc.value,
        source_page: fromDoc.source_page,
        confidence: fromDoc.confidence,
        humanApprove: false,
        applyBlocked: HISTORICAL_VAT_FIELDS.has(field),
        applyBlockedReason: HISTORICAL_VAT_FIELDS.has(field) ? 'historical_vat' : undefined,
      });
      continue;
    }

    if (valuesEqual(existingValue, fromDoc.value)) {
      items.push({
        field,
        status: 'unchanged',
        existingValue,
        extractedValue: fromDoc.value,
        source_page: fromDoc.source_page,
        confidence: fromDoc.confidence,
        humanApprove: false,
        applyBlocked: false,
      });
      continue;
    }

    items.push({
      field,
      status: 'proposed_change',
      existingValue,
      extractedValue: fromDoc.value,
      source_page: fromDoc.source_page,
      confidence: fromDoc.confidence,
      humanApprove: false,
      applyBlocked: HISTORICAL_VAT_FIELDS.has(field),
      applyBlockedReason: HISTORICAL_VAT_FIELDS.has(field) ? 'historical_vat' : undefined,
    });
  }

  const hasProposedChanges = items.some(
    (i) => i.status === 'proposed_change' || i.status === 'extracted_only',
  );

  return {
    fixture_id: extracted.fixture_id,
    lease_id: existingLease.id,
    items,
    hasProposedChanges,
  };
}

/**
 * Applies only explicitly human-approved items. Never overwrites when humanApprove is not true.
 */
export function applyApprovedDiffs(
  existingLease: AiLeaseExistingLeaseSnapshot,
  items: AiLeaseFieldDiff[],
): AiLeaseExistingLeaseSnapshot {
  const next: AiLeaseExistingLeaseSnapshot = { ...existingLease };

  for (const item of items) {
    if (item.humanApprove !== true) continue;
    if (item.applyBlocked) continue;
    if (item.extractedValue === undefined || item.extractedValue === null) continue;
    if (item.status !== 'proposed_change' && item.status !== 'extracted_only') continue;

    switch (item.field) {
      case 'start_date':
        next.start_date = String(item.extractedValue);
        break;
      case 'end_date':
        next.end_date = String(item.extractedValue);
        break;
      case 'monthly_rent':
        next.monthly_rent = Number(item.extractedValue);
        break;
      case 'deposit':
        next.deposit = Number(item.extractedValue);
        break;
      case 'include_vat':
        next.include_vat = Boolean(item.extractedValue);
        break;
      case 'vat_rate':
        next.vat_rate = Number(item.extractedValue);
        break;
      case 'monthly_rent_includes_vat':
        next.monthly_rent_includes_vat = Boolean(item.extractedValue);
        break;
      default:
        break;
    }
  }

  return next;
}