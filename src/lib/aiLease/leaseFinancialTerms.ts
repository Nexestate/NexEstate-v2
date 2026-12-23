import type { AiLeaseExtractionFields } from './types';

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

function snippet(text: string, index: number, length = 96): string {
  const start = Math.max(0, index - 24);
  return text.slice(start, start + length).replace(/\s+/g, ' ').trim();
}

export function extractRentPerSqm(text: string): AiLeaseExtractionFields['rent_per_sqm'] {
  const section = text.match(/(?:8\s*דמי\s*(?:ה)?שכירות|דמי\s*השפירות|דמי\s*השכירות)[\s\S]{0,900}/i);
  const haystack = section?.[0] ?? text;
  const offset = section?.index ?? 0;
  const hit =
    haystack.match(/(\d{1,3})\s*(?:₪|ש["״']ח)\s*למ["״']?ר/i) ??
    haystack.match(/יעמדו\s*על\s*(\d{1,3})\s*(?:₪|ש["״']ח)\s*למ/i) ??
    text.match(/(?:שנה\s*הראשונה|בשנה\s*הראשונה)[\s\S]{0,240}?(\d{1,3})\s*(?:₪|ש["״']ח)\s*למ["״']?ר/i) ??
    text.match(/(\d{1,3})\s*(?:₪|ש["״']ח)\s*למ["״']?ר[^\n]{0,40}(?:נטו|לחודש|לשנה)/i) ??
    text.match(/תעריף\s*(?:של\s*)?(\d{1,3})\s*(?:₪|ש["״']ח)?\s*למ["״']?ר/i);
  if (!hit) {
    return { value: null, currency: 'ILS', source_page: 1, confidence: 0.15 };
  }
  const index = offset + (hit.index ?? 0);
  const value = Number(hit[1]);
  return {
    value: Number.isFinite(value) ? value : null,
    currency: 'ILS',
    source_page: pageAt(text, index),
    confidence: Number.isFinite(value) ? 0.74 : 0.28,
    source_snippet: snippet(text, index),
  };
}

export function extractNetAreaSqm(text: string): AiLeaseExtractionFields['net_area_sqm'] {
  const hit =
    text.match(/[-–]\s*(\d{2,4})\s*מ["״']?ר\s*נטו/i) ??
    text.match(/(\d{2,4})\s*מ["״']?ר\s*נטו/i) ??
    text.match(/שטח\s*נטו\s*[:：\-]?\s*(\d{2,4})/i);
  if (!hit) return { value: null, source_page: 1, confidence: 0.15 };
  const index = hit.index ?? 0;
  const value = Number(hit[1]);
  return {
    value: Number.isFinite(value) ? value : null,
    source_page: pageAt(text, index),
    confidence: 0.72,
    source_snippet: snippet(text, index),
  };
}

export function extractSharedAreaPercentNotes(text: string): string | null {
  const hit =
    text.match(/(\d{1,2})\s*%\s*(?:מה)?שטחים\s*משותפים/i) ??
    text.match(/תוספת[^\n]{0,30}?(\d{1,2})\s*%[^\n]{0,40}?שטחים\s*משותפים/i) ??
    text.match(/בתוספת\s*(\d{1,2})\s*%/i) ??
    text.match(/של\s*(\d{1,2})\s*%[^\n]{0,30}שטחים\s*משותפים/i);
  return hit ? `${hit[1]}% שטחים משותפים` : null;
}

export function extractRentEscalationNotes(text: string): string | null {
  const parts: string[] = [];
  const annualBump = text.match(/(?:יועלו|תעלה|יעלו)[^\n]{0,60}?(\d)\s*₪\s*למ["״']?ר[^\n]{0,40}(?:שנה|לשנה|משנה)/i);
  if (annualBump) parts.push(`עלייה שנתית: ${annualBump[1]} ₪ למ"ר`);

  for (const m of text.matchAll(
    /(?:שנה\s*(?:ראשונה|שנייה|שלישית|רביעית|חמישית)|השנה\s*(?:הראשונה|השנייה|השלישית))[^\n]{0,100}?(\d{1,3})\s*₪\s*למ["״']?ר/gi,
  )) {
    parts.push(`${m[0].split(/\d/)[0]?.trim().slice(0, 24) ?? 'שנה'}: ${m[1]} ₪ למ"ר`);
  }

  const hits = [...text.matchAll(/(?:מיום|מהיום)\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})[\s\S]{0,80}?(\d{1,3})\s*₪\s*למ["״']?ר/gi)];
  for (const m of hits.slice(0, 4)) parts.push(`מ-${m[1]}: ${m[2]} ₪ למ"ר`);

  const cap = text.match(/על\s*סך\s*של\s*(\d{1,3})\s*₪\s*למ["״']?ר/i);
  if (cap) parts.push(`תקרת מחיר: ${cap[1]} ₪ למ"ר`);

  return parts.length ? parts.join(' · ') : null;
}

const VAT_ADDED =
  /(?:יצורף|בתוספת|\+)\s*מע["״'׳]?י{0,2}מ|מע["״'׳]?י{0,2}מ\s*בתוספת|(?:למ["״']?ר|לחודש)\s*\+\s*מע["״'׳]?י{0,2}מ/i;
const VAT_INCLUDED = /(?:כולל|כוללים|משולם\s*עם)\s*מע["״'׳]?י{0,2}מ/i;
const VAT_EXCLUDED = /(?:לא\s*כולל|לפני)\s*מע["״'׳]?י{0,2}מ/i;
const VAT_NOT_CHARGED = /מע["״'׳]?י{0,2}מ\s*לא\s*חל|פטור\s*ממע["״'׳]?י{0,2}מ/i;

function rentClauseWindow(text: string): { window: string; offset: number } {
  const rent = text.search(/דמי\s*ה?שכירות|שכירות\s*חודשית|monthly\s*rent/i);
  if (rent < 0) return { window: text, offset: 0 };
  return { window: text.slice(rent, rent + 900), offset: rent };
}

export function extractVatInclusion(
  text: string,
): { value: boolean | null; source_page: number; confidence: number; note?: string } {
  const { window, offset } = rentClauseWindow(text);
  const addedNear = window.match(VAT_ADDED);
  const includedNear = window.match(VAT_INCLUDED);
  if (addedNear && includedNear) {
    const addedAt = (addedNear.index ?? 0) + offset;
    const includedAt = (includedNear.index ?? 0) + offset;
    if (Math.abs(addedAt - includedAt) > 40) {
      return {
        value: addedAt < includedAt ? false : true,
        source_page: pageAt(text, Math.min(addedAt, includedAt)),
        confidence: 0.42,
        note: 'סתירת מע״מ — יש לאמת מול הסעיף',
      };
    }
  }
  if (addedNear) {
    return { value: false, source_page: pageAt(text, (addedNear.index ?? 0) + offset), confidence: 0.78, note: 'מע״מ בתוספת' };
  }
  if (includedNear) {
    return { value: true, source_page: pageAt(text, (includedNear.index ?? 0) + offset), confidence: 0.76, note: 'כולל מע״מ' };
  }

  const added = text.match(VAT_ADDED);
  const included = text.match(VAT_INCLUDED);
  const excluding = text.match(VAT_EXCLUDED);
  const notCharged = text.match(VAT_NOT_CHARGED);
  if (added && included) {
    return {
      value: null,
      source_page: pageAt(text, added.index ?? 0),
      confidence: 0.35,
      note: 'סתירת מע״מ — יש לאמת מול הסעיף',
    };
  }
  if (added) {
    return { value: false, source_page: pageAt(text, added.index ?? 0), confidence: 0.68, note: 'מע״מ בתוספת' };
  }
  if (included) {
    return { value: true, source_page: pageAt(text, included.index ?? 0), confidence: 0.66, note: 'כולל מע״מ' };
  }
  if (excluding) {
    return { value: false, source_page: pageAt(text, excluding.index ?? 0), confidence: 0.64 };
  }
  if (notCharged) {
    return { value: false, source_page: pageAt(text, notCharged.index ?? 0), confidence: 0.7, note: 'מע״מ לא חל' };
  }
  return { value: null, source_page: 1, confidence: 0.15 };
}

export function extractArnonaIncludedNote(text: string): string | null {
  if (/כולל[^\n]{0,40}ארנונה/i.test(text)) return 'ארנונה כלולה בדמי השכירות';
  if (/ארנונה[^\n]{0,24}על\s*חשבון\s*השוכר/i.test(text)) return 'ארנונה על חשבון השוכר';
  return null;
}

export function extractUtilitiesNotes(text: string): string | null {
  const parts: string[] = [];
  if (/חשמל[^\n]{0,40}צריכה/i.test(text) || /לפי\s*צריכה/i.test(text)) parts.push('חשמל לפי צריכה');
  if (/מים[^\n]{0,24}צריכה/i.test(text)) parts.push('מים לפי צריכה');
  if (/דמי\s*ניהול[^\n]{0,24}כלול/i.test(text)) parts.push('דמי ניהול כלולים');
  return parts.length ? parts.join(' · ') : null;
}