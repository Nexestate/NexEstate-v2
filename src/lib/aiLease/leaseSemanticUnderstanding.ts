import { splitHebrewLeaseSections } from './hebrewLeaseSections';
import { extractCadastralGush, extractCadastralPlots } from './leaseCadastral';
import { roundMoney } from './moneyAmount';
import type { AiLeaseExtractionFields, AiLeaseMoneyField, AiLeaseScalarField } from './types';

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

function snippet(text: string, index: number, length = 110): string {
  const start = Math.max(0, index - 24);
  return text.slice(start, start + length).replace(/\s+/g, ' ').trim();
}

function clauseAt(text: string, index: number): string | undefined {
  const sections = splitHebrewLeaseSections(text);
  const hit = [...sections].reverse().find((section) => section.startIndex <= index);
  return hit && hit.id !== '0' ? hit.id : undefined;
}

function moneyField(
  text: string,
  index: number,
  value: number,
  confidence: number,
  kind: 'extracted' | 'inferred' = 'extracted',
): AiLeaseMoneyField {
  return {
    value: roundMoney(value),
    currency: 'ILS',
    source_page: pageAt(text, index),
    confidence,
    value_kind: kind,
    source_snippet: snippet(text, index),
    source_clause: clauseAt(text, index),
  };
}

function scalar<T>(
  text: string,
  index: number,
  value: T,
  confidence: number,
  kind: 'extracted' | 'inferred' = 'extracted',
): AiLeaseScalarField<T> {
  return {
    value,
    source_page: pageAt(text, index),
    confidence,
    value_kind: kind,
    source_snippet: snippet(text, index),
    source_clause: clauseAt(text, index),
  };
}

const HEBREW_FLOOR: Record<string, number> = {
  א: 1,
  ב: 2,
  ג: 3,
  ד: 4,
  ה: 5,
  ו: 6,
  ז: 7,
  ח: 8,
  ט: 9,
  י: 10,
};

