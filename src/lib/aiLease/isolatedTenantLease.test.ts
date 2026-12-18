import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { buildIsolatedLeasePayload, buildIsolatedTenantCard, compareTenantContacts } from './isolatedTenantLease';
import { rankTenantMatches } from './matchLeaseRecords';

describe('isolatedTenantLease', () => {
  it('builds a full isolated tenant card without inventing missing contacts', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: ד.ט. אמרטק אלקטרוניקה בע״מ\nח.פ.: 514987654\nדמי שכירות: 12000',
      pageCount: 1,
    });
    const card = buildIsolatedTenantCard(extraction);
    expect(card.display_name).toContain('אמרטק');
    expect(card.company_number).toBe('514987654');
    expect(card.email).toBeNull();
    const lease = buildIsolatedLeasePayload(extraction);
    expect(lease.monthly_rent).toBe(12000);
  });

  it('does not auto-overwrite an existing phone', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: אמרטק\nטלפון: 050-1112233',
      pageCount: 1,
    });
    const diffs = compareTenantContacts(
      { id: 't1', property_id: 'p1', full_name: 'אמרטק', phone: '03-0000000' },
      extraction,
    );
    expect(diffs.find((row) => row.field === 'phone')?.status).toBe('proposed');
    expect(diffs.find((row) => row.field === 'phone')?.existing).toBe('03-0000000');
  });
});

describe('partial tenant matching', () => {
  it('proposes אמרטק for a longer legal name without requiring an exact full match', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: ד.ט. אמרטק אלקטרוניקה בע״מ\nדמי שכירות: 12000',
      pageCount: 1,
    });
    const ranked = rankTenantMatches(extraction, [
      { id: 't-amartek', property_id: 'p1', full_name: 'אמרטק', company_name: 'אמרטק' },
      { id: 't-other', property_id: 'p1', full_name: 'נועה לוי' },
    ]);
    expect(ranked[0]?.row.id).toBe('t-amartek');
    expect(ranked[0]?.reasons.some((r) => r.reasonHe.includes('חלקי') || r.reasonHe.includes('חברה'))).toBe(true);
  });
});
