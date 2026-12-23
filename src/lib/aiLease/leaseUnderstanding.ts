import type { AiLeaseExtractionFields, AiLeaseTenantHint } from './types';
import { normalizePartyName } from './leaseTextNormalize';
import { extractTenantPartyBlock } from './partyContext';
import { sectionsMatching } from './hebrewLeaseSections';
import { sanitizeExtractedUnitNumber } from './unitNumberHe';

const DATE_TOKEN = String.raw`(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})`;

function snippet(text: string, index: number, length = 96): string {
  const start = Math.max(0, index - 24);
  return text.slice(start, start + length).replace(/\s+/g, ' ').trim();
}

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

function firstHit(text: string, pattern: RegExp): { value: string; index: number } | null {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const global = new RegExp(pattern.source, flags);
  const match = global.exec(text);
  if (!match?.[1]?.trim()) return null;
  return { value: match[1].trim(), index: match.index };
}

function toIsoDate(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return raw;
  const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (!dmy) return null;
  const day = dmy[1]!.padStart(2, '0');
  const month = dmy[2]!.padStart(2, '0');
  let year = dmy[3]!;
  if (year.length === 2) year = `20${year}`;
  return `${year}-${month}-${day}`;
}

function parseAmount(raw: string): number | null {
  const normalized = raw.replace(/[,\s]/g, '').replace(/[^\d.]/g, '');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function fillText(
  current: AiLeaseExtractionFields[keyof AiLeaseExtractionFields] | undefined,
  text: string,
  patterns: RegExp[],
  confidence = 0.58,
) {
  if (current && 'value' in current && current.value != null && current.value !== '') return current;
  for (const pattern of patterns) {
    const hit = firstHit(text, pattern);
    if (!hit) continue;
    return {
      value: hit.value.replace(/\s+/g, ' ').trim(),
      source_page: pageAt(text, hit.index),
      confidence,
      source_snippet: snippet(text, hit.index),
    };
  }
  return current;
}

function fillDate(current: AiLeaseExtractionFields['start_date'], text: string, patterns: RegExp[]) {
  if (current?.value) return current;
  for (const pattern of patterns) {
    const hit = firstHit(text, pattern);
    if (!hit) continue;
    const iso = toIsoDate(hit.value);
    if (!iso) continue;
    return {
      value: iso,
      source_page: pageAt(text, hit.index),
      confidence: 0.62,
      source_snippet: snippet(text, hit.index),
    };
  }
  return current;
}

function fillMoney(
  current: AiLeaseExtractionFields['monthly_rent'],
  text: string,
  patterns: RegExp[],
  confidence = 0.58,
) {
  if (current?.value != null) return current;
  for (const pattern of patterns) {
    const hit = firstHit(text, pattern);
    if (!hit) continue;
    const amount = parseAmount(hit.value);
    if (amount == null) continue;
    return {
      value: amount,
      currency: 'ILS' as const,
      source_page: pageAt(text, hit.index),
      confidence,
      source_snippet: snippet(text, hit.index),
    };
  }
  return current;
}

/** Fill only empty extracted fields from legal/OCR phrasing. Never overwrite a labeled hit. */
export function fillMissingLeaseFields(text: string, fields: AiLeaseExtractionFields): AiLeaseExtractionFields {
  const areaFocus = sectionsMatching(text, /שטח|נטו|ברוטו|משותפ|חיוב/i);
  const financeFocus = sectionsMatching(text, /שכירות|דמי|מחיר|למ["']ר|מע["']מ/i);
  const mergedScan = [text, areaFocus, financeFocus].filter(Boolean).join('\n');
  const next: AiLeaseExtractionFields = { ...fields };

  next.start_date = fillDate(next.start_date, mergedScan, [
    new RegExp(String.raw`(?:תקופת\s*השכירות|השכירות\s*תחל|תחל\s*ביום|החל\s*מיום|מיום)\s*${DATE_TOKEN}`, 'i'),
  ]);
  next.end_date = fillDate(next.end_date, text, [
    new RegExp(String.raw`(?:ועד(?:\s*יום)?|עד(?:\s*יום)?|תסתיים\s*ביום)\s*${DATE_TOKEN}`, 'i'),
  ]);
  next.signature_date = fillDate(next.signature_date, text, [
    new RegExp(String.raw`(?:נערך\s*ונחתם\s*ביום|נחתם\s*ביום|ביום)\s*${DATE_TOKEN}`, 'i'),
  ]);
  next.monthly_rent = fillMoney(next.monthly_rent, mergedScan, [
    /(?:דמי\s*ה?שכירות[^\n]{0,40}?(?:הינם|הם|בסך|של|יעמדו על))\s*₪?\s*([\d,.]+)/i,
    /(?:דמי\s*שכירות\s*חודשיים|שכר\s*דירה\s*חודשי)[^\n]{0,24}?₪?\s*([\d,.]+)/i,
    /(?:ישולמו|תשלום)\s+[^\n]{0,30}?₪?\s*([\d,.]+)\s*₪?/i,
  ]);
  next.deposit = fillMoney(next.deposit, text, [/(?:פיקדון|פיקדון בסך)[^\n]{0,40}?₪?\s*([\d,.]+)/i]);
  next.guarantee_amount = fillMoney(next.guarantee_amount, text, [
    /(?:ערבות(?:\s*בנקאית)?|שטר\s*חוב)[^\n]{0,40}?₪?\s*([\d,.]+)/i,
  ]);
  next.management_fee = fillMoney(next.management_fee, text, [/(?:דמי\s*ניהול)[^\n]{0,24}?₪?\s*([\d,.]+)/i]);
  next.rent_per_sqm = fillMoney(next.rent_per_sqm, mergedScan, [
    /(?:למ["']ר|למטר\s*רבוע)[^\n]{0,24}?₪?\s*([\d,.]+)/i,
    /([\d.,]+)\s*₪?\s*למ["']ר/i,
  ]);

  next.property_address = fillText(next.property_address, text, [
    /(?:הנכס|המושכר|המקרקעין)\s+(?:ברחוב|בכתובת|ברח['']?|נמצא ב)\s*([^\n]{4,100})/i,
    /(?:כתובת(?:\s*הנכס)?)\s+([^\n]{4,100})/i,
  ]) as AiLeaseExtractionFields['property_address'];
  next.unit_number = fillText(next.unit_number, text, [
    /(?:יחידה|משרד|דירה|חנות)\s+(?:מס['']?\s*)?([A-Za-z0-9\-\/]{1,12})/i,
  ]) as AiLeaseExtractionFields['unit_number'];
  if (next.unit_number?.value != null) {
    const rawUnit = String(next.unit_number.value);
    const escaped = rawUnit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const hadUnitLabel = new RegExp(
      `(?:מספר\\s*יחידה|יחידה|משרד|דירה|unit)\\s*[:：]?\\s*${escaped}`,
      'i',
    ).test(text);
    const cleanUnit = sanitizeExtractedUnitNumber(rawUnit, { hadUnitLabel });
    if (!cleanUnit) delete next.unit_number;
    else if (cleanUnit !== next.unit_number.value) next.unit_number = { ...next.unit_number, value: cleanUnit };
  }
  next.lease_purpose = fillText(next.lease_purpose, text, [
    /(?:ישמש|מיועד|למטרת)\s+(?:ל)?([^\n.]{3,60})/i,
  ]) as AiLeaseExtractionFields['lease_purpose'];
  next.payment_terms = fillText(next.payment_terms, text, [
    /(?:באמצעות|בדרך של)\s+(העברה בנקאית|המחאות|הוראת קבע|כרטיס אשראי)[^\n]{0,60}/i,
    /(?:ישולמו|ישולם)\s+([^\n]{3,80})/i,
  ]) as AiLeaseExtractionFields['payment_terms'];
  next.renewal_options = fillText(next.renewal_options, text, [
    /(?:זכות\s*להאריך|רשאי\s*להאריך|אופצי(?:ה|ית)\s*(?:הארכה|נוספת))([^\n]{2,160})/i,
  ]) as AiLeaseExtractionFields['renewal_options'];
  next.special_terms = fillText(next.special_terms, text, [
    /(?:תנאים\s*מיוחדים|התחייבויות\s*נוספות)\s*[:：\-]?\s*([^\n]{3,200})/i,
  ]) as AiLeaseExtractionFields['special_terms'];
  next.landlord_name = fillText(next.landlord_name, text, [
    /(?:בין\s*[:：]?\s*)([^\n]{2,80}?)(?:,|\s)+(?:ח\.פ\.|המשכיר)/i,
    /(?:המשכיר)\s*(?:הינו|הוא|הינה)\s+([^\n]{2,80})/i,
    /בין\s*[:：]?\s*([^\n]{2,80}?),\s*(?:ח\.פ\.[^\n]{0,24})?המשכיר/i,
  ]) as AiLeaseExtractionFields['landlord_name'];
  next.guarantor_name = fillText(next.guarantor_name, text, [
    /(?:^|\n)\s*(?:הערב|ערבים)\s*[:：\-]\s*([^\n,]{2,80})/i,
    /(?:^|[^\u0590-\u05FF])ערב\s*[:：\-]\s*([^\n,]{2,80})/i,
  ]) as AiLeaseExtractionFields['guarantor_name'];
  next.signatory_name = fillText(next.signatory_name, text, [
    /(?:מורשה\s*חתימה|בא\s*כוח)\s*[:：\-]?\s*([^\n]{2,80})/i,
  ]) as AiLeaseExtractionFields['signatory_name'];
  next.addenda_notes = fillText(next.addenda_notes, text, [
    /(?:נספח|תשריט|מסמך\s*נלווה)\s*[:：\-]?\s*([^\n]{3,160})/i,
  ]) as AiLeaseExtractionFields['addenda_notes'];
  next.parking_notes = fillText(next.parking_notes, text, [/(?:כולל\s*)?(?:חני(?:ה|ות))\s+([^\n]{2,80})/i]) as AiLeaseExtractionFields['parking_notes'];
  next.insurance_notes = fillText(next.insurance_notes, text, [/(יבוטח[^\n]{0,80}|פוליסת\s*ביטוח[^\n]{0,80}|ביטוח\s*צד\s*שלישי[^\n]{0,80})/i]) as AiLeaseExtractionFields['insurance_notes'];
  next.handover_date = fillDate(next.handover_date, text, [
    new RegExp(String.raw`(?:הנכס\s*יימסר|מסירה\s*ביום)\s*${DATE_TOKEN}`, 'i'),
  ]);
  next.guarantee_expiry = fillDate(next.guarantee_expiry, text, [
    new RegExp(String.raw`(?:הערבות\s*(?:תהיה\s*)?בתוקף\s*עד(?:\s*יום)?)\s*${DATE_TOKEN}`, 'i'),
    new RegExp(String.raw`(?:ערבות[^\n]{0,80}בתוקף\s*עד(?:\s*יום)?)\s*${DATE_TOKEN}`, 'i'),
  ]);
  next.late_interest = fillText(next.late_interest, text, [
    /(?:במקרה\s*של\s*פיגור|ריבית\s*פיגורים)\s*([^\n]{2,100})/i,
  ]) as AiLeaseExtractionFields['late_interest'];
  next.utilities_notes = fillText(next.utilities_notes, text, [
    /(?:השוכר\s*יישא)\s+([^\n]{2,100})/i,
  ]) as AiLeaseExtractionFields['utilities_notes'];

  if (next.floor?.value == null) {
    const hit = firstHit(text, /(?:בקומה|קומה)\s*[:：\-]?\s*(-?\d{1,3})/i);
    if (hit) {
      next.floor = {
        value: Number(hit.value),
        source_page: pageAt(text, hit.index),
        confidence: 0.6,
        source_snippet: snippet(text, hit.index),
      };
    }
  }
  if (next.net_area_sqm?.value == null) {
    const hit = firstHit(mergedScan, /(?:שטח\s*נטו|נטו)\s*[:：\-]?\s*([\d.]+)\s*(?:מ["']ר|מ״ר)?/i);
    if (hit) {
      next.net_area_sqm = {
        value: Number(hit.value),
        source_page: pageAt(text, hit.index),
        confidence: 0.58,
        source_snippet: snippet(text, hit.index),
      };
    }
  }
  if (next.gross_area_sqm?.value == null) {
    const hit = firstHit(text, /(?:שטח\s*ברוטו|ברוטו|שטח\s*של)\s*[:：\-]?\s*(?:כ-?)?([\d.]+)\s*(?:מ["']ר)?/i);
    if (hit) {
      next.gross_area_sqm = {
        value: Number(hit.value),
        source_page: pageAt(text, hit.index),
        confidence: 0.56,
        source_snippet: snippet(text, hit.index),
      };
    }
  }

  next.annual_rent = fillMoney(next.annual_rent, text, [
    /(?:דמי\s*שכירות\s*שנתיים|שכירות\s*שנתית)[^\n]{0,24}?₪?\s*([\d,.]+)/i,
  ]);
  if (next.annual_rent?.value == null && next.monthly_rent?.value != null) {
    next.annual_rent = {
      value: Math.round(next.monthly_rent.value * 12 * 100) / 100,
      currency: 'ILS',
      source_page: next.monthly_rent.source_page,
      confidence: Math.min(0.5, next.monthly_rent.confidence),
      value_kind: 'inferred',
      source_snippet: 'חושב מדמי השכירות החודשיים שזוהו במסמך',
    };
  }
  next.property_city = fillText(next.property_city, text, [/(?:עיר(?:\s*הנכס)?)\s*[:：\-]?\s*([^\n]{2,40})/i]) as AiLeaseExtractionFields['property_city'];
  next.landlord_address = fillText(next.landlord_address, text, [
    /(?:כתובת\s*המשכיר)\s*[:：\-]?\s*([^\n]{4,80})/i,
  ]) as AiLeaseExtractionFields['landlord_address'];
  next.grace_period = fillText(next.grace_period, text, [/(?:תקופת\s*גרייס|גרייס)\s*[:：\-]?\s*([^\n]{2,80})/i]) as AiLeaseExtractionFields['grace_period'];
  next.maintenance_terms = fillText(next.maintenance_terms, text, [
    /(?:השוכר\s*יתחזק|תחזוקה\s*שוטפת)\s*([^\n]{3,120})/i,
  ]) as AiLeaseExtractionFields['maintenance_terms'];
  next.lease_duration = fillText(next.lease_duration, text, [
    /(?:לתקופה\s*של)\s*([^\n.]{2,40})/i,
    /(?:משך\s*(?:תקופת\s*)?(?:השכירות|ההסכם))\s*[:：\-]?\s*([^\n]{2,80})/i,
  ]) as AiLeaseExtractionFields['lease_duration'];
  next.index_base = fillText(next.index_base, text, [
    /(?:מדד\s*בסיס|מדד\s*הבסיס)\s*[:：\-]?\s*([^\n]{2,80})/i,
  ]) as AiLeaseExtractionFields['index_base'];
  next.discounts = fillText(next.discounts, text, [/(?:הנחה|הנחות)\s*[:：\-]?\s*([^\n]{2,120})/i]) as AiLeaseExtractionFields['discounts'];
  next.guarantee_terms = fillText(next.guarantee_terms, text, [
    /(?:הערבות\s*תשוחרר|שחרור\s*הערבות)\s*([^\n]{3,140})/i,
  ]) as AiLeaseExtractionFields['guarantee_terms'];
  next.evacuation_terms = fillText(next.evacuation_terms, text, [
    /(?:בתום\s*תקופת\s*השכירות[^\n]{0,40}פינוי|יפנה\s*את\s*המושכר)\s*([^\n]{0,120})/i,
  ]) as AiLeaseExtractionFields['evacuation_terms'];
  if (!next.end_date?.value && next.start_date?.value) {
    const years = firstHit(text, /לתקופה\s*של\s*(\d{1,2})\s*שנים/i);
    if (years) {
      const y = Number(years.value);
      const start = new Date(`${next.start_date.value}T12:00:00Z`);
      if (Number.isFinite(y) && y > 0 && !Number.isNaN(start.getTime())) {
        const end = new Date(start);
        end.setUTCFullYear(end.getUTCFullYear() + y);
        end.setUTCDate(end.getUTCDate() - 1);
        const iso = end.toISOString().slice(0, 10);
        next.end_date = {
          value: iso,
          source_page: years.index,
          confidence: Math.min(0.62, next.start_date.confidence),
          value_kind: 'inferred',
          source_snippet: 'חושב מתקופה של שנים שזוהתה במסמך',
        };
      }
    }
  }

  if (!next.lease_duration?.value && next.start_date?.value && next.end_date?.value) {
    next.lease_duration = {
      value: `${next.start_date.value} עד ${next.end_date.value}`,
      source_page: next.start_date.source_page,
      confidence: Math.min(0.45, next.start_date.confidence, next.end_date.confidence),
      value_kind: 'inferred',
      source_snippet: 'חושב מתאריכי התחילה והסיום שזוהו במסמך',
    };
  }

  return next;
}

export function enrichTenantHint(text: string, hint: AiLeaseTenantHint): AiLeaseTenantHint {
  const unknown = 'לא זוהה שם שוכר';
  const contact = hint.contact_name?.trim();
  const signatory = hint.signatory_name?.trim();
  if (
    hint.display_name &&
    hint.display_name !== unknown &&
    (!contact || normalizePartyName(hint.display_name) !== normalizePartyName(contact)) &&
    (!signatory || normalizePartyName(hint.display_name) !== normalizePartyName(signatory))
  ) {
    return hint;
  }
  const block = extractTenantPartyBlock(text);
  if (!block.name) return hint;
  const name = block.name
    .replace(/\s*\((?:להלן|hereinafter)[^)]*\)\s*$/i, '')
    .replace(/\s+ע"י.*$/i, '')
    .trim();
  if (!name || name.length < 3) return hint;
  if (contact && normalizePartyName(name) === normalizePartyName(contact)) return { ...hint, display_name: unknown };
  if (signatory && normalizePartyName(name) === normalizePartyName(signatory)) return { ...hint, display_name: unknown };
  return {
    ...hint,
    display_name: name,
    company_name: /בע["״'׳]?מ|ltd/i.test(name) ? name : hint.company_name,
    company_number: hint.company_number ?? block.companyNumber,
  };
}
