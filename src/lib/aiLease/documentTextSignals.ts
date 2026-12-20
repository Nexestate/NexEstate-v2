import { normalizeLeaseText } from './leaseTextNormalize';

/** Lexical presence of lease facts in raw OCR/PDF text — independent of parser output. */
export type LeaseTextSignals = {
  hebrewChars: number;
  compactLen: number;
  hasCompanyBlock: boolean;
  hasCompanyHp: boolean;
  hasTenantMarker: boolean;
  hasNetArea: boolean;
  hasRentPerSqm: boolean;
  hasGush: boolean;
  hasVatPhrase: boolean;
  hasStartDate: boolean;
  signalScore: number;
};

export function measureLeaseTextSignals(raw: string | null | undefined): LeaseTextSignals {
  const text = normalizeLeaseText(raw ?? '');
  const compact = text.replace(/--- עמוד \d+ ---/g, '').replace(/\s+/g, '');
  const hebrewChars = (compact.match(/[\u0590-\u05FF]/g) ?? []).length;
  const hasCompanyBlock = /ובין|לבין|מצד\s*שני/i.test(text) && /בע["״'׳]?מ/i.test(text);
  const hasCompanyHp = /(?:ח\.?\s*[פףם]\.?|ח\.ם\.?)\s*[:：]?\s*\d{8,9}/i.test(text);
  const hasTenantMarker = /השוכר|שם\s*השוכר|הצד\s*השוכר/i.test(text);
  const hasNetArea = /שטח\s*נטו|נטו\s*[:：]?\s*\d+/i.test(text);
  const hasRentPerSqm = /למ["״']?ר|למטר\s*רבוע/i.test(text) && /\d{1,3}(?:[.,]\d+)?\s*₪?/.test(text);
  const hasGush = /גוש\s*[:：]?\s*\d{4,6}/i.test(text);
  const hasVatPhrase = /מע["״'׳]?מ|VAT/i.test(text);
  const hasStartDate = /תחילת|החל\s*מ|מיום\s*\d{1,2}[./]\d{1,2}[./]\d{2,4}/i.test(text);

  let signalScore = 0;
  if (hebrewChars >= 24 && compact.length >= 80) signalScore += 2;
  if (hasCompanyBlock) signalScore += 2;
  if (hasCompanyHp) signalScore += 1;
  if (hasTenantMarker) signalScore += 1;
  if (hasNetArea) signalScore += 2;
  if (hasRentPerSqm) signalScore += 2;
  if (hasGush) signalScore += 1;
  if (hasVatPhrase) signalScore += 1;
  if (hasStartDate) signalScore += 1;

  return {
    hebrewChars,
    compactLen: compact.length,
    hasCompanyBlock,
    hasCompanyHp,
    hasTenantMarker,
    hasNetArea,
    hasRentPerSqm,
    hasGush,
    hasVatPhrase,
    hasStartDate,
    signalScore,
  };
}

/** Readable text with enough lease-like signals — parser gap more likely than OCR. */
export function textSuggestsParserGap(signals: LeaseTextSignals): boolean {
  return signals.signalScore >= 6 && signals.hebrewChars >= 40;
}