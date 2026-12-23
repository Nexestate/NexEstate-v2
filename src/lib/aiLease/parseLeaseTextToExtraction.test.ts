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

  it('extracts parties, identifiers, property and commercial fields', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'commercial.pdf',
      text: `
המשכיר: חברת הנכסים בע״מ
השוכר: נועה לוי
ת.ז.: 123456789
ח.פ.: 515151515
טלפון: 050-1112233
דוא״ל: noa@example.com
כתובת הנכס: רוטשילד 12 תל אביב
מספר יחידה: 4
קומה: 2
שטח נטו: 80
שטח ברוטו: 92
מטרת השכירות: משרד
תאריך חתימה: 15/02/2026
תחילת השכירות: 01/03/2026
סיום השכירות: 28/02/2027
דמי שכירות: 8500
מחיר למ״ר: 106
ארנונה: 400
מועדי תשלום: ב-1 לכל חודש
הערב: יוסי לוי
`,
      pageCount: 3,
    });
    expect(extracted.tenant_hint.display_name).toContain('נועה לוי');
    expect(extracted.tenant_hint.id_number).toBe('123456789');
    expect(extracted.tenant_hint.company_number).toBe('515151515');
    expect(extracted.tenant_hint.email).toBe('noa@example.com');
    expect(extracted.fields.property_address?.value).toContain('רוטשילד');
    expect(extracted.fields.unit_number?.value).toBe('4');
    expect(extracted.fields.floor?.value).toBe(2);
    expect(extracted.fields.net_area_sqm?.value).toBe(80);
    expect(extracted.fields.signature_date?.value).toBe('2026-02-15');
    expect(extracted.fields.landlord_name?.value).toContain('הנכסים');
    expect(extracted.fields.guarantor_name?.value).toContain('יוסי');
    expect(extracted.fields.arnona?.value).toBe(400);
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('does not invent an impossible calendar date', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'bad-date.pdf',
      text: 'השוכר: דני כהן\nתחילת השכירות: 31/02/2026\nדמי שכירות: 1000',
      pageCount: 1,
    });
    expect(extracted.fields.start_date?.value).toBeNull();
    expect(extracted.fields.monthly_rent?.value).toBe(1000);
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

  it('extracts unlabeled commercial Hebrew lease phrasing without inventing missing values', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'commercial-prose.pdf',
      text: `
המשכיר הינו חברת הנכסים בע״מ
השוכר הינו נועה לוי
ח.פ.: 515151515
הנכס ברחוב רוטשילד 12, תל אביב
משרד 4 בקומה 2
שטח ברוטו 92 מ״ר
מטרת השכירות: משרד
תקופת השכירות החל מיום 01/03/2026 ועד יום 28/02/2027
דמי השכירות החודשיים הינם 8,500 ₪
פיקדון: שלושה חודשי שכירות (25,500 ₪)
המושכר ישמש למשרד
`,
      pageCount: 4,
    });
    expect(extracted.tenant_hint.display_name).toContain('נועה לוי');
    expect(extracted.tenant_hint.company_number).toBe('515151515');
    expect(extracted.fields.landlord_name?.value).toContain('הנכסים');
    expect(extracted.fields.property_address?.value).toContain('רוטשילד');
    expect(extracted.fields.unit_number?.value).toBe('4');
    expect(extracted.fields.floor?.value).toBe(2);
    expect(extracted.fields.gross_area_sqm?.value).toBe(92);
    expect(extracted.fields.start_date?.value).toBe('2026-03-01');
    expect(extracted.fields.end_date?.value).toBe('2027-02-28');
    expect(extracted.fields.monthly_rent?.value).toBe(8500);
    expect(extracted.fields.deposit?.value).toBe(25500);
    expect(extracted.fields.arnona?.value).toBeNull();
    expect(extracted.fields.signature_date?.value).toBeNull();
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('reads tenant identity from a commercial OCR scan without using phone, landlord ID, or guarantor ID', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'scan.pdf',
      text: `
--- עמוד 1 ---
נערך ונחתם ביום 12/03/2075
בין: חברת נכסי הדגמה בע'ימ, ח.פ. 515000111, המשכיר
לבין: אלמוג מערכות בעיימ, ח.פ. 514987654, השוכר
טלפון השוכר: 03-5550199
דוא״ל השוכר: tenant.demo@example.test
--- עמוד 2 ---
השכירות חייבת במע'יימ בשיעור 18%
--- עמוד 5 ---
ערב: דנה כהן, ת.ז. 203456789
--- עמוד 6 ---
תאריך חתימה: 12/03/2025
`,
      pageCount: 6,
    });
    expect(extracted.tenant_hint.display_name).toContain('אלמוג מערכות');
    expect(extracted.tenant_hint.company_number).toBe('514987654');
    expect(extracted.tenant_hint.id_number).toBeUndefined();
    expect(extracted.tenant_hint.phone).toBe('03-5550199');
    expect(extracted.tenant_hint.extra_phone).toBeUndefined();
    expect(extracted.tenant_hint.id_number).not.toBe('203456789');
    expect(extracted.fields.vat_rate?.value).toBe(0.18);
    expect(extracted.fields.signature_date?.value).toBe('2025-03-12');
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts legal phrasing, OCR company suffixes and payment method without inventing missing insurance', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'legal.pdf',
      text: `
בין: חברת נכסי הצפון בעיימ, המשכיר
לבין: ד.ט. אמרטק אלקטרוניקה בע״מ, השוכר
ח.פ.: 514987654
הנכס ברחוב הרצל 8, חיפה
משרד 12 בקומה 3
תקופת השכירות החל מיום 01/06/2026 ועד יום 31/05/2029
דמי השכירות החודשיים הינם 14,200 ₪
ישולמו באמצעות העברה בנקאית ב-1 לכל חודש
ערבות בנקאית בסך 42,600
זכות להאריך את השכירות ב-24 חודשים
`,
      pageCount: 5,
    });
    expect(extracted.tenant_hint.display_name).toContain('אמרטק');
    expect(extracted.tenant_hint.company_number).toBe('514987654');
    expect(extracted.fields.landlord_name?.value).toContain('נכסי הצפון');
    expect(extracted.fields.property_address?.value).toContain('הרצל');
    expect(extracted.fields.start_date?.value).toBe('2026-06-01');
    expect(extracted.fields.end_date?.value).toBe('2029-05-31');
    expect(extracted.fields.monthly_rent?.value).toBe(14200);
    expect(extracted.fields.guarantee_amount?.value).toBe(42600);
    expect(extracted.fields.renewal_options?.value).toContain('24');
    expect(extracted.fields.arnona?.value).toBeNull();
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts guarantees, insurance, parking and second phone without inventing missing insurance expiry', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'security.pdf',
      text: `
השוכר: ד.ט. אמרטק אלקטרוניקה בע״מ
איש קשר: רונית לוי
טלפון השוכר: 050-1112233
טלפון השוכר: 03-5550199
חניה: 2 מקומות בקומת החניה
שטר חוב: 20,000
ערבות בנקאית בסך 42,600 בתוקף עד 31/12/2027
ביטוח צד שלישי
ריבית פיגורים: 1.5% לחודש
דמי השכירות החודשיים הינם 14,200 ₪
`,
      pageCount: 3,
    });
    expect(extracted.tenant_hint.contact_name).toContain('רונית');
    expect(extracted.tenant_hint.phone).toBe('050-1112233');
    expect(extracted.tenant_hint.extra_phone).toBe('03-5550199');
    expect(extracted.fields.parking_notes?.value).toContain('2');
    expect(extracted.fields.promissory_note?.value).toBe(20000);
    expect(extracted.fields.guarantee_amount?.value).toBe(42600);
    expect(extracted.fields.guarantee_expiry?.value).toBe('2027-12-31');
    expect(extracted.fields.insurance_notes?.value).toBeTruthy();
    expect(extracted.fields.insurance_expiry?.value).toBeNull();
    expect(extracted.fields.late_interest?.value).toContain('1.5');
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('reads commercial rent schedule, VAT wording, and parcel notes from noisy Hebrew', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'commercial-fin.pdf',
      text: `
--- עמוד 1 ---
הסכם שכירות בלתי מוגנת
שנערך ונחתם בכרמיאל בחודש 5 בשנת 2021
8 דמי השכירות
בשנה הראשונה החל מ-01/07/2021 דמי השכירות יעמדו על 22 ₪ למ"ר
בתוספת 15% לשטחים משותפים
מהשנה השנייה מיום 01/07/2022 יועלו ב-1 ₪ למ"ר לשנה עד 25 ₪ למ"ר
לדמי השכירות יצורף מע"מ כדין
הסכם כולל את תשלומי הארנונה ודמי ניהול
חשמל לפי צריכה
המושכר: 190 מ"ר נטו בגוש 19159 חלקה 137
מחוז חיפה
`,
      pageCount: 5,
    });
    expect(extracted.fields.start_date?.value).toBe('2021-07-01');
    expect(extracted.fields.rent_per_sqm?.value).toBe(22);
    expect(extracted.fields.include_vat?.value).toBe(false);
    expect(extracted.fields.cadastral_gush?.value).toBe('19159');
    expect(extracted.fields.shared_area_percent?.value).toBe(15);
    expect(String(extracted.fields.rent_schedule?.value ?? '')).not.toContain('15%');
    expect(String(extracted.fields.rent_schedule?.value)).not.toContain('גוש 19159');
    expect(extracted.fields.rent_schedule?.value).toMatch(/עלייה שנתית|מ-01\/07\/2022/);
    expect(extracted.fields.utilities_notes?.value).toContain('חשמל');
    expect(extracted.fields.signature_date?.value).toBe('2021-05-01');
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('does not treat OCR noise AS as a unit number', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'scan.pdf',
      text: 'השוכר: דני כהן\nיחידה: AS\nדמי שכירות: 5000',
      pageCount: 1,
    });
    expect(extracted.fields.unit_number?.value).toBeUndefined();
    expect(extracted.fields.monthly_rent?.value).toBe(5000);
  });

  it('reads a noisy 6-page commercial OCR scan across field groups without using guarantor ID as phone', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'commercial-scan.pdf',
      text: `--- עמוד 1 ---
בין: חברת נכסי הדגמה בע'ימ, ח.פ. 515000111, המשכיר
לבין: אלמוג מערכות בעיימ, ח.פ. 514987654, השוכר
טלפון השוכר: 03-5550199
כתובת הנכס: רחוב הדוגמה 18, תל אביב
יחידה: 4 קומה: 2
--- עמוד 2 ---
תחילת השכירות: 01/04/2025
סיום השכירות: 31/03/2028
דמי השכירות החודשיים: ₪18,500
השכירות חייבת במע'יימ בשיעור 18%
פיקדון: ₪55,500
--- עמוד 5 ---
ערבות בנקאית: ₪74,000 בתוקף עד 30/06/2028
ערב: דנה כהן, ת.ז. 203456789
--- עמוד 6 ---
תאריך חתימה: 12/03/2025`,
      pageCount: 6,
    });
    expect(extracted.tenant_hint.display_name).toContain('אלמוג');
    expect(extracted.tenant_hint.company_number).toBe('514987654');
    expect(extracted.tenant_hint.phone).toBe('03-5550199');
    expect(extracted.tenant_hint.extra_phone).toBeUndefined();
    expect(extracted.fields.property_address?.value).toContain('הדוגמה');
    expect(extracted.fields.unit_number?.value).toBe('4');
    expect(extracted.fields.start_date?.value).toBe('2025-04-01');
    expect(extracted.fields.end_date?.value).toBe('2028-03-31');
    expect(extracted.fields.monthly_rent?.value).toBe(18500);
    expect(extracted.fields.vat_rate?.value).toBe(0.18);
    expect(extracted.fields.guarantee_amount?.value).toBe(74000);
    expect(extracted.fields.guarantee_expiry?.value).toBe('2028-06-30');
    expect(extracted.fields.guarantor_name?.value).toContain('דנה');
    expect(extracted.fields.signature_date?.value).toBe('2025-03-12');
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts commercial parties from בין/לבין phrasing', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'commercial.pdf',
      text: 'הסכם שכירות מסחרי\nבין: משכיר לדוגמה בע״מ\nלבין: ד.ט. אמרטק אלקטרוניקה בע״מ\nדמי שכירות: 22000\nתחילת השכירות: 01/05/2021',
      pageCount: 5,
    });
    expect(extracted.tenant_hint.display_name).toContain('אמרטק');
    expect(extracted.fields.monthly_rent?.value).toBe(22000);
    expect(extracted.fields.annual_rent?.value).toBe(264000);
    expect(extracted.fields.annual_rent?.value_kind).toBe('inferred');
  });

  it('extracts additional commercial dates, city and payment day without inventing missing parties', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'annex.pdf',
      text: `
השוכר: חברת בדיקה בע״מ
עיר: חיפה
יום התשלום: 5
דמי שכירות שנתיים: 120000
תחולת נספח: 01/07/2026
מועד אחרון לחידוש: 01/05/2026
כתובת המשכיר: הרצל 1 חיפה
`,
      pageCount: 1,
    });
    expect(extracted.fields.property_city?.value).toContain('חיפה');
    expect(extracted.fields.payment_day?.value).toBe(5);
    expect(extracted.fields.annual_rent?.value).toBe(120000);
    expect(extracted.fields.annual_rent?.value_kind).not.toBe('inferred');
    expect(extracted.fields.annex_effective_date?.value).toBe('2026-07-01');
    expect(extracted.fields.renewal_deadline?.value).toBe('2026-05-01');
    expect(extracted.fields.landlord_address?.value).toContain('הרצל');
    expect(extracted.tenant_hint.display_name).toContain('בדיקה');
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });

  it('extracts remaining commercial terms without inventing unlabeled parties', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'terms.pdf',
      text: `
השוכר: חברת בדיקה בע״מ
כתובת עסקית: הרצל 8 תל אביב
מורשה חתימה: יוסי לוי
מדד בסיס: מדד ינואר 2024
הנחה: חודש ראשון ללא תשלום
מועדי תשלום מיוחדים: 15/03/2026
תנאי שחרור ערבות: עם פינוי ומסירת מפתחות
מועד המצאת אישורי ביטוח: 10/04/2026
אחריות הצדדים: השוכר אחראי לנזקי שימוש
תנאי פינוי: מסירת הנכס במצב תקין
מגבלות שימוש: משרדים בלבד
התחייבויות למעקב: חידוש פוליסה מדי שנה
איש קשר המשכיר: רונית כהן
מורשה חתימה המשכיר: דוד לוי
משך תקופת השכירות: 36 חודשים
`,
      pageCount: 2,
    });
    expect(extracted.tenant_hint.business_address).toContain('הרצל');
    expect(extracted.tenant_hint.signatory_name).toContain('יוסי');
    expect(extracted.fields.index_base?.value).toContain('2024');
    expect(extracted.fields.discounts?.value).toContain('חודש ראשון');
    expect(extracted.fields.special_payment_dates?.value).toContain('15/03/2026');
    expect(extracted.fields.guarantee_terms?.value).toContain('פינוי');
    expect(extracted.fields.insurance_certificate_deadline?.value).toBe('2026-04-10');
    expect(extracted.fields.party_liability?.value).toContain('נזקי שימוש');
    expect(extracted.fields.evacuation_terms?.value).toContain('תקין');
    expect(extracted.fields.usage_restrictions?.value).toContain('משרדים');
    expect(extracted.fields.tracking_obligations?.value).toContain('פוליסה');
    expect(extracted.fields.landlord_contact_name?.value).toContain('רונית');
    expect(extracted.fields.landlord_signatory_name?.value).toContain('דוד');
    expect(extracted.fields.lease_duration?.value).toContain('36');
    expect(extracted.fields.landlord_name?.value).toBeFalsy();
    expect(validateAiLeaseExtraction(extracted).ok).toBe(true);
  });
});
