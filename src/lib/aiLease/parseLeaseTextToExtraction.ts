import {
  extractArnonaIncludedNote,
  extractNetAreaSqm,
  extractRentEscalationNotes,
  extractRentPerSqm,
  extractUtilitiesNotes,
  extractVatInclusion,
} from './leaseFinancialTerms';
import { extractCadastralGush, extractCadastralPlots } from './leaseCadastral';
import { extractPropertyCityFromAddress } from './leaseLegalMeta';
import {
  pickDateFromFileName,
  addYearsToIsoDate,
  pickLeaseEndDate,
  pickLeaseTermYears,
  pickLeaseStartDate,
  pickSignatureDate,
} from './leaseDateHe';
import { resolveBestPropertyAddress } from './propertyAddressHe';
import {
  extractLandlordOpeningBlock,
  extractTenantPartyBlock,
  isCompanyIdLabelNear,
  isPersonalIdLabelNear,
  partyRoleBefore,
} from './partyContext';
import { normalizeLeaseText, normalizePartyName } from './leaseTextNormalize';
import { resolveTenantDisplayName, stripCompanyNumberFromName } from './entityNormalize';
import { enrichTenantHint, fillMissingLeaseFields } from './leaseUnderstanding';
import { sanitizeExtractedUnitNumber } from './unitNumberHe';
import { displayTextLooksGarbled } from './ocrTextCleanup';
import { looksLikeClauseAmount, parseMoneyAmount, roundMoney } from './moneyAmount';
import { applyLeaseSemanticUnderstanding } from './leaseSemanticUnderstanding';
import type { AiLeaseExtraction, AiLeaseExtractionFields, AiLeaseIndexationValue, AiLeaseTenantHint } from './types';

function detectLanguage(text: string): 'he' | 'en' | 'he-en' {
  const he = /[\u0590-\u05FF]/.test(text);
  const en = /[A-Za-z]/.test(text);
  if (he && en) return 'he-en';
  if (he) return 'he';
  return 'en';
}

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

function parseAmount(raw: string): number | null {
  return parseMoneyAmount(raw);
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function toIsoDate(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidYmd(year, month, day) ? raw : null;
  }
  const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (!dmy) return null;
  const day = dmy[1]!.padStart(2, '0');
  const month = dmy[2]!.padStart(2, '0');
  let year = dmy[3]!;
  if (year.length === 2) year = `20${year}`;
  const yearNum = Number(year);
  if (yearNum < 1990 || yearNum > 2100) return null;
  if (!isValidYmd(yearNum, Number(month), Number(day))) return null;
  return `${year}-${month}-${day}`;
}

const DATE_TOKEN = String.raw`(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})`;

function firstMatch(text: string, patterns: RegExp[]): { value: string; index: number } | null {
  for (const re of patterns) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    let match: RegExpExecArray | null;
    while ((match = global.exec(text))) {
      if (match[1]?.trim()) return { value: match[1].trim(), index: match.index };
    }
  }
  return null;
}

function allMatches(text: string, pattern: RegExp): Array<{ value: string; index: number; full: string }> {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const global = new RegExp(pattern.source, flags);
  const hits: Array<{ value: string; index: number; full: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = global.exec(text))) {
    hits.push({
      value: (match[1] ?? match[0]).trim(),
      index: match.index,
      full: match[0].replace(/\s+/g, ' ').trim(),
    });
  }
  return hits;
}

function moneyNearLabel(text: string, labels: RegExp[]): { value: string; index: number } | null {
  for (const re of labels) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    let match: RegExpExecArray | null;
    while ((match = global.exec(text))) {
      const window = text.slice(match.index, match.index + 120);
      const cut = window.search(/(?:ערבות|פיקדון|דמי\s*ניהול|ארנונה|שיק\s*ביטחון)/i);
      const scoped = cut > 8 ? window.slice(0, cut) : window;
      const amount = scoped.match(/₪?\s*([\d]{1,3}(?:[,\s]\d{3})+(?:\.\d+)?|\d{3,8}(?:\.\d+)?)/);
      const raw = amount?.[1];
      if (!raw) continue;
      const around = window.slice(Math.max(0, (amount.index ?? 0) - 6), (amount.index ?? 0) + raw.length + 8);
      if (/\d{1,2}[./]\d{1,2}[./]\d{2,4}/.test(around)) continue;
      return { value: raw, index: match.index };
    }
  }
  return null;
}

