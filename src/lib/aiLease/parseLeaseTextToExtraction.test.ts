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

  it('extracts VAT, indexation, renewal, fees, guarantee and notice', () => {
    const text = `
--- עמוד 1 ---
השוכר: נועה לוי
תחילת השכירות: 01/01/2026
סיום השכירות: 31/12/2026
דמי שכירות: 9000
לא כולל מע״מ
מע״מ: 18%
הצמדה למדד המחירים כל 12 חודשים
אופציית הארכה: 12 חודשים נוספים
הודעה מוקדמת: 60 ימים
דמי ניהול: 450
ערבות בנקאית: 18000
פיקדון: 18000
תשלומים נוספים: 300
--- עמוד 2 ---
נספח: עדכון חניה
שכ״ד לתקופה 2027: 9500
שכ״ד לתקופה 2028: 10000
`;
    const extracted = parseLeaseTextToExtraction({
      fileName: 'lease-full.pdf',
      text,
      pageCount: 2,
    });
    expect(extracted.fields.include_vat?.value).toBe(false);
    expect(extracted.fields.vat_rate?.value).toBe(0.18);
    expect(extracted.fields.indexation?.value?.type).toBe('cpi');
    expect(extracted.fields.renewal_options?.value).toContain('12');
    expect(extracted.fields.notice_period_days?.value).toBe(60);
    expect(extracted.fields.management_fee?.value).toBe(450);
    expect(extracted.fields.guarantee_amount?.value).toBe(18000);
    expect(extracted.fields.extra_payments?.value).toBe(300);
    expect(extracted.fields.addenda_notes?.value).toContain('חניה');
    expect(extracted.fields.addenda_notes?.source_page).toBe(2);
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts Hebrew date range phrasing', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'range.pdf',
      text: 'השוכר: יוסי לוי\nתקופת השכירות מיום 01/04/2026 ועד 31/03/2027\nדמי שכירות: 7000',
      pageCount: 1,
    });
    expect(extracted.fields.start_date?.value).toBe('2026-04-01');
    expect(extracted.fields.end_date?.value).toBe('2027-03-31');
  });
});