function parseAmountToken(raw: string): number | null {
  const n = Number(raw.replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? roundMoney(n) : null;
}

/** Base ₪/sqm rate, including ש"ח phrasing. */
export function extractBaseRentPerSqm(text: string): AiLeaseMoneyField | null {
  const hit =
    text.match(/(\d{1,3}(?:\.\d{1,2})?)\s*(?:₪|ש["״']ח)\s*למ["״']?ר/i) ??
    text.match(/תעריף\s*(?:של\s*)?(\d{1,3}(?:\.\d{1,2})?)\s*(?:₪|ש["״']ח)?\s*למ["״']?ר/i);
  if (!hit?.[1] || hit.index == null) return null;
  const value = parseAmountToken(hit[1]);
  if (value == null || value <= 0 || value > 500) return null;
  return moneyField(text, hit.index, value, 0.8);
}

/**
 * Agreed monthly payment. Prefer an overriding first-period clause over a base formula.
 */
export function extractAgreedMonthlyRent(text: string): AiLeaseMoneyField | null {
  const override = text.match(
    /(?:על אף האמור בסעיף\s*\d+(?:\.\d+)?|לתקופת השכירות הראשונה)[\s\S]{0,320}?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:₪|ש["״']ח)\s*לחודש/i,
  );
  if (override?.[1] && override.index != null) {
    const value = parseAmountToken(override[1]);
    if (value != null && value >= 100) return moneyField(text, override.index, value, 0.86);
  }
  const labeled = text.match(
    /(?:דמי\s*ה?שכירות(?:\s*ה?חודשי(?:ים|ת))?|שכירות\s*חודשית)[^\n]{0,40}?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{3,6}(?:\.\d+)?)\s*(?:₪|ש["״']ח)?/i,
  );
  if (labeled?.[1] && labeled.index != null) {
    const value = parseAmountToken(labeled[1]);
    if (value != null && value >= 100) return moneyField(text, labeled.index, value, 0.78);
  }
  return null;
}

export function extractSharedAreaPercent(text: string): AiLeaseScalarField<number | null> | null {
  const hit =
    text.match(/(\d{1,2})\s*%\s*(?:עבור\s*)?(?:שטחים?\s*משותפים|שטחים\s*משותפ)/i) ??
    text.match(/תוספת\s*(\d{1,2})\s*%[^\n]{0,40}?שטחים?\s*משותפ/i) ??
    text.match(/בתוספת\s*(\d{1,2})\s*%[^\n]{0,48}?שטחים?\s*משותפ/i);
  if (!hit?.[1] || hit.index == null) return null;
  const value = Number(hit[1]);
  if (!Number.isFinite(value) || value <= 0 || value >= 50) return null;
  return scalar(text, hit.index, value, 0.82);
}

export function extractGrossAreaSqm(text: string): AiLeaseScalarField<number | null> | null {
  const hit =
    text.match(/(\d{2,4}(?:\.\d+)?)\s*מ["״']?ר\s*ברוטו/i) ??
    text.match(/שטח\s*ברוטו\s*(?:של\s*)?(?:כ[־\-]?)?\s*(\d{2,4}(?:\.\d+)?)/i);
  if (!hit?.[1] || hit.index == null) return null;
  const value = Number(hit[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return scalar(text, hit.index, value, 0.8);
}

export function extractVatAddedOnTop(text: string): {
  includeVat: boolean | null;
  display: string;
  index: number;
} | null {
  const rentAt = text.search(/דמי\s*ה?שכירות|שכירות\s*חודשית/i);
  const window = rentAt >= 0 ? text.slice(rentAt, rentAt + 900) : text;
  const offset = rentAt >= 0 ? rentAt : 0;
  const added = window.match(
    /(?:\+|בתוספת|יצורף|plus)\s*מע["״'׳]?מ|מע["״'׳]?מ\s*בתוספת|למ["״']?ר\s*\+\s*מע["״'׳]?מ|לחודש\s*\+\s*מע["״'׳]?מ/i,
  );
  const included = window.match(/(?<!לא\s)(?:כולל|כוללים)\s*מע["״'׳]?מ/i);
  if (added?.index != null && included?.index != null && Math.abs(added.index - included.index) > 40) {
    return { includeVat: null, display: 'סתירת מע״מ — יש לאמת מול הסעיף', index: offset + Math.min(added.index, included.index) };
  }
  if (added?.index != null) {
    return { includeVat: false, display: 'מע״מ בתוספת', index: offset + added.index };
  }
  if (included?.index != null) {
    return { includeVat: true, display: 'כולל מע״מ', index: offset + included.index };
  }
  return null;
}

export function extractSecurityCheckAmount(text: string): AiLeaseMoneyField | null {
  const hit = text.match(
    /(?:שיק\s*ביטחון|שיק\s*בטחון|בטוחה)[^\n]{0,90}?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:₪|ש["״']ח)/i,
  );
  if (!hit?.[1] || hit.index == null) return null;
  const value = parseAmountToken(hit[1]);
  if (value == null || value < 100) return null;
  return moneyField(text, hit.index, value, 0.8);
}

export function extractPaymentDay(text: string): AiLeaseScalarField<number | null> | null {
  const hit =
    text.match(/לא\s*יאוחר\s*מה[־\-]?\s*(\d{1,2})\s*(?:לכל\s*חודש|בחודש)/i) ??
    text.match(/עד\s*(?:ה[־\-]?\s*)?(\d{1,2})\s*(?:בכל\s*חודש|לחודש|לכל\s*חודש)/i) ??
    text.match(/(?:יום\s*התשלום|ישולמו\s*עד)\s*[:：\-]?\s*(\d{1,2})/i);
  if (!hit?.[1] || hit.index == null) return null;
  const value = Number(hit[1]);
  if (!Number.isInteger(value) || value < 1 || value > 31) return null;
  return scalar(text, hit.index, value, 0.78);
}

export function extractHebrewFloor(text: string): AiLeaseScalarField<number | null> | null {
  const letter = text.match(/קומה\s*([א-י])['׳"](?![א-ת])/i) ?? text.match(/בקומה\s*([א-י])(?:['׳"]|(?=\s|,|\.|$))/i);
  if (letter?.[1] && letter.index != null && HEBREW_FLOOR[letter[1]]) {
    return scalar(text, letter.index, HEBREW_FLOOR[letter[1]]!, 0.74);
  }
  return null;
}

export function extractAnnexNote(text: string): AiLeaseScalarField<string | null> | null {
  const floorPlanPage = text.match(/--- עמוד (\d+) ---(?:(?!--- עמוד)[\s\S]){0,160}?\[עמוד תשריט/i);
  if (floorPlanPage?.[1] && floorPlanPage.index != null) {
    const page = Number(floorPlanPage[1]);
    const field = scalar(text, floorPlanPage.index, `נספח: תשריט המושכר בעמוד ${floorPlanPage[1]}`, 0.72);
    return { ...field, source_page: Number.isInteger(page) && page >= 1 ? page : field.source_page };
  }
  const markers = [...text.matchAll(/--- עמוד (\d+) ---/g)];
  const lastPage = markers.length ? Number(markers[markers.length - 1]?.[1]) : 1;
  const lastChunk = markers.length ? text.slice(markers[markers.length - 1]!.index ?? 0) : '';
  const lastBody = lastChunk.replace(/--- עמוד \d+ ---/, '').replace(/\s+/g, ' ').trim();
  if (/תשריט/.test(text) && lastPage > 1 && lastBody.length < 280) {
    const idx = (markers[markers.length - 1]?.index ?? 0) + (markers[markers.length - 1]?.[0].length ?? 0);
    const field = scalar(text, idx, `נספח: תשריט המושכר בעמוד ${lastPage}`, 0.64);
    return { ...field, source_page: lastPage };
  }
  const plan = text.match(/תשריט[^\n]{0,60}/i);
  if (plan?.index != null) {
    const page = pageAt(text, plan.index);
    return scalar(text, plan.index, `נספח: תשריט המושכר${page ? ` (עמוד ${page})` : ''}`, 0.7);
  }
  return null;
}

export function extractLeasePurpose(text: string): AiLeaseScalarField<string | null> | null {
  const industry = text.match(/תעשייה\s*\/\s*אחסנה|תעשיה\s*\/\s*אחסנה|תעשייה|אחסנה/i);
  if (industry?.index != null && /מטרת|שימוש|ישמש|המושכר/i.test(text)) {
    const value = /תעשי/.test(text) && /אחסנ/.test(text) ? 'תעשייה/אחסנה' : industry[0];
    return scalar(text, industry.index, value, 0.78);
  }
  const hit =
    text.match(/מטרת\s*(?:ה)?שכירות\s*(?:היא|הינה)\s*([^\n.(]{3,40})/i) ??
    text.match(/(?:מטרת\s*(?:השכירות|השימוש)|ישמש\s*למטרת)\s*[:：\-]?\s*([^\n.(]{3,40})/i);
  if (hit?.[1] && hit.index != null) {
    return scalar(text, hit.index, hit[1].replace(/^ל/, '').trim(), 0.7);
  }
  return null;
}

const HEBREW_MONTHS: Record<string, number> = {
  חודש: 1,
  חודשיים: 2,
};

function monthsFromPhrase(raw: string): number | null {
  const trimmed = raw.trim();
  if (HEBREW_MONTHS[trimmed]) return HEBREW_MONTHS[trimmed]!;
  const n = Number(trimmed);
  return Number.isInteger(n) && n > 0 && n <= 120 ? n : null;
}

export function extractLeaseDuration(text: string): AiLeaseScalarField<string | null> | null {
  const hit = text.match(/לתקופה\s*של\s*(\d{1,3}|חודשיים|חודש)\s*חודשים?/i);
  if (!hit?.[1] || hit.index == null) return null;
  const months = monthsFromPhrase(hit[1]);
  if (months == null) return null;
  return scalar(text, hit.index, `${months} חודשים`, 0.8);
}

export function extractOptionTerms(text: string): {
  renewal: AiLeaseScalarField<string | null> | null;
  conditions: AiLeaseScalarField<string | null> | null;
} {
  const option = text.match(
    /אופצי[הת]\s*להאריך[\s\S]{0,80}?(\d{1,3}|חודשיים)\s*חודשים|אופציה\s*ל[־\-]?\s*(\d{1,3})\s*חודשים/i,
  );
  const months = option ? monthsFromPhrase(option[1] || option[2] || '') : null;
  const notice = text.match(
    /הודעה(?:\s*מוקדמת)?(?:\s*בכתב)?\s*של\s*(\d{1,2}|חודשיים|חודש)\s*(?:חודשים)?(?:\s*\(\s*(\d{1,2})\s*חודשים\s*\))?(?:[\s\S]{0,24}?מראש)?/i,
  );
  const noticeMonths = notice ? monthsFromPhrase(notice[2] || notice[1] || '') : null;
  const increase = text.match(/להעלות את דמי השכירות[^\n]{0,80}?עד\s*(\d{1,2})\s*%|בתקופת האופציה[^\n]{0,80}?עד\s*(\d{1,2})\s*%/i);
  const increasePct = increase ? Number(increase[1] || increase[2]) : null;
  const landlordNotice = text.match(/(?:להודיע|יודיע)[\s\S]{0,60}?לפחות\s*(\d{1,3})\s*יום/i);
  const landlordDays = landlordNotice?.[1] ? Number(landlordNotice[1]) : null;

  const renewal =
    months != null && option?.index != null
      ? scalar(text, option.index, `${months} חודשים נוספים`, 0.8)
      : null;

  const parts: string[] = [];
  if (noticeMonths != null) parts.push(`הודעה למימוש: ${noticeMonths} חודשים מראש`);
  if (increasePct != null && increasePct > 0 && increasePct <= 30) parts.push(`העלאה בתקופת האופציה: עד ${increasePct}%`);
  if (landlordDays != null && landlordDays > 0) parts.push(`הודעת משכיר על שינוי מחיר: לפחות ${landlordDays} יום`);
  if (/ארנונ/.test(text) && /תקופת האופציה/.test(text)) parts.push('התאמת ארנונה לפי החוזה');

  const conditions =
    parts.length > 0
      ? scalar(text, notice?.index ?? increase?.index ?? option?.index ?? 0, parts.join(' · '), 0.76)
      : null;

  return { renewal, conditions };
}

export function extractElectricitySeparate(text: string): AiLeaseScalarField<string | null> | null {
  const hit = text.match(/חשבון\s*החשמל[^\n]{0,80}ישולם|החשמל[^\n]{0,40}ישולם במלואו|חשמל בתשלום נפרד/i);
  if (!hit || hit.index == null) return null;
  return scalar(text, hit.index, 'חשמל בתשלום נפרד על ידי השוכר', 0.74);
}

export function extractJurisdiction(text: string): AiLeaseScalarField<string | null> | null {
  const hit = text.match(/מחוז\s*([א-ת]{2,12})/i);
  if (!hit?.[1] || hit.index == null) return null;
  return scalar(text, hit.index, `סמכות שיפוט: מחוז ${hit[1]}`, 0.72);
}

function roundMoneyFields(fields: AiLeaseExtractionFields): void {
  const keys: Array<keyof AiLeaseExtractionFields> = [
    'monthly_rent',
    'annual_rent',
    'deposit',
    'management_fee',
    'guarantee_amount',
    'extra_payments',
    'arnona',
    'rent_per_sqm',
    'promissory_note',
  ];
  for (const key of keys) {
    const field = fields[key];
    if (field && typeof field === 'object' && 'value' in field && typeof field.value === 'number') {
      (field as AiLeaseMoneyField).value = roundMoney(field.value);
    }
  }
}

/**
 * Semantic pass after regex extraction: clause ids, overrides, VAT, areas, cadastral lists.
 * Does not invent values that are absent from the document.
 */
export function applyLeaseSemanticUnderstanding(
  text: string,
  fields: AiLeaseExtractionFields,
): AiLeaseExtractionFields {
  const next: AiLeaseExtractionFields = { ...fields };

  if (
    next.monthly_rent?.value != null &&
    (next.monthly_rent.value < 50 || /למ["״']?ר/.test(next.monthly_rent.source_snippet ?? ''))
  ) {
    next.monthly_rent = { value: null, currency: 'ILS', source_page: 1, confidence: 0.15 };
  }

  const agreed = extractAgreedMonthlyRent(text);
  if (agreed?.value != null) next.monthly_rent = agreed;

  const rate = extractBaseRentPerSqm(text);
  if (rate?.value != null) next.rent_per_sqm = rate;

  const vat = extractVatAddedOnTop(text);
  if (vat) {
    if (vat.includeVat == null) {
      next.include_vat = scalar(text, vat.index, null, 0.4);
      next.monthly_rent_includes_vat = { ...next.include_vat };
      next.vat_display = scalar(text, vat.index, vat.display, 0.4);
    } else {
      next.include_vat = scalar(text, vat.index, vat.includeVat, 0.8);
      next.monthly_rent_includes_vat = { ...next.include_vat };
      next.vat_display = scalar(text, vat.index, vat.display, 0.8);
    }
  }

  const sharedPct = extractSharedAreaPercent(text);
  if (sharedPct?.value != null) {
    next.shared_area_percent = sharedPct;
    if (next.shared_area_sqm?.value_kind === 'inferred' || next.shared_area_sqm?.value == null) {
      const net = next.net_area_sqm?.value;
      if (net != null && net > 0) {
        next.shared_area_sqm = {
          value: roundMoney((net * sharedPct.value) / 100),
          source_page: sharedPct.source_page,
          confidence: 0.5,
          value_kind: 'inferred',
          source_clause: sharedPct.source_clause,
          source_snippet: `חושב מ-${sharedPct.value}% שטחים משותפים — האחוז נכתב במסמך, השטח במ״ר לא`,
        };
      } else if (next.shared_area_sqm?.value_kind === 'inferred') {
        delete next.shared_area_sqm;
      }
    }
  }

  const gross = extractGrossAreaSqm(text);
  if (gross?.value != null) next.gross_area_sqm = gross;

  const net = next.net_area_sqm?.value;
  const declaredGross = next.gross_area_sqm?.value;
  const pct = next.shared_area_percent?.value;
  if (net != null && declaredGross != null && pct != null) {
    const formula = roundMoney(net * (1 + pct / 100));
    if (Math.abs(formula - declaredGross) >= 1) {
      next.gross_area_sqm = {
        ...next.gross_area_sqm!,
        source_snippet: `${next.gross_area_sqm?.source_snippet ?? ''} · חריגה: ברוטו מוצהר ${declaredGross} מ״ר, נוסחת נטו+${pct}% = ${formula} מ״ר`.trim(),
      };
    }
  }

  const gush = extractCadastralGush(text);
  if (gush) next.cadastral_gush = gush;
  const plots = extractCadastralPlots(text);
  if (plots) next.cadastral_plots = plots;

  const annex = extractAnnexNote(text);
  if (annex) next.addenda_notes = annex;
  else if (next.addenda_notes?.value && /גוש|חלק/.test(String(next.addenda_notes.value))) {
    next.addenda_notes = {
      value: String(next.addenda_notes.value)
        .replace(/גוש\s*\d+/g, '')
        .replace(/חלקות?\s*[\d,\s]+/g, '')
        .replace(/\s*·\s*/g, ' · ')
        .replace(/^\s*·\s*|\s*·\s*$/g, '')
        .trim() || null,
      source_page: next.addenda_notes.source_page,
      confidence: next.addenda_notes.confidence,
    };
  }

  if (next.rent_schedule?.value && /שטחים משותפים/.test(String(next.rent_schedule.value)) && !/מדרג|הצמד|מדד|שנה/.test(String(next.rent_schedule.value))) {
    next.rent_schedule = { value: null, source_page: 1, confidence: 0.15 };
  }

  const security = extractSecurityCheckAmount(text);
  if (security?.value != null && next.guarantee_amount?.value == null) next.guarantee_amount = security;

  const payDay = extractPaymentDay(text);
  if (payDay?.value != null) next.payment_day = payDay;

  const floor = extractHebrewFloor(text);
  if (floor?.value != null) next.floor = floor;

  const purpose = extractLeasePurpose(text);
  if (purpose?.value) {
    const current = String(next.lease_purpose?.value ?? '');
    if (!current || /להלן|\)/.test(current) || current.length > 36) next.lease_purpose = purpose;
  }

  const duration = extractLeaseDuration(text);
  if (duration?.value) next.lease_duration = duration;

  const option = extractOptionTerms(text);
  if (option.renewal?.value) next.renewal_options = option.renewal;
  if (option.conditions?.value) next.option_conditions = option.conditions;

  const electricity = extractElectricitySeparate(text);
  if (electricity?.value) next.utilities_notes = electricity;

  const jurisdiction = extractJurisdiction(text);
  if (jurisdiction?.value) next.special_terms = jurisdiction;

  if (next.monthly_rent?.value != null && next.monthly_rent.value >= 100) {
    if (next.annual_rent?.value == null || next.annual_rent.value_kind === 'inferred') {
      next.annual_rent = {
        value: roundMoney(next.monthly_rent.value * 12),
        currency: 'ILS',
        source_page: next.monthly_rent.source_page,
        confidence: Math.min(0.5, next.monthly_rent.confidence),
        value_kind: 'inferred',
        source_clause: next.monthly_rent.source_clause,
        source_snippet: 'חושב מדמי השכירות החודשיים שזוהו במסמך',
      };
    }
  } else if (next.annual_rent?.value_kind === 'inferred') {
    next.annual_rent = { value: null, currency: 'ILS', source_page: 1, confidence: 0.15 };
  }

  if (
    next.monthly_rent?.value == null &&
    next.rent_per_sqm?.value != null &&
    (next.gross_area_sqm?.value != null || next.net_area_sqm?.value != null)
  ) {
    const area = next.gross_area_sqm?.value ?? next.net_area_sqm?.value ?? 0;
    if (area > 0) {
      next.monthly_rent = {
        value: roundMoney(next.rent_per_sqm.value * area),
        currency: 'ILS',
        source_page: next.rent_per_sqm.source_page,
        confidence: 0.48,
        value_kind: 'inferred',
        source_clause: next.rent_per_sqm.source_clause,
        source_snippet: 'חושב ממחיר למ״ר והשטח — לא נכתב כתשלום חודשי מוסכם',
      };
    }
  }

  attachMissingSources(text, next);
  roundMoneyFields(next);
  return next;
}

function attachMissingSources(text: string, fields: AiLeaseExtractionFields): void {
  for (const field of Object.values(fields)) {
    if (!field || typeof field !== 'object' || !('value' in field) || field.value == null || field.value === '') continue;
    const provenance = field as { source_page?: number; source_snippet?: string; source_clause?: string };
    if (provenance.source_clause && provenance.source_page) continue;
    const needle = String(provenance.source_snippet || field.value).slice(0, 40);
    const index = needle ? text.indexOf(needle) : -1;
    if (index < 0) continue;
    if (!provenance.source_page) provenance.source_page = pageAt(text, index);
    if (!provenance.source_clause) provenance.source_clause = clauseAt(text, index);
    if (!provenance.source_snippet) provenance.source_snippet = snippet(text, index);
  }
}