function moneyField(text: string, patterns: RegExp[], foundConfidence = 0.72, labels: RegExp[] = []) {
  const hit = firstMatch(text, patterns) ?? (labels.length ? moneyNearLabel(text, labels) : null);
  if (!hit) {
    return { value: null, currency: 'ILS' as const, source_page: 1, confidence: 0.15 };
  }
  const amount = parseAmount(hit.value);
  const nearby = snippet(text, hit.index, 120);
  if (amount != null && looksLikeClauseAmount(hit.value, nearby)) {
    return { value: null, currency: 'ILS' as const, source_page: 1, confidence: 0.15 };
  }
  const looksLikeYearInDate =
    amount != null &&
    amount >= 1990 &&
    amount <= 2100 &&
    /\d{1,2}[./]\d{1,2}[./]\d{2,4}/.test(nearby) &&
    !/(?:₪|ש["״']ח|ils)/i.test(nearby);
  if (looksLikeYearInDate) {
    return { value: null, currency: 'ILS' as const, source_page: 1, confidence: 0.15 };
  }
  return {
    value: amount,
    currency: 'ILS' as const,
    source_page: pageAt(text, hit.index),
    confidence: amount == null ? 0.25 : foundConfidence,
    source_snippet: snippet(text, hit.index),
  };
}

function dateField(text: string, patterns: RegExp[]) {
  const hit = firstMatch(text, patterns);
  if (!hit) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  const iso = toIsoDate(hit.value);
  return {
    value: iso,
    source_page: pageAt(text, hit.index),
    confidence: iso ? 0.74 : 0.28,
    source_snippet: snippet(text, hit.index),
  };
}

function textField(text: string, patterns: RegExp[], foundConfidence = 0.64) {
  const hit = firstMatch(text, patterns);
  if (!hit) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  return {
    value: hit.value.replace(/\s+/g, ' ').trim(),
    source_page: pageAt(text, hit.index),
    confidence: hit.value.length > 1 ? foundConfidence : 0.3,
    source_snippet: snippet(text, hit.index),
  };
}

function numberField(text: string, patterns: RegExp[], foundConfidence = 0.66) {
  const hit = firstMatch(text, patterns);
  if (!hit) return { value: null, source_page: 1, confidence: 0.15 };
  const n = Number(hit.value.replace(/[^\d.]/g, ''));
  return {
    value: Number.isFinite(n) ? n : null,
    source_page: pageAt(text, hit.index),
    confidence: Number.isFinite(n) ? foundConfidence : 0.25,
    source_snippet: snippet(text, hit.index),
  };
}

function boolFromLeaseText(
  text: string,
  yes: RegExp[],
  no: RegExp[],
): { value: boolean | null; source_page: number; confidence: number; source_snippet?: string } {
  const yesHit = firstMatch(text, yes);
  const noHit = firstMatch(text, no);
  if (yesHit && noHit) {
    const pick = yesHit.index <= noHit.index ? yesHit : noHit;
    return {
      value: pick === yesHit,
      source_page: pageAt(text, pick.index),
      confidence: 0.48,
      source_snippet: snippet(text, pick.index),
    };
  }
  if (yesHit) {
    return {
      value: true,
      source_page: pageAt(text, yesHit.index),
      confidence: 0.7,
      source_snippet: snippet(text, yesHit.index),
    };
  }
  if (noHit) {
    return {
      value: false,
      source_page: pageAt(text, noHit.index),
      confidence: 0.7,
      source_snippet: snippet(text, noHit.index),
    };
  }
  return { value: null, source_page: 1, confidence: 0.15 };
}

function extractIndexation(text: string): AiLeaseExtractionFields['indexation'] {
  const hit = firstMatch(text, [
    /(?<![\u05D0-\u05EA])(?:[והל]?הצמדה|indexation|CPI|[והל]?מדד(?:\s*המחירים)?)(?![\u05D0-\u05EA])\s*[:：\-]?\s*([^\n]{0,80})/i,
  ]);
  if (!hit && !/(?:הצמדה|מדד המחירים|CPI|index(?:ed|ation))/i.test(text)) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  const window = hit ? text.slice(hit.index, hit.index + 120) : text;
  let type: AiLeaseIndexationValue['type'] = 'unknown';
  if (/מדד|CPI|consumer\s*price/i.test(window)) type = 'cpi';
  else if (/קבוע|fixed/i.test(window)) type = 'fixed';
  else if (/ללא\s*הצמדה|no\s*index/i.test(window)) type = 'none';
  else if (hit) type = 'other';
  const freqHit = window.match(/(?:כל|every)\s*(\d{1,2})\s*(?:חודש|חודשים|months?)/i);
  return {
    value: {
      type,
      frequency_months: freqHit ? Number(freqHit[1]) : type === 'cpi' ? 12 : null,
      notes: hit?.value || undefined,
    },
    source_page: pageAt(text, hit?.index ?? 0),
    confidence: type === 'unknown' || displayTextLooksGarbled(hit?.value) ? 0.4 : 0.68,
    source_snippet: snippet(text, hit?.index ?? 0),
  };
}

function extractNoticeDays(text: string): AiLeaseExtractionFields['notice_period_days'] {
  const daysHit = firstMatch(text, [
    /(?:הודעה\s*מוקדמת|notice(?:\s*period)?)\s*[:：\-]?\s*(\d{1,3})\s*(?:יום|ימים|days?)?/i,
    /(\d{1,3})\s*(?:יום|ימים)\s*(?:הודעה\s*מוקדמת|notice)/i,
  ]);
  if (daysHit) {
    const days = Number(daysHit.value);
    return {
      value: Number.isFinite(days) ? days : null,
      source_page: pageAt(text, daysHit.index),
      confidence: Number.isFinite(days) ? 0.7 : 0.25,
      source_snippet: snippet(text, daysHit.index),
    };
  }
  const monthsHit = firstMatch(text, [
    /(?:הודעה\s*מוקדמת|notice(?:\s*period)?)\s*[:：\-]?\s*(\d{1,2})\s*(?:חודש|חודשים|months?)/i,
  ]);
  if (!monthsHit) return { value: null, source_page: 1, confidence: 0.15 };
  const months = Number(monthsHit.value);
  return {
    value: Number.isFinite(months) ? months * 30 : null,
    source_page: pageAt(text, monthsHit.index),
    confidence: Number.isFinite(months) ? 0.58 : 0.25,
    source_snippet: snippet(text, monthsHit.index),
  };
}

function extractRentSchedule(text: string): AiLeaseExtractionFields['rent_schedule'] {
  const hits = [
    ...allMatches(
      text,
      /(?:שכ["״']ד|דמי\s*שכירות|rent)\s*(?:לתקופה|בתקופה|from|החל מ)?\s*[:：\-]?\s*[^\n]{0,40}?₪\s*([\d,.]+)/gi,
    ),
    ...allMatches(text, /(?:year|שנה)\s*(\d)\s*[:：\-]?\s*₪\s*([\d,.]+)/gi),
    ...allMatches(text, /(?:שנה\s*(?:ראשונה|שנייה|שלישית))[^\n]{0,80}?(\d{1,3})\s*₪\s*למ["״']?ר/gi),
  ];
  if (hits.length < 2) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  const lines = hits
    .slice(0, 8)
    .map((h) => h.full.trim())
    .filter((line) => /\d/.test(line) && line.length > 8);
  if (lines.length < 2) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  return {
    value: lines.join(' · '),
    source_page: pageAt(text, hits[0]!.index),
    confidence: 0.55,
    source_snippet: snippet(text, hits[0]!.index, 140),
  };
}

function extractAddenda(text: string): AiLeaseExtractionFields['addenda_notes'] {
  const hits = allMatches(text, /(?:נספח|(?<!ב)תוספת|amendment|addendum)\s*[:：\-]?\s*([^\n]{3,160})/gi);
  if (hits.length === 0) return { value: null, source_page: 1, confidence: 0.15 };
  return {
    value: hits
      .slice(0, 6)
      .map((h) => h.value)
      .join(' · '),
    source_page: pageAt(text, hits[0]!.index),
    confidence: 0.6,
    source_snippet: snippet(text, hits[0]!.index, 140),
  };
}

function cleanPartyName(value: string): string {
  return value
    .replace(/^[\s‎\u200e\u200f\d.\-]+/, '')
    .replace(/^(?:מצד\s*אחד|מצד\s*שני|המשכיר|השוכר|השוכרת|landlord|tenant)\s*[:：\-]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*\((?:להלן|hereinafter)[^)]*\)\s*$/i, '')
    .replace(/\s*[,:\-]\s*(?:השוכר|המשכיר|tenant|landlord)\s*$/i, '')
    .replace(/\s+(?:ת\.?\s*ז\.?|ח\.?\s*[פף]\.?|company\s*(?:no\.?|number)|טלפון|דוא["״']ל).*$/i, '')
    .replace(/[.,;:]+$/g, '')
    .trim()
    .slice(0, 80);
}

function extractTenantHint(text: string): AiLeaseTenantHint {
  const tenantBlock = extractTenantPartyBlock(text);
  const tenantHit = firstMatch(text, [
    /(?:שם\s*השוכר|Tenant(?:\s*name)?)\s*[:：\-]\s*([^\n]{2,80})/i,
    /(?:מצד\s*שני|הצד\s*השני)\s*[:：\-]?\s*([^\n]{2,90})/i,
    /(?:השוכר)\s*(?:הינו|הוא|הינה|היא)\s+([^\n]{2,80})/i,
    /(?:^|\n)\s*(?:השוכר|השוכרת|הצד השוכר)\s*[:：\-]\s*([^\n]{2,80})/i,
    /(?:שם\s*השוכרת)\s*[:：\-]\s*([^\n]{2,80})/i,
    /(?:^|\n)\s*(?:שוכר|tenant)\s*\|\s*([^\n|]{2,80})/i,
  ]);
  const companyHit = firstMatch(text, [
    /(?:שם\s*החברה|company(?:\s*name)?)\s*[:：\-]\s*([^\n]{2,80})/i,
  ]);
  const idHits = allMatches(text, /(?:ת\.?\s*ז\.?|תז|מספר\s*זהות|ID(?:\s*number)?)\s*[:：\-]?\s*(\d{8,9})/gi);
  const tenantPersonalId = idHits.find((hit) => {
    if (partyRoleBefore(text, hit.index) === 'signatory') return false;
    return partyRoleBefore(text, hit.index) === 'tenant' && isPersonalIdLabelNear(text, hit.index);
  });
  const signatoryPersonalId = idHits.find(
    (hit) => partyRoleBefore(text, hit.index) === 'signatory' || isPersonalIdLabelNear(text, hit.index),
  );
  const hpHits = allMatches(
    text,
    /(?:ח\.?\s*[פףם]\.?|ח\.ם\.?|חברה\s*פרטית|company\s*(?:no\.?|number)|ע\.?\s*מ\.?|ה\.ם\.?)\s*[:：\-]?\s*(\d{8,9})/gi,
  );
  const tenantHpHit = hpHits.find((hit) => {
    if (partyRoleBefore(text, hit.index) === 'landlord' || partyRoleBefore(text, hit.index) === 'signatory') {
      return false;
    }
    if (tenantBlock.lineIndex >= 0 && hit.index - tenantBlock.lineIndex > 220) return false;
    return (
      partyRoleBefore(text, hit.index) === 'tenant' ||
      (tenantBlock.lineIndex >= 0 &&
        isCompanyIdLabelNear(text, hit.index) &&
        hit.index > tenantBlock.lineIndex)
    );
  });
  const looksLikePhone = (value: string) => {
    const digits = value.replace(/\D/g, '');
    const local = digits.startsWith('972') ? `0${digits.slice(3)}` : digits;
    return /^0\d{8,9}$/.test(local);
  };
  const phoneHits = [
    ...allMatches(text, /(?:טלפון(?:\s*השוכר)?|נייד|phone|mobile)\s*[:：\-]?\s*([+\d][\d\-/\s]{7,16})/gi),
    ...allMatches(text, /(?:^|\n)\s*טל\s*[:：]\s*([0][\d\-/\s]{8,12})/gi),
  ];
  const tenantPhones = phoneHits
    .map((hit) => ({ ...hit, value: hit.value.replace(/\s+/g, '') }))
    .filter((hit) => {
      const role = partyRoleBefore(text, hit.index);
      if (role === 'landlord') return false;
      if (role === 'signatory') return false;
      if (role === 'unknown' && /טל\s*[:：]/i.test(hit.full) && tenantBlock.lineIndex >= 0 && hit.index > tenantBlock.lineIndex + 400) {
        return false;
      }
      return looksLikePhone(hit.value);
    });
  const phoneHit = tenantPhones.find((hit) => partyRoleBefore(text, hit.index) === 'tenant') ?? tenantPhones[0] ?? null;
  const extraPhone = tenantPhones.find((hit) => hit.value !== phoneHit?.value)?.value;
  const emailHits = allMatches(text, /(?:דוא["״']ל|email|e-mail)\s*[:：\-]?\s*([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi);
  const emailHit =
    emailHits.find((hit) => partyRoleBefore(text, hit.index) === 'tenant') ??
    emailHits.find((hit) => partyRoleBefore(text, hit.index) !== 'landlord') ??
    null;
  const addressHit = firstMatch(text, [
    /(?:כתובת(?:\s*השוכר|\s*למשלוח(?:\s*דואר)?)|address)\s*[:：\-]\s*([^\n]{4,80})/i,
  ]);
  const contactHit = firstMatch(text, [/(?:איש\s*קשר(?:\s*השוכר)?|contact(?:\s*person)?)\s*[:：\-]\s*([^\n]{2,80})/i]);
  const businessAddressHit = firstMatch(text, [
    /(?:כתובת\s*עסקית|כתובת\s*העסק)\s*[:：\-]\s*([^\n]{4,80})/i,
  ]);
  const tenantSignatoryHit = firstMatch(text, [
    /(?:ע"י|ע״י)\s*מורש[הי][^\n]{0,40}\n\s*([^\n]{2,60})/i,
    /(?:מורשה\s*חתימה(?:\s*השוכר)?|authorized\s*signatory)\s*[:：\-]\s*([^\n]{2,80})/i,
  ]);
  const blockName = tenantBlock.name ? cleanPartyName(tenantBlock.name) : '';
  const signatoryName = tenantSignatoryHit ? cleanPartyName(tenantSignatoryHit.value) : undefined;
  const contactName = contactHit ? cleanPartyName(contactHit.value) : undefined;
  let regexName = tenantHit ? cleanPartyName(tenantHit.value) : undefined;
  if (regexName && contactName && regexName === contactName) regexName = undefined;
  if (regexName && signatoryName && regexName === signatoryName) regexName = undefined;
  if (!regexName && blockName && /בע["״'׳]?מ|ltd/i.test(blockName)) regexName = undefined;
  const resolved = resolveTenantDisplayName({
    blockName: blockName || undefined,
    companyName: companyHit?.value
      ? cleanPartyName(companyHit.value)
      : blockName && /בע["״'׳]?מ|ltd/i.test(blockName)
        ? blockName
        : undefined,
    regexName,
    signatoryName,
  });
  const blockHp = blockName ? stripCompanyNumberFromName(blockName).companyNumber : undefined;
  return {
    display_name: resolved.display_name,
    company_name: resolved.company_name ? cleanPartyName(resolved.company_name) : undefined,
    company_number: tenantBlock.companyNumber ?? blockHp ?? tenantHpHit?.value,
    id_number:
      resolved.company_name || (blockName && /בע["״'׳]?מ|בעמ|ltd/i.test(blockName))
        ? undefined
        : tenantPersonalId?.value,
    phone: phoneHit?.value,
    extra_phone: extraPhone && extraPhone !== phoneHit?.value ? extraPhone : undefined,
    email: emailHit?.value.toLowerCase(),
    address: addressHit?.value,
    business_address: businessAddressHit?.value,
    contact_name: contactHit ? cleanPartyName(contactHit.value) : undefined,
    signatory_name: signatoryName,
    signatory_id_number: signatoryPersonalId?.value && signatoryPersonalId !== tenantPersonalId ? signatoryPersonalId.value : undefined,
  };
}

export function parseLeaseTextToExtraction(input: {
  fileName: string;
  text: string;
  pageCount: number;
}): AiLeaseExtraction {
  const text = normalizeLeaseText(input.text);
  const tenantHint = enrichTenantHint(text, extractTenantHint(text));

  const includeVat = boolFromLeaseText(
    text,
    [
      /(כולל\s*מע["״'׳]?י{0,2}מ|VAT\s*included)/i,
    ],
    [
      /(לא\s*כולל\s*מע["״'׳]?י{0,2}מ|לפני\s*מע["״'׳]?י{0,2}מ|excluding\s*VAT|plus\s*VAT|plus\s*VAT\s*extra|\+\s*VAT)/i,
      /(?:יצורף|בתוספת|\+)\s*מע["״'׳]?י{0,2}מ/i,
    ],
  );
  const vatRateHit = firstMatch(text, [
    /(?:מע["״'׳]?י{0,2}מ|VAT)\s*[:：\-]?\s*(\d{1,2}(?:\.\d+)?)\s*%/i,
    /(?:מע["״'׳]?י{0,2}מ|VAT)[^\n]{0,28}בשיעור\s*(\d{1,2}(?:\.\d+)?)\s*%/i,
  ]);
  const vatRateNum = vatRateHit ? Number(vatRateHit.value) : null;
  const vatRate =
    vatRateNum != null && Number.isFinite(vatRateNum)
      ? vatRateNum > 1
        ? vatRateNum / 100
        : vatRateNum
      : null;

  const commencement = pickLeaseStartDate(text);
  const endPick = pickLeaseEndDate(text);
  const signaturePick = pickSignatureDate(text);
  const fileDateHint = pickDateFromFileName(input.fileName);
  const vatInclusion = extractVatInclusion(text);
  const fields: AiLeaseExtractionFields = {
    start_date:
      commencement.iso != null
        ? {
            value: commencement.iso,
            source_page: pageAt(text, commencement.index),
            confidence: commencement.confidence,
            source_snippet: snippet(text, Math.max(0, commencement.index)),
            ...(commencement.derived ? { value_kind: 'inferred' as const } : {}),
          }
        : dateField(text, [
            new RegExp(
              String.raw`(?:תחילת(?:\s*ה?שכירות|\s*החוזה)?|תחילה|start\s*date|commencement)\s*[:：\-]?\s*${DATE_TOKEN}`,
              'i',
            ),
            new RegExp(String.raw`(?:מיום|החל מ(?:יום)?|החל מ-|from)\s*${DATE_TOKEN}`, 'i'),
          ]),
    end_date:
      endPick.iso != null
        ? {
            value: endPick.iso,
            source_page: pageAt(text, endPick.index),
            confidence: endPick.confidence,
            source_snippet: snippet(text, Math.max(0, endPick.index)),
          }
        : dateField(text, [
            new RegExp(
              String.raw`(?:סיום(?:\s*ה?שכירות|\s*החוזה)?|סיום|end\s*date|expiry|expiration)\s*[:：\-]?\s*${DATE_TOKEN}`,
              'i',
            ),
            new RegExp(String.raw`(?:ועד(?:\s*יום)?|עד(?:\s*יום)?|until)\s*${DATE_TOKEN}`, 'i'),
          ]),
    signature_date:
      signaturePick.iso != null
        ? {
            value: signaturePick.iso,
            source_page: pageAt(text, signaturePick.index),
            confidence: signaturePick.confidence,
          }
        : dateField(text, [
            new RegExp(String.raw`תאריך\s*חתימה\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
            new RegExp(String.raw`(?:נחתם\s*ב(?:יום)?|signed\s*on)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
            new RegExp(String.raw`(?:נחתם|נערך)\s+(?:ביום|ב-)\s*${DATE_TOKEN}`, 'i'),
          ]),
    monthly_rent: moneyField(
      text,
      [
        /(?:דמי\s*ה?שכירות(?:\s*ה?חודשי(?:ים|ת))?|שכירות\s*חודשית|שכ["״']ד|monthly\s*rent)\s*(?:הינם|הם|בסך|של)?\s*[:：\-]?\s*₪?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{2,8}(?:\.\d+)?)/i,
        /(?:^|\n)\s*(?:דמי\s*שכירות|monthly\s*rent)\s*\|\s*₪?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{3,8}(?:\.\d+)?)/i,
        /(?:דמי\s*ה?שכירות(?:\s*ה?חודשי(?:ים|ת))?|שכ["״']ד)[^\n]{0,48}?([\d]{1,3}(?:[,\s]\d{3})+|\d{3,8})\s*(?:₪|ש["״']ח)?/i,
      ],
      0.72,
      [/(?:דמי\s*ה?שכירות|שכ["״']ד|monthly\s*rent)/i],
    ),
    deposit: moneyField(
      text,
      [/(?:פיקדון|deposit)\s*[:：\-]?\s*₪?\s*([\d,.\s]+)/i],
      0.7,
      [/(?:פיקדון|deposit)/i],
    ),
    include_vat: includeVat,
    vat_rate: {
      value: vatRate != null && vatRate >= 0 && vatRate <= 1 ? vatRate : null,
      source_page: vatRateHit ? pageAt(text, vatRateHit.index) : 1,
      confidence: vatRate != null ? 0.7 : 0.15,
      source_snippet: vatRateHit ? snippet(text, vatRateHit.index) : undefined,
    },
    monthly_rent_includes_vat: includeVat,
    indexation: extractIndexation(text),
    renewal_options: textField(text, [
      /(?:אופצי(?:ה|ית)\s*הארכה|תקופת\s*אופציה|renewal\s*option|option\s*to\s*extend)\s*[:：\-]?\s*([^\n]{2,160})/i,
      /(?:זכות\s*הארכה|אופציה\s*ל(?:הארכ|חידוש)|הארכ(?:ה|ת)\s*החוזה)\s*[:：\-]?\s*([^\n]{2,160})/i,
    ]),
    notice_period_days: extractNoticeDays(text),
    special_terms: textField(text, [/(?:תנאים\s*מיוחדים|special\s*terms)\s*[:：\-]\s*([^\n]{3,200})/i]),
    management_fee: moneyField(
      text,
      [/(?:דמי\s*ניהול|management\s*fee)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i],
      0.68,
      [/(?:דמי\s*ניהול|management\s*fee)/i],
    ),
    guarantee_amount: moneyField(
      text,
      [
        /(?:ערבות\s*בנקאית|סכום\s*הערבות|ערבות\s*כלכלית|ערבות|בטוחה|bank\s*guarantee|guarantee(?:\s*amount)?)\s*[:：\-]?\s*₪?\s*([\d,.\s]+)/i,
        /(?:ערבות|בטוחה)[^\n]{0,40}?בסך\s*של\s*₪?\s*([\d,.\s]+)/i,
      ],
      0.66,
      [/(?:ערבות\s*בנקאית|סכום\s*הערבות|bank\s*guarantee)/i],
    ),
    extra_payments: moneyField(
      text,
      [/(?:תשלומים\s*נוספים|ועד\s*בית|additional\s*payments?)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i],
      0.58,
    ),
    arnona: moneyField(text, [/(?:ארנונה|arnona)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i], 0.6),
    rent_per_sqm: moneyField(
      text,
      [/(?:מחיר\s*למ["״']ר|למ["״']ר|per\s*(?:sqm|m(?:²|2)?))\s*[:：\-]?\s*₪?\s*([\d,.]+)/i],
      0.6,
    ),
    rent_schedule: extractRentSchedule(text),
    addenda_notes: extractAddenda(text),
    property_address: textField(text, [
      /(?:כתובת\s*(?:הנכס|המושכר)|property\s*address|premises)\s*[:：\-]\s*([^\n]{4,100})/i,
      /(?:הנכס|המושכר)\s*(?:ברחוב|בכתובת|נמצא ב)\s*([^\n]{4,100})/i,
      /(?:ברחוב|רחוב|ברח['׳]?)\s+([^\n]{3,80})/i,
    ]),
    unit_number: textField(text, [
      /(?:מספר\s*יחידה|יחידה(?:\s*מספר)?|דירה(?:\s*מספר)?|unit(?:\s*(?:no\.?|number))?)\s*[:：\-]?\s*([A-Za-z0-9\-\/]{1,12})/i,
      /(?:^|[\s,])unit\s+([A-Za-z0-9\-\/]{1,12})/i,
      /(?:^|\n)\s*(?:יחידה|unit)\s*\|\s*([A-Za-z0-9\-\/]{1,12})/i,
      /(?:משרד|דירה)\s+(?:מס['׳]?\s*)?([A-Za-z0-9\-\/]{1,12})/i,
    ]),
    floor: numberField(text, [/(?:בקומה|קומה|floor)\s*[:：\-]?\s*(-?\d{1,3})/i]),
    net_area_sqm: numberField(text, [
      /(?:שטח\s*נטו|net\s*area)\s*[:：\-]?\s*([\d.]+)\s*(?:מ["״']ר|sqm|m)?/i,
      /(?:^|\n)\s*(?:שטח\s*נטו|net\s*area)\s*\|\s*([\d.]+)/i,
    ]),
    gross_area_sqm: numberField(text, [
      /(?:שטח\s*ברוטו|gross\s*area)\s*[:：\-]?\s*([\d.]+)\s*(?:מ["״']ר|sqm|m)?/i,
      /(?:שטח(?:\s*המושכר)?|שטח\s*של)\s*[:：\-]?\s*(?:כ-?)?([\d.]+)\s*(?:מ["״']ר|sqm)/i,
    ]),
    shared_area_sqm: numberField(text, [/(?:שטחים?\s*משותפים|common\s*area)\s*[:：\-]?\s*([\d.]+)/i]),
    lease_purpose: textField(text, [
      /(?:מטרת\s*(?:השכירות|השימוש)|purpose|use\s*of\s*premises)\s*[:：\-]\s*([^\n]{3,80})/i,
      /מטרת\s*(?:ה)?שכירות\s*היא\s*([^\n(]{3,60})/i,
      /(?:ישמש|מיועד)\s+(?:ל|למטרת)\s*([^\n.]{3,60})/i,
    ]),
    payment_terms: textField(text, [
      /(?:מועד(?:י)?\s*תשלום|תנאי\s*תשלום|payment\s*(?:terms|date))\s*[:：\-]\s*([^\n]{3,120})/i,
      /(?:ישולמו|ישולם)\s+([^\n]{3,80})/i,
    ]),
    landlord_name: (() => {
      const opening = extractLandlordOpeningBlock(text);
      if (opening.name) {
        return {
          value: cleanPartyName(opening.name),
          source_page: 1,
          confidence: 0.68,
        };
      }
      const named = textField(text, [
        /(?:^|\n)\s*(?:המשכיר|landlord)\s*[:：\-]\s*([^\n]{2,80})/i,
        /(?:המשכיר)\s*(?:הינו|הוא|הינה)\s+([^\n]{2,80})/i,
        /בין\s*[:：]?\s*([^\n]{2,80}?),\s*(?:ח\.פ\.[^\n]{0,20})?המשכיר/i,
      ]);
      return named.value ? { ...named, value: cleanPartyName(named.value) } : named;
    })(),
    guarantor_name: textField(text, [
      /(?:^|\n)\s*(?:הערב|ערבים|guarantor)\s*[:：\-]\s*([^\n]{2,80})/i,
      /(?:ערב)\s*[:：\-]\s*([^\n]{2,80})/i,
    ]),
    signatory_name: textField(text, [
      /(?:מורשה\s*חתימה|authorized\s*signatory)\s*[:：\-]\s*([^\n]{2,80})/i,
    ]),
    handover_date: dateField(text, [
      new RegExp(String.raw`(?:מועד\s*מסירה|מסירת\s*(?:הנכס|המושכר)|handover)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    rent_area_sqm: numberField(text, [
      /(?:שטח\s*לחישוב(?:\s*דמי\s*שכירות)?|שטח\s*לחיוב)\s*[:：\-]?\s*([\d.]+)/i,
    ]),
    parking_notes: textField(text, [/(?:חני(?:ה|ות)|parking)\s*[:：\-]\s*([^\n]{2,120})/i]),
    storage_notes: textField(text, [/(?:מחסן|storage)\s*[:：\-]\s*([^\n]{2,120})/i]),
    insurance_notes: textField(text, [
      /(?:ביטוח|insurance)\s*[:：\-]\s*([^\n]{2,140})/i,
      /(ביטוח\s*צד\s*שלישי[^\n]{0,80})/i,
    ]),
    insurance_expiry: dateField(text, [
      new RegExp(String.raw`(?:תוקף\s*(?:ה)?פוליס(?:ה|ות)|ביטוח[^\n]{0,24}עד)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    guarantee_expiry: dateField(text, [
      new RegExp(String.raw`(?:תוקף\s*(?:ה)?ערבות|ערבות[^\n]{0,80}(?:בתוקף\s*)?עד(?:\s*יום)?)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    promissory_note: moneyField(text, [/(?:שטר\s*חוב)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i], 0.64, [/(?:שטר\s*חוב)/i]),
    late_interest: textField(text, [/(?:ריבית\s*פיגורים|פיצוי(?:ים)?\s*מוסכמ(?:ים)?)\s*[:：\-]?\s*([^\n]{2,120})/i]),
    utilities_notes: textField(text, [/(?:חשמל|מים|הוצאות\s*נוספות)\s*[:：\-]\s*([^\n]{2,120})/i]),
    landlord_company_number: (() => {
      const opening = extractLandlordOpeningBlock(text);
      if (opening.companyNumber) {
        return { value: opening.companyNumber, source_page: 1, confidence: 0.65 };
      }
      return textField(text, [
        /(?:המשכיר)[^\n]{0,80}?(?:ח\.פ\.|ח\.ם\.|ה\.ם\.)\s*[:：\-]?\s*(\d{8,9})/i,
        /בין[^\n]{0,90}?(?:ח\.פ\.|ח\.ם\.)\s*[:：\-]?\s*(\d{8,9})[^\n]{0,40}?המשכיר/i,
      ]);
    })(),
    annual_rent: moneyField(
      text,
      [/(?:דמי\s*שכירות\s*שנתיים|שכירות\s*שנתית|annual\s*rent)\s*[:：\-]?\s*₪?\s*([\d,.\s]+)/i],
      0.68,
      [/(?:דמי\s*שכירות\s*שנתיים|שכירות\s*שנתית|annual\s*rent)/i],
    ),
    property_city: textField(text, [/(?:עיר(?:\s*הנכס)?|city)\s*[:：\-]\s*([^\n]{2,40})/i]),
    building_name: textField(text, [/(?:בניין|בנין|building)\s*[:：\-]?\s*([^\n]{1,40})/i]),
    landlord_phone: textField(text, [
      /(?:המשכיר)[^\n]{0,90}?(?:טלפון|נייד|phone)\s*[:：\-]?\s*([+\d][\d\-/\s]{7,16})/i,
      /(?:טלפון\s*המשכיר)\s*[:：\-]?\s*([+\d][\d\-/\s]{7,16})/i,
    ]),
    landlord_email: textField(text, [
      /(?:המשכיר)[^\n]{0,90}?(?:דוא["״']ל|email)\s*[:：\-]?\s*([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i,
      /(?:דוא["״']ל\s*המשכיר)\s*[:：\-]?\s*([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i,
    ]),
    landlord_address: textField(text, [
      /(?:כתובת\s*המשכיר|landlord\s*address)\s*[:：\-]\s*([^\n]{4,80})/i,
    ]),
    payment_day: numberField(text, [
      /(?:יום\s*התשלום|ישולמו\s*ב(?:יום)?|תשלום\s*ב(?:יום)?)\s*[:：\-]?\s*(\d{1,2})/i,
      /(?:ב-?|ביום\s*)(\d{1,2})\s*(?:לכל\s*חודש|בחודש)/i,
    ]),
    payment_frequency: textField(text, [
      /(?:תדירות\s*תשלום|תשלום)\s*[:：\-]?\s*(חודשי|דו[- ]?חודשי|רבעוני|שנתי)/i,
    ]),
    grace_period: textField(text, [/(?:תקופת\s*גרייס|גרייס|grace(?:\s*period)?)\s*[:：\-]?\s*([^\n]{2,80})/i]),
    personal_guarantee: textField(text, [/(?:ערבות\s*אישית)\s*[:：\-]?\s*([^\n]{2,120})/i]),
    option_conditions: textField(text, [
      /(?:תנאי(?:ם)?\s*(?:ל)?מימוש\s*(?:ה)?אופציה|מימוש\s*אופציה)\s*[:：\-]?\s*([^\n]{3,160})/i,
    ]),
    early_exit_terms: textField(text, [
      /(?:יציאה\s*מוקדמת|סיום\s*מוקדם|early\s*termination)\s*[:：\-]?\s*([^\n]{3,160})/i,
    ]),
    maintenance_terms: textField(text, [
      /(?:תחזוקה(?:\s*ותיקונים)?|תיקונים)\s*[:：\-]\s*([^\n]{3,160})/i,
    ]),
    annex_effective_date: dateField(text, [
      new RegExp(String.raw`(?:תחולת\s*(?:ה)?נספח|הנספח\s*ייכנס\s*לתוקף)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
      new RegExp(String.raw`(?:נספח[\s\S]{0,80})?תאריך\s*תחולה\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    option_notice_deadline: dateField(text, [
      new RegExp(String.raw`(?:מועד\s*אחרון\s*למימוש\s*(?:ה)?אופציה|הודעה\s*על\s*מימוש\s*אופציה\s*עד)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    renewal_deadline: dateField(text, [
      new RegExp(String.raw`(?:מועד\s*אחרון\s*לחידוש|חידוש\s*עד(?:\s*יום)?)\s*[:：\-]?\s*${DATE_TOKEN}`, 'i'),
    ]),
    lease_duration: textField(text, [
      /(?:משך\s*(?:תקופת\s*)?(?:השכירות|ההסכם)|תקופת\s*השכירות)\s*[:：\-]\s*([^\n]{2,80})/i,
      /(?:לתקופה\s*של)\s*([^\n.]{2,40})/i,
    ]),
    index_base: textField(text, [
      /(?:מדד\s*בסיס|מדד\s*הבסיס|base\s*index)\s*[:：\-]?\s*([^\n]{2,80})/i,
    ]),
    discounts: textField(text, [/(?:הנחה|הנחות|discount)\s*[:：\-]\s*([^\n]{2,120})/i]),
    special_payment_dates: textField(text, [
      /(?:מועדי\s*תשלום\s*מיוחדים|תשלום\s*מיוחד)\s*[:：\-]\s*([^\n]{2,120})/i,
    ]),
    guarantee_terms: textField(text, [
      /(?:תנאי(?:ם)?\s*(?:חידוש|שחרור)\s*(?:ה)?ערבות|שחרור\s*ערבות)\s*[:：\-]?\s*([^\n]{3,160})/i,
    ]),
    insurance_certificate_deadline: dateField(text, [
      new RegExp(
        String.raw`(?:מועד\s*(?:להמצאת|המצאת)\s*(?:אישור(?:י)?\s*ביטוח|פוליס(?:ה|ות))|אישור(?:י)?\s*ביטוח\s*עד)\s*[:：\-]?\s*${DATE_TOKEN}`,
        'i',
      ),
    ]),
    party_liability: textField(text, [/(?:אחריות\s*(?:הצדדים|השוכר|המשכיר))\s*[:：\-]\s*([^\n]{3,160})/i]),
    evacuation_terms: textField(text, [/(?:תנאי(?:ם)?\s*פינוי|פינוי\s*המושכר)\s*[:：\-]?\s*([^\n]{3,160})/i]),
    usage_restrictions: textField(text, [/(?:מגבלות\s*שימוש|הגבלת\s*שימוש)\s*[:：\-]?\s*([^\n]{3,160})/i]),
    tracking_obligations: textField(text, [
      /(?:התחייבויות\s*(?:למעקב|המחייבות\s*מעקב)|חובות\s*מעקב)\s*[:：\-]?\s*([^\n]{3,160})/i,
    ]),
    landlord_contact_name: textField(text, [
      /(?:איש\s*קשר\s*המשכיר|נציג\s*המשכיר)\s*[:：\-]\s*([^\n]{2,80})/i,
    ]),
    landlord_signatory_name: textField(text, [
      /(?:מורשה\s*חתימה\s*(?:של\s*)?המשכיר)\s*[:：\-]\s*([^\n]{2,80})/i,
    ]),
  };
  if (
    fields.monthly_rent?.value != null &&
    (fields.monthly_rent.value < 50 ||
      /למ["״']?ר/.test(fields.monthly_rent.source_snippet ?? '') ||
      (fields.monthly_rent.value < 500 && /למ["״']?ר/.test(fields.monthly_rent.source_snippet ?? text)))
  ) {
    fields.monthly_rent = { value: null, currency: 'ILS', source_page: 1, confidence: 0.15 };
  }
  const filled = fillMissingLeaseFields(text, fields);
  if (vatInclusion.value != null && filled.include_vat?.value == null) {
    filled.include_vat = {
      value: vatInclusion.value,
      source_page: vatInclusion.source_page,
      confidence: vatInclusion.confidence,
    };
    filled.monthly_rent_includes_vat = { ...filled.include_vat };
  }
  const vatDisplayLabel =
    vatInclusion.note ??
    (vatInclusion.value === true
      ? 'כולל מע״מ'
      : vatInclusion.value === false
        ? 'מע״מ בתוספת'
        : 'מע״מ — לא זוהה במסמך');
  if (vatInclusion.note?.includes('סתירה')) {
    filled.include_vat = {
      value: null,
      source_page: vatInclusion.source_page,
      confidence: vatInclusion.confidence,
    };
    filled.monthly_rent_includes_vat = { ...filled.include_vat };
  }
  filled.vat_display = {
    value: vatDisplayLabel,
    source_page: vatInclusion.source_page,
    confidence: vatInclusion.confidence,
    value_kind: vatInclusion.value == null ? 'inferred' : 'extracted',
  };
  const rentSqm = extractRentPerSqm(text);
  if (rentSqm?.value != null) filled.rent_per_sqm = rentSqm;
  const netArea = extractNetAreaSqm(text);
  if (netArea?.value != null) filled.net_area_sqm = netArea;
  if (filled.monthly_rent?.value == null && filled.rent_per_sqm?.value != null) {
    const area =
      filled.rent_area_sqm?.value ??
      filled.net_area_sqm?.value ??
      filled.gross_area_sqm?.value ??
      null;
    if (area != null && area > 0) {
      filled.monthly_rent = {
        value: roundMoney(filled.rent_per_sqm.value * area),
        currency: 'ILS',
        source_page: filled.rent_per_sqm.source_page,
        confidence: 0.48,
        value_kind: 'inferred',
        source_snippet: 'חושב ממחיר למ״ר והשטח שזוהו במסמך',
      };
    }
  }
  const escalation = extractRentEscalationNotes(text);
  const arnonaNote = extractArnonaIncludedNote(text);
  const utilityNote = extractUtilitiesNotes(text);
  const gushField = extractCadastralGush(text);
  if (gushField) filled.cadastral_gush = gushField;
  const plotsField = extractCadastralPlots(text);
  if (plotsField) filled.cadastral_plots = plotsField;
  if (filled.end_date?.value == null && filled.start_date?.value) {
    const term = pickLeaseTermYears(text);
    const inferredEnd = addYearsToIsoDate(String(filled.start_date.value), term.years ?? 0);
    if (term.years && inferredEnd) {
      filled.end_date = {
        value: inferredEnd,
        source_page: pageAt(text, term.index),
        confidence: 0.48,
        value_kind: 'inferred',
        source_snippet: `תקופה ${term.years} שנים מהתחלה — נדרש אימות מול המסמך`,
      };
    }
  }
  const sharedPctNum = text.match(/בתוספת\s*(\d{1,2})\s*%/i)?.[1];
  if (
    sharedPctNum &&
    filled.net_area_sqm?.value != null &&
    filled.shared_area_sqm?.value == null
  ) {
    const pct = Number(sharedPctNum);
    const net = Number(filled.net_area_sqm.value);
    if (pct > 0 && pct < 50 && Number.isFinite(net)) {
      filled.shared_area_percent = {
        value: pct,
        source_page: filled.net_area_sqm.source_page ?? 1,
        confidence: 0.7,
        value_kind: 'extracted',
        source_snippet: `${pct}% שטחים משותפים`,
      };
      filled.shared_area_sqm = {
        value: roundMoney((net * pct) / 100),
        source_page: filled.net_area_sqm.source_page ?? 1,
        confidence: 0.45,
        value_kind: 'inferred',
        source_snippet: `חושב מ-${pct}% שטחים משותפים — לא שטח מפורש במסמך`,
      };
    }
  }
  const scheduleParts = [filled.rent_schedule?.value, escalation, arnonaNote].filter(Boolean);
  if (scheduleParts.length) {
    filled.rent_schedule = {
      value: scheduleParts.join(' · ') || null,
      source_page: rentSqm?.source_page ?? 1,
      confidence: 0.62,
      source_snippet: rentSqm?.source_snippet,
    };
  }
  if (utilityNote && !filled.utilities_notes?.value) {
    filled.utilities_notes = {
      value: utilityNote,
      source_page: 1,
      confidence: 0.64,
    };
  }
  const buildingLine = filled.building_name?.value ? String(filled.building_name.value) : '';
  const resolvedAddr = resolveBestPropertyAddress(
    text,
    filled.property_address?.value != null ? String(filled.property_address.value) : null,
    buildingLine || null,
  );
  if (resolvedAddr.formatted) {
    filled.property_address = {
      value: resolvedAddr.formatted,
      source_page: filled.property_address?.source_page ?? 1,
      confidence: Math.max(0.64, filled.property_address?.confidence ?? 0.55),
    };
    if (resolvedAddr.city) {
      filled.property_city = {
        value: resolvedAddr.city,
        source_page: filled.property_address.source_page,
        confidence: 0.7,
      };
    }
    if (resolvedAddr.floor != null && filled.floor?.value == null) {
      filled.floor = {
        value: resolvedAddr.floor,
        source_page: filled.property_address.source_page,
        confidence: 0.66,
      };
    }
  } else {
    const city = extractPropertyCityFromAddress(filled.property_address?.value ?? null);
    if (city && !filled.property_city?.value) {
      filled.property_city = { value: city, source_page: filled.property_address?.source_page ?? 1, confidence: 0.55 };
    }
  }
  const jurisdiction = text.match(/מחוז\s*([א-ת][א-ת\s-]{2,18})/i)?.[1]?.trim();
  if (jurisdiction && !filled.special_terms?.value) {
    filled.special_terms = {
      value: `סמכות שיפוט: מחוז ${jurisdiction}`,
      source_page: pageAt(text, text.search(/מחוז/i)),
      confidence: 0.58,
    };
  }
  if (tenantHint.signatory_name && filled.signatory_name?.value) {
    const sig = String(filled.signatory_name.value).trim();
    if (sig === tenantHint.signatory_name.trim() || normalizePartyName(sig) === normalizePartyName(tenantHint.signatory_name)) {
      delete filled.signatory_name;
    }
  }
  if (
    (filled.monthly_rent?.value == null || filled.monthly_rent.value === 0) &&
    filled.rent_per_sqm?.value != null &&
    filled.net_area_sqm?.value != null
  ) {
    const perSqm = Number(filled.rent_per_sqm.value);
    const area = Number(filled.net_area_sqm.value);
    if (Number.isFinite(perSqm) && Number.isFinite(area) && perSqm > 0 && area > 0) {
      filled.monthly_rent = {
        value: roundMoney(perSqm * area),
        currency: 'ILS',
        source_page: filled.rent_per_sqm.source_page ?? filled.net_area_sqm.source_page ?? 1,
        confidence: Math.min(0.55, filled.rent_per_sqm.confidence, filled.net_area_sqm.confidence),
        value_kind: 'inferred',
        source_snippet: 'חישוב: מחיר למ״ר × שטח נטו — יש לאמת מול ניסוח דמי השכירות בחוזה',
      };
    }
  }

  if (filled.unit_number?.value != null) {
    const rawUnit = String(filled.unit_number.value);
    const residenceInTenantHeader = text.match(/דירה\s*(\d{1,4})/i);
    const tenantBlock = extractTenantPartyBlock(text);
    const aptIndex = residenceInTenantHeader?.index ?? -1;
    const aptContext = aptIndex >= 0 ? text.slice(Math.max(0, aptIndex - 40), aptIndex + 20) : '';
    if (
      residenceInTenantHeader?.[1] === rawUnit &&
      aptIndex >= 0 &&
      tenantBlock.lineIndex >= 0 &&
      aptIndex < tenantBlock.lineIndex + 280 &&
      !/(?:כתובת\s*(?:הנכס|המושכר)|הנכס|property\s*address|premises)/i.test(aptContext)
    ) {
      delete filled.unit_number;
    } else {
      const escaped = rawUnit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const hadUnitLabel = new RegExp(
        `(?:מספר\\s*יחידה|יחידה|משרד|דירה|unit)\\s*[:：]?\\s*${escaped}`,
        'i',
      ).test(text);
      const cleanUnit = sanitizeExtractedUnitNumber(rawUnit, {
        tenantPhone: tenantHint.phone,
        hadUnitLabel,
      });
      if (!cleanUnit) {
        delete filled.unit_number;
      } else if (cleanUnit !== filled.unit_number.value) {
        filled.unit_number = { ...filled.unit_number, value: cleanUnit };
      }
    }
  }

  const understood = applyLeaseSemanticUnderstanding(text, filled);

  const titleBase = input.fileName.replace(/\.[^.]+$/, '') || 'חוזה שהועלה';

  return {
    fixture_id: `local-${Date.now().toString(36)}`,
    synthetic: false,
    document_meta: {
      title: titleBase.slice(0, 120),
      language: detectLanguage(text),
      page_count: Math.max(1, input.pageCount),
      stand_in_file: '',
      upload_filename_date_hint: fileDateHint.iso ?? null,
    },
    tenant_hint: tenantHint,
    fields: understood,
  };
}
