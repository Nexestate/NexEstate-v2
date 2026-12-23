import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import {
  HELD_OUT_SEMANTIC_PERIOD_LEASE,
  HELD_OUT_VAT_INCLUDED_LEASE,
  SEMANTIC_COMMERCIAL_OVERRIDE_LEASE,
} from './fixtures/semanticCommercialLease';
import { looksLikeClauseAmount, roundMoney } from './moneyAmount';
import { buildReviewGate } from './leaseImportReviewGate';
import type { WorkbenchFieldRow } from './leaseImportWorkbenchModel';

describe('semantic commercial lease understanding', () => {
  it('does not treat a clause number as monthly rent and prefers the overriding period payment', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'semantic-commercial.pdf',
      text: SEMANTIC_COMMERCIAL_OVERRIDE_LEASE,
      pageCount: 6,
    });
    expect(extracted.fields.monthly_rent?.value).toBe(1800);
    expect(extracted.fields.monthly_rent?.value).not.toBe(7.1);
    expect(extracted.fields.rent_per_sqm?.value).toBe(30);
    expect(extracted.fields.annual_rent?.value).toBe(21600);
    expect(String(extracted.fields.annual_rent?.value)).not.toMatch(/99999/);
    expect(extracted.fields.shared_area_percent?.value).toBe(12);
    expect(extracted.fields.shared_area_sqm?.value).not.toBe(12);
    expect(extracted.fields.net_area_sqm?.value).toBe(80);
    expect(extracted.fields.gross_area_sqm?.value).toBe(92);
    expect(extracted.fields.include_vat?.value).toBe(false);
    expect(extracted.fields.vat_display?.value).toMatch(/מע/);
    expect(extracted.fields.cadastral_gush?.value).toBe('10001');
    expect(extracted.fields.cadastral_plots?.value).toContain('21');
    expect(extracted.fields.cadastral_plots?.value).toContain('22');
    expect(String(extracted.fields.addenda_notes?.value ?? '')).not.toMatch(/גוש|חלק/);
    expect(extracted.fields.guarantee_amount?.value).toBe(5400);
    expect(extracted.fields.payment_day?.value).toBe(10);
    expect(extracted.fields.floor?.value).toBe(1);
    expect(extracted.fields.monthly_rent?.source_clause).toBe('7.2');
    expect(extracted.fields.unit_number?.value ?? null).toBeNull();
    expect(extracted.fields.start_date?.value).toBe('2027-03-01');
    expect(extracted.fields.start_date?.source_page).toBe(2);
    expect(extracted.fields.end_date?.value).toBe('2028-02-28');
    expect(extracted.fields.end_date?.source_page).toBe(2);
    expect(extracted.fields.property_address?.source_page).toBeTruthy();
    expect(extracted.fields.rent_schedule?.value ?? '').not.toMatch(/12%\s*שטחים/);
    expect(extracted.fields.renewal_options?.value).toMatch(/12/);
    expect(extracted.fields.option_conditions?.value).toMatch(/חודשיים|2 חודשים/);
    expect(extracted.fields.option_conditions?.value).toMatch(/4%/);
    expect(extracted.fields.utilities_notes?.value).toMatch(/חשמל/);
    expect(extracted.fields.addenda_notes?.value).toMatch(/עמוד 6/);
    expect(extracted.fields.addenda_notes?.source_page).toBe(6);
  });

  it('scores a held-out numbered lease that was not used as the first fixture', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'heldout-semantic.pdf',
      text: HELD_OUT_SEMANTIC_PERIOD_LEASE,
      pageCount: 3,
    });
    expect(extracted.fields.monthly_rent?.value).toBe(2400);
    expect(extracted.fields.rent_per_sqm?.value).toBe(40);
    expect(extracted.fields.shared_area_percent?.value).toBe(10);
    expect(extracted.fields.gross_area_sqm?.value).toBe(70);
    expect(extracted.fields.cadastral_plots?.value).toContain('8');
    expect(extracted.fields.cadastral_plots?.value).toContain('9');
    expect(extracted.fields.include_vat?.value).toBe(false);
    expect(extracted.fields.payment_day?.value).toBe(5);
    expect(extracted.fields.guarantee_amount?.value).toBe(7200);
    expect(extracted.fields.renewal_options?.value).toMatch(/12/);
    expect(extracted.fields.option_conditions?.value).toMatch(/חודשיים|2 חודשים/);
  });

  it('reads a held-out VAT-included lease without treating management fee as rent', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'heldout-vat-included.pdf',
      text: HELD_OUT_VAT_INCLUDED_LEASE,
      pageCount: 3,
    });
    expect(extracted.fields.monthly_rent?.value).toBe(6200);
    expect(extracted.fields.include_vat?.value).toBe(true);
    expect(extracted.fields.management_fee?.value).toBe(450);
    expect(extracted.fields.start_date?.source_page).toBe(1);
    expect(extracted.tenant_hint.company_number).toBe('522222222');
    expect(extracted.fields.monthly_rent?.value).not.toBe(450);
  });

  it('rounds money to two decimals and rejects clause-like amounts', () => {
    expect(roundMoney(7.1 * 12)).toBe(85.2);
    expect(looksLikeClauseAmount('7.1', '7.1 ( דמי השכירות')).toBe(true);
    expect(looksLikeClauseAmount('1800', '1,800 ש"ח לחודש')).toBe(false);
  });

  it('does not block review solely because the lease has no internal unit number', () => {
    const row = {
      key: 'start_date',
      labelHe: 'תחילת שכירות',
      documentValue: '01.03.2027',
      systemValue: null,
      proposedValue: '01.03.2027',
      source: 'document',
      conflict: false,
      needsReview: false,
      critical: true,
      tier: 'A',
      displayValue: '01.03.2027',
      catalogSystemValue: null,
      hasDocumentValue: true,
      empty: false,
    } as WorkbenchFieldRow;
    const blocked = buildReviewGate({
      rows: [row],
      review: {},
      unitSelection: { required: true, selectedUnitId: null, selectedUnitLabel: null },
    });
    expect(blocked.canContinue).toBe(false);
    expect(blocked.blockers[0]?.key).toBe('match.unit_id');
    const cleared = buildReviewGate({
      rows: [row],
      review: {},
      unitSelection: { required: true, selectedUnitId: 'unit-1', selectedUnitLabel: 'יחידה 1' },
    });
    expect(cleared.canContinue).toBe(true);
  });
});
