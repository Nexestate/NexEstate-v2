import { repairOcrBusinessMarkers } from './entityNormalize';

/** Normalize OCR/legal lease text without inventing missing content. */
export function normalizeLeaseText(raw: string): string {
  return repairOcrBusinessMarkers(
    raw
    .replace(/\r/g, '')
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/[״”]/g, '"')
    .replace(/[׳’]/g, "'")
    .replace(/בעיימ|בע''מ|בע"מ|בע״מ/g, 'בע"מ')
    .replace(/מע'יימ|מע''מ|מע"מ|מע״מ/g, 'מע"מ')
    .replace(/שכ''ד|שכ"ד|שכ״ד/g, 'שכ"ד')
    .replace(/ח\.פ\.|ח״פ|ח"פ|ח\.ף\.|ח\.ף/g, 'ח.פ.')
    .replace(/ח\s*\.\s*פ\s*\.?/g, 'ח.פ.')
    .replace(/ת\.ז\.|ת״ז|ת"ז/g, 'ת.ז.')
    .replace(/ת\s*\.\s*ז\s*\.?/g, 'ת.ז.')
    .replace(/דמישכירות/g, 'דמי שכירות')
    .replace(/שכירותחודשית/g, 'שכירות חודשית')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n'),
  );
}

export function normalizePartyName(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/בע["״'׳]?מ|בעיימ|בעמ|ltd\.?|limited|llc|inc\.?/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_TOKENS = new Set([
  'בעמ',
  'חברת',
  'חברה',
  'בעמ',
  'the',
  'and',
  'של',
  'בע',
  'מר',
  'גב',
  'דר',
]);

export function significantNameTokens(value: string | null | undefined): string[] {
  return normalizePartyName(value)
    .split(' ')
    .filter((token) => token.length >= 3 && !STOP_TOKENS.has(token));
}
