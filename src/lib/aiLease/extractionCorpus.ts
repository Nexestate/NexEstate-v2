import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import type { AiLeaseExtraction } from './types';

export type CorpusExpected = {
  tenant?: string;
  landlord?: string;
  companyNumber?: string;
  phone?: string;
  email?: string;
  address?: string;
  unit?: string;
  area?: number;
  startDate?: string;
  endDate?: string;
  monthlyRent?: number;
  vatRate?: number;
};

export type CorpusCase = {
  id: string;
  kind:
    | 'native_pdf_text'
    | 'clean_scan_text'
    | 'faded_scan_text'
    | 'old_commercial'
    | 'small_text'
    | 'stamp_noise'
    | 'table'
    | 'bilingual'
    | 'multi_period'
    | 'extension_annex'
    | 'price_annex';
  text: string;
  expected: CorpusExpected;
};

export type FieldScore = {
  field: keyof CorpusExpected;
  status: 'hit' | 'missing' | 'wrong';
};

export type CorpusScore = {
  id: string;
  fields: FieldScore[];
  detected: number;
  missing: number;
  wrong: number;
  partyHit: boolean;
};

function digits(value: string): string {
  return value.replace(/\D/g, '');
}

function closeEnough(actual: unknown, expected: unknown): boolean {
  if (typeof expected === 'number') {
    return typeof actual === 'number' && Math.abs(actual - expected) < 0.011;
  }
  if (typeof expected === 'string' && typeof actual === 'string') {
    if (digits(expected).length >= 8 && digits(actual) === digits(expected)) return true;
    return actual.includes(expected) || expected.includes(actual);
  }
  return actual === expected;
}

export function scoreExtraction(extraction: AiLeaseExtraction, expected: CorpusExpected): CorpusScore {
  const actual: CorpusExpected = {
    tenant: extraction.tenant_hint.display_name,
    landlord: extraction.fields.landlord_name?.value ?? undefined,
    companyNumber: extraction.tenant_hint.company_number,
    phone: extraction.tenant_hint.phone,
    email: extraction.tenant_hint.email,
    address: extraction.fields.property_address?.value ?? undefined,
    unit: extraction.fields.unit_number?.value ?? undefined,
    area: extraction.fields.net_area_sqm?.value ?? extraction.fields.gross_area_sqm?.value ?? undefined,
    startDate: extraction.fields.start_date?.value ?? undefined,
    endDate: extraction.fields.end_date?.value ?? undefined,
    monthlyRent: extraction.fields.monthly_rent?.value ?? undefined,
    vatRate: extraction.fields.vat_rate?.value ?? undefined,
  };

  const fields: FieldScore[] = (Object.keys(expected) as Array<keyof CorpusExpected>).map((field) => {
    const want = expected[field];
    const got = actual[field];
    if (want == null) return { field, status: 'hit' };
    if (got == null || got === '' || got === 'לא זוהה שם שוכר') return { field, status: 'missing' };
    return { field, status: closeEnough(got, want) ? 'hit' : 'wrong' };
  });

  return {
    id: '',
    fields,
    detected: fields.filter((row) => row.status === 'hit').length,
    missing: fields.filter((row) => row.status === 'missing').length,
    wrong: fields.filter((row) => row.status === 'wrong').length,
    partyHit: fields.find((row) => row.field === 'tenant')?.status === 'hit',
  };
}

