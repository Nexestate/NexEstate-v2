import { describe, expect, it } from 'vitest';
import { formatIsoDateHe, parseDisplayDateToIso } from './leaseImportDisplayFormat';
import { correctExtractedField } from './correctExtractedField';
import { bulkApprovableRows } from './leaseImportReviewGate';
import { vatChargeModeFromDisplay } from '../vatPresentation';
import type { AiLeaseExtraction } from './types';
import type { WorkbenchFieldRow } from './leaseImportWorkbenchModel';

const extraction = { fields: {}, tenant_hint: {}, document_meta: {} } as unknown as AiLeaseExtraction;

describe('lease import display format', () => {
  it('shows ISO dates as DD.MM.YYYY and parses edits back', () => {
    expect(formatIsoDateHe('2021-07-01')).toBe('01.07.2021');
    expect(parseDisplayDateToIso('1.7.2021')).toBe('2021-07-01');
    expect(parseDisplayDateToIso('01/07/2021')).toBe('2021-07-01');
    expect(parseDisplayDateToIso('31.02.2021')).toBeNull();
  });

  it('stores an edited date as ISO', () => {
    const next = correctExtractedField(extraction, 'start_date', '01.07.2021');
    expect(next.fields.start_date?.value).toBe('2021-07-01');
  });
});

describe('VAT charge mode', () => {
  it('keeps "not stated" separate from "not charged"', () => {
    expect(vatChargeModeFromDisplay('לא צוין בחוזה')).toBe('not_stated');
    expect(vatChargeModeFromDisplay('לא חל מע״מ')).toBe('not_charged');
    expect(vatChargeModeFromDisplay('מע"מ בתוספת')).toBe('added_on_top');
    expect(vatChargeModeFromDisplay('כולל מע״מ')).toBe('included_in_rent');
  });

  it('syncs include_vat only for a known inclusion', () => {
    const added = correctExtractedField(extraction, 'vat_display', 'מע״מ בתוספת לדמי השכירות');
    expect(added.fields.include_vat?.value).toBe(false);
    const notStated = correctExtractedField(added, 'vat_display', 'לא צוין בחוזה');
    expect(notStated.fields.vat_display?.value).toBe('לא צוין בחוזה');
    expect(notStated.fields.include_vat?.value).toBeNull();
  });
});

describe('bulk approve eligibility', () => {
  const base = {
    labelHe: 'x',
    documentValue: 'v',
    systemValue: null,
    proposedValue: 'v',
    source: 'document',
    conflict: false,
    needsReview: true,
    critical: false,
    tier: 'C',
    displayValue: 'v',
    catalogSystemValue: null,
    hasDocumentValue: true,
    empty: false,
    sourcePage: 2,
    sourceSnippet: 'ctx',
  } as const;
  it('keeps only located, non-conflicting, non-sensitive document values', () => {
    const rows = [
      { ...base, key: 'parking_notes' },
      { ...base, key: 'deposit' },
      { ...base, key: 'signature_date' },
      { ...base, key: 'lease_purpose', source: 'inferred' },
      { ...base, key: 'storage_notes', alternateValues: ['w'] },
      { ...base, key: 'floor', sourcePage: undefined },
    ] as unknown as WorkbenchFieldRow[];
    expect(bulkApprovableRows(rows).map((r) => r.key)).toEqual(['parking_notes']);
  });
});
