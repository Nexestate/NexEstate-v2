import { describe, expect, it } from 'vitest';
import { applyAtomicImportPlan, buildAtomicImportPlan } from './atomicImportPlan';
import { buildAtomicImportPreview } from './atomicImportPreview';
import { runLeaseDocumentIntelligence } from '../documentIntelligence';
import { SYNTHETIC_RESIDENTIAL_HEBREW } from '../fixtures/syntheticLeaseMatrix';

describe('atomic import preview', () => {
  it('does not write unapproved or missing fields and never infers payment', () => {
    const { extraction } = runLeaseDocumentIntelligence({
      fileName: 'residential.pdf',
      text: SYNTHETIC_RESIDENTIAL_HEBREW,
      pageCount: 1,
    });
    const preview = buildAtomicImportPreview({
      extraction,
      fieldReview: {
        monthly_rent: { status: 'confirmed', value: '4200', decidedAt: 1 },
      },
      existing: {
        tenant: { display_name: 'שוכר קיים', phone: '0500000000' },
        unit: { unit_number: '3' },
        lease: { monthly_rent: 4000, payment_received: false },
      },
    });
    expect(preview.writeKeys).toEqual(['lease.monthly_rent']);
    expect(preview.untouchedKeys).toContain('tenant.phone');
    expect(preview.untouchedKeys).toContain('lease.payment_received');
    expect(preview.inferredPayment).toBe(false);
    expect(preview.summaryHe).toContain('דמי שכירות');
    expect(preview.summaryHe).toContain('תשלום שהתקבל');
    expect(preview.summaryHe).toContain('סביבה המבודדת');
  });

  it('treats review-accepted document fields as writable after the review gate passed', () => {
    const { extraction } = runLeaseDocumentIntelligence({
      fileName: 'residential.pdf',
      text: SYNTHETIC_RESIDENTIAL_HEBREW,
      pageCount: 1,
    });
    const preview = buildAtomicImportPreview({
      extraction,
      acceptedKeys: ['monthly_rent', 'start_date'],
      existing: { tenant: null, unit: null, lease: null },
    });
    expect(preview.writeKeys).toContain('lease.monthly_rent');
    expect(preview.summaryHe).not.toContain('אין שדות מאושרים לכתיבה');
  });

  it('restores the previous snapshot when a write fails', () => {
    const snapshot = { monthly_rent: 4000 };
    const restored = applyAtomicImportPlan(snapshot, () => {
      throw new Error('simulated_partial_failure');
    });
    expect(restored).toEqual(snapshot);
    const plan = buildAtomicImportPlan(
      { tenant: null, unit: null, lease: snapshot },
      [{ key: 'lease.monthly_rent', approved: true, documentValue: 5100, foundInDocument: true }],
    );
    expect(plan.writes.lease?.monthly_rent).toBe(5100);
  });
});
