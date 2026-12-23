import type { AiLeaseExtractionFields } from './types';

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

export function extractParcelNotes(text: string): string | null {
  const gush = text.match(/גוש\s*[:：]?\s*(\d{3,6})/i)?.[1];
  const list = text.match(/חלק(?:ה|ות)\s*[:：]?\s*(\d{1,4}(?:\s*(?:,|ו[־\-]?)\s*\d{1,4})+)/i)?.[1];
  const plots = list
    ? (list.match(/\d{1,4}/g) ?? [])
    : [...text.matchAll(/חלק(?:ה|ות)\s*[:：]?\s*(\d{1,4})/gi)].map((m) => m[1]);
  if (!gush && plots.length === 0) return null;
  const plotPart = plots.length ? `חלקות ${plots.slice(0, 4).join(', ')}` : '';
  return [gush ? `גוש ${gush}` : '', plotPart].filter(Boolean).join(' · ');
}

export function extractJurisdiction(text: string): AiLeaseExtractionFields['special_terms'] {
  const hit = text.match(
    /(?:סמכות\s*שיפוט|בית\s*משפט\s*של|סעדים?\s*יידונו\s*ב)[^\n]{0,40}(מחוז\s*[^\n.,]{2,24}|ב[^\n.,]{2,30})/i,
  );
  if (!hit?.[1]) return { value: null, source_page: 1, confidence: 0.15 };
  return {
    value: hit[1].replace(/\s+/g, ' ').trim(),
    source_page: pageAt(text, hit.index ?? 0),
    confidence: 0.62,
  };
}

export function extractPropertyCityFromAddress(propertyAddress: string | null | undefined): string | null {
  if (!propertyAddress) return null;
  const hit = propertyAddress.match(/(?:,\s*|\s+ב)?([א-ת][א-ת\s"'-]{2,28})\s*$/);
  return hit?.[1]?.trim() ?? null;
}