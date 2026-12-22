import { describe, expect, it } from 'vitest';
import { COMMERCIAL_HEBREW_LEASE_SNIPPET } from '../fixtures/commercialHebrewLeaseSnippet';
import { SYNTHETIC_MISSING_RENT, SYNTHETIC_RESIDENTIAL_HEBREW } from '../fixtures/syntheticLeaseMatrix';
import { runLeaseDocumentIntelligence } from '../documentIntelligence';
import { criticalValueMayAutoApprove, evaluateExtraction } from './evaluateExtraction';
import { buildAtomicImportPlan } from './atomicImportPlan';
import {
  getDocumentUnderstandingProvider,
  setActiveDocumentUnderstandingProvider,
  understandLeaseDocument,
} from './registry';
import { DocumentProviderNotConfiguredError } from './types';

describe('document understanding providers', () => {
  it('keeps the local provider as the default and extracts commercial fields', () => {
    setActiveDocumentUnderstandingProvider('local-heuristic');
    const result = understandLeaseDocument({
      fileName: 'commercial-sample.pdf',
      text: COMMERCIAL_HEBREW_LEASE_SNIPPET,
      pageCount: 3,
    });
    expect(result.providerId).toBe('local-heuristic');
    expect(result.extraction.tenant_hint.company_number).toBe('516136066');
    expect(getDocumentUnderstandingProvider('gemini').requiresNetwork).toBe(true);
  });

  it('blocks external providers without a network call', () => {
    expect(() =>
      understandLeaseDocument(
        { fileName: 'x.pdf', text: SYNTHETIC_RESIDENTIAL_HEBREW, pageCount: 1 },
        'openai',
      ),
    ).toThrow(DocumentProviderNotConfiguredError);
    expect(() => setActiveDocumentUnderstandingProvider('claude')).toThrow(/אישור בעלים/);
  });

  it('does not invent rent when the synthetic document omits it', () => {
    const { extraction } = runLeaseDocumentIntelligence({
      fileName: 'missing-rent.pdf',
      text: SYNTHETIC_MISSING_RENT,
      pageCount: 1,
    });
    const evaluation = evaluateExtraction(
      [
        { key: 'tenant_hint.company_number', value: '516136066', presentInDocument: true, critical: true },
        { key: 'fields.monthly_rent', value: null, presentInDocument: false, critical: true },
      ],
      [
        { key: 'tenant_hint.company_number', value: extraction.tenant_hint.company_number ?? null },
        { key: 'fields.monthly_rent', value: extraction.fields.monthly_rent?.value ?? null },
      ],
    );
    expect(evaluation.invented).not.toContain('fields.monthly_rent');
  });

  it('never auto-approves a wrong critical value even if overall accuracy is high', () => {
    const evaluation = evaluateExtraction(
      [
        { key: 'fields.start_date', value: '2021-07-01', presentInDocument: true, critical: true },
        { key: 'fields.unit_number', value: '12', presentInDocument: true },
      ],
      [
        { key: 'fields.start_date', value: '2021-07-02' },
        { key: 'fields.unit_number', value: '12' },
      ],
    );
    expect(evaluation.accuracy).toBe(0.5);
    expect(criticalValueMayAutoApprove(evaluation)).toBe(false);
  });
});

describe('atomic import plan', () => {
  it('does not overwrite existing values when a document field is missing or unapproved', () => {
    const plan = buildAtomicImportPlan(
      {
        tenant: { display_name: 'שוכר קיים', phone: '0500000000' },
        unit: { unit_number: '3' },
        lease: { monthly_rent: 4000, payment_received: false },
      },
      [
        { key: 'tenant.phone', approved: true, documentValue: null, foundInDocument: false },
        { key: 'lease.monthly_rent', approved: false, documentValue: 5100, foundInDocument: true },
        { key: 'lease.payment_received', approved: true, documentValue: true, foundInDocument: true },
      ],
    );
    expect(plan.writes.tenant?.phone).toBe('0500000000');
    expect(plan.writes.lease?.monthly_rent).toBe(4000);
    expect(plan.writes.lease?.payment_received).toBe(false);
    expect(plan.inferredPayment).toBe(false);
  });
});
