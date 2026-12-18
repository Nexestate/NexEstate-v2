import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { validateAiLeaseExtraction } from './validateExtraction';

describe('parseLeaseTextToExtraction', () => {
  it('extracts Hebrew rent, dates, and tenant from plain text', () => {
    const text = `
חוזה שכירות
השוכר: דני כהן
תחילת השכירות: 01/03/2026
סיום השכירות: 28/02/2027
דמי שכירות: 8,500
פיקדון: 17,000
`;
    const extracted = parseLeaseTextToExtraction({
      fileName: 'lease-cohen.pdf',
      text,
      pageCount: 2,
    });
    expect(extracted.synthetic).toBe(false);
    expect(extracted.tenant_hint.display_name).toContain('דני כהן');
    expect(extracted.fields.start_date?.value).toBe('2026-03-01');
    expect(extracted.fields.end_date?.value).toBe('2027-02-28');
    expect(extracted.fields.monthly_rent?.value).toBe(8500);
    expect(extracted.fields.deposit?.value).toBe(17000);
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts English labeled fields', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'office-lease.pdf',
      text: 'Tenant: Acme Ltd\nStart date: 2026-01-15\nEnd date: 2028-01-14\nMonthly rent: 12000\nDeposit: 24000',
      pageCount: 1,
    });
    expect(extracted.document_meta.language).toBe('en');
    expect(extracted.fields.monthly_rent?.value).toBe(12000);
    expect(extracted.fields.start_date?.value).toBe('2026-01-15');
  });
});