/** Synthetic / anonymized texts only. These are parser fixtures, not a Production OCR proof. */
export const EXTRACTION_CORPUS: CorpusCase[] = [
  {
    id: 'native-he',
    kind: 'native_pdf_text',
    text: `הסכם שכירות
המשכיר: חברת הנכסים בע"מ
השוכר: אמרטק אלקטרוניקה בע"מ
ח.פ.: 515151515
טלפון: 050-1112233
דוא"ל: office@example.com
כתובת הנכס: רוטשילד 12 תל אביב
מספר יחידה: 4
שטח נטו: 80
תחילת השכירות: 01/03/2026
סיום השכירות: 28/02/2027
דמי שכירות: 8500
מע"מ: 18%`,
    expected: {
      tenant: 'אמרטק',
      landlord: 'הנכסים',
      companyNumber: '515151515',
      phone: '0501112233',
      email: 'office@example.com',
      address: 'רוטשילד',
      unit: '4',
      area: 80,
      startDate: '2026-03-01',
      endDate: '2027-02-28',
      monthlyRent: 8500,
      vatRate: 0.18,
    },
  },
  {
    id: 'faded-ocr-labels',
    kind: 'faded_scan_text',
    text: `הסכם שכירות מסחרי
המשכיר הינו חברת הנכסים בע"מ
לבין
אמרטק אלקטרוניקה בע"מ
ח.פ. 515151515
הנכס ברחוב רוטשילד 12 תל אביב
שטח נטו 80 מ"ר
תקופת השכירות החל מיום 01/03/2026 ועד יום 28/02/2027
דמי השכירות החודשיים הינם 8 500 ₪`,
    expected: {
      tenant: 'אמרטק',
      landlord: 'הנכסים',
      companyNumber: '515151515',
      address: 'רוטשילד',
      area: 80,
      startDate: '2026-03-01',
      endDate: '2027-02-28',
      monthlyRent: 8500,
    },
  },
  {
    id: 'bilingual',
    kind: 'bilingual',
    text: `Lease agreement / הסכם שכירות
Landlord: North Assets Ltd
Tenant: Acme Holdings Ltd
Company number: 514444444
Property address: Herzl 8 Haifa
Start date: 2026-01-15
End date: 2028-01-14
Monthly rent: 12000`,
    expected: {
      tenant: 'Acme',
      landlord: 'North Assets',
      startDate: '2026-01-15',
      endDate: '2028-01-14',
      monthlyRent: 12000,
    },
  },
  {
    id: 'extension-annex',
    kind: 'extension_annex',
    text: `נספח הארכה
השוכר: אמרטק אלקטרוניקה בע"מ
דמי שכירות: 11000
סיום השכירות: 31/12/2028`,
    expected: {
      tenant: 'אמרטק',
      monthlyRent: 11000,
      endDate: '2028-12-31',
    },
  },
  {
    id: 'commercial-per-sqm',
    kind: 'old_commercial',
    text: `הסכם שכירות מסחרי
ובין: ד.ט. אמרטק אלקטרוניקה בע"מ ח.פ. 516136066
המושכר ברחוב המתכת 34 בכרמיאל בקומה 2
שטח נטו 190 מ"ר
תחילת השכירות 01/07/2021
דמי השכירות 22 ₪ למ"ר
בתוספת 15% לשטחים משותפים
לדמי השכירות יצורף מע"מ כדין`,
    expected: {
      tenant: 'אמרטק',
      companyNumber: '516136066',
      address: 'המתכת',
      area: 190,
      startDate: '2021-07-01',
    },
  },
  {
    id: 'price-annex',
    kind: 'price_annex',
    text: `נספח שינוי דמי שכירות
השוכר: נועה לוי
דמי שכירות: 9200
מחיר למ"ר: 115`,
    expected: {
      tenant: 'נועה לוי',
      monthlyRent: 9200,
    },
  },
  {
    id: 'multi-period',
    kind: 'multi_period',
    text: `השוכר: יוסי לוי
תחילת השכירות: 01/01/2026
סיום השכירות: 31/12/2028
שכ"ד לתקופה 2026: 9000
שכ"ד לתקופה 2027: 9500
שכ"ד לתקופה 2028: 10000
דמי שכירות: 9000`,
    expected: {
      tenant: 'יוסי לוי',
      startDate: '2026-01-01',
      endDate: '2028-12-31',
      monthlyRent: 9000,
    },
  },
  {
    id: 'stamp-noise',
    kind: 'stamp_noise',
    text: `חותמת נתקבל
השוכר: דני כהן
כתובת הנכס: ויצמן 3 רעננה
דמי שכירות: 7000
תחילת השכירות: 01/04/2026
סיום השכירות: 31/03/2027
חותמת בנק`,
    expected: {
      tenant: 'דני כהן',
      address: 'ויצמן',
      monthlyRent: 7000,
      startDate: '2026-04-01',
      endDate: '2027-03-31',
    },
  },
  {
    id: 'table-like',
    kind: 'table',
    text: `פריט | ערך
שוכר | נועה לוי
יחידה | 12
שטח נטו | 64
דמי שכירות | 6400`,
    expected: {
      tenant: 'נועה לוי',
      unit: '12',
      area: 64,
      monthlyRent: 6400,
    },
  },
  {
    id: 'old-commercial-prose',
    kind: 'old_commercial',
    text: `בין חברת הנכסים בע"מ, המשכיר
לבין נועה לוי, השוכר
המושכר ברחוב הרצל 20 חיפה ישמש למשרד
תקופת השכירות מיום 01/05/2024 ועד 30/04/2026
דמי השכירות החודשיים הינם 7800 ש"ח`,
    expected: {
      tenant: 'נועה לוי',
      address: 'הרצל',
      startDate: '2024-05-01',
      endDate: '2026-04-30',
      monthlyRent: 7800,
    },
  },
  {
    id: 'garbled-unlabeled',
    kind: 'small_text',
    text: `עמ 1 מתוך 5
שטח כ 80
כתובת חלקית
חותמת
אין כותרות שדות ברורות`,
    expected: {
      tenant: 'לא אמור להיות מומצא',
      monthlyRent: 1,
    },
  },
];

export function runExtractionCorpus(cases = EXTRACTION_CORPUS): CorpusScore[] {
  return cases.map((item) => {
    const extraction = parseLeaseTextToExtraction({
      fileName: `${item.id}.pdf`,
      text: item.text,
      pageCount: 1,
    });
    return { ...scoreExtraction(extraction, item.expected), id: item.id };
  });
}
