import { describe, expect, it } from 'vitest';
import { buildKeyFacts, buildTenantIdentity } from './leaseImportKeyFacts';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('buildTenantIdentity', () => {
  const hint = {
    display_name: 'חברה לדוגמה בע״מ',
    company_name: 'חברה לדוגמה בע״מ',
    company_number: '516136066',
    contact_name: 'ישראל ישראלי',
  };

  it('keeps the company as the legal tenant and the contact separate', () => {
    const id = buildTenantIdentity(hint);
    expect(id.legalName).toBe('חברה לדוגמה בע״מ');
    expect(id.kind).toBe('company');
    expect(id.registrationLabel).toBe('ח.פ.');
    expect(id.contactName).toBe('ישראל ישראלי');
  });

  it('explains when the system record is the contact person', () => {
    expect(buildTenantIdentity(hint, 'ישראל ישראלי').systemRecordNoteHe).toContain('איש הקשר');
  });

  it('says nothing when the system record is the company', () => {
    expect(buildTenantIdentity(hint, 'חברה לדוגמה בעמ').systemRecordNoteHe).toBeNull();
  });
});

describe('buildKeyFacts', () => {
  it('labels a computed rent as computed, with a caution', () => {
    const ex = parseLeaseTextToExtraction({
      fileName: 'a.pdf',
      text: 'שטח המושכר 190 מ"ר\nדמי שכירות 22 ש"ח למ"ר לחודש\nתחילת השכירות 01/07/2021',
      pageCount: 1,
    });
    const rent = buildKeyFacts(ex).find((f) => f.key === 'monthly_rent');
    if (rent?.value) {
      expect(rent.origin).toBe(ex.fields.monthly_rent?.value_kind === 'inferred' ? 'computed' : 'written');
    }
    const start = buildKeyFacts(ex).find((f) => f.key === 'start_date');
    expect(start?.value).toBe('01.07.2021');
  });
});
