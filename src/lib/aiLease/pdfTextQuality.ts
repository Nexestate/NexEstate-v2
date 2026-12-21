const LEASE_HINT =
  /שוכר|משכיר|שכירות|חוזה|הסכם|דמי\s*שכירות|ח\.?\s*פ|tenant|landlord|lease|rent/i;

export function hebrewLetterCount(text: string): number {
  return (text.match(/[\u0590-\u05FF]/g) ?? []).length;
}

export function pageTextLooksWeak(text: string): boolean {
  const compact = text.replace(/--- עמוד \d+ ---/g, '').replace(/\s+/g, '');
  if (compact.length < 40) return true;
  const hebrew = hebrewLetterCount(compact);
  const latin = (compact.match(/[A-Za-z]/g) ?? []).length;
  const digits = (compact.match(/\d/g) ?? []).length;
  if (hebrew + latin < 24) return true;
  if (hebrew < 12 && latin < 24) return true;
  const replacement = (compact.match(/\?{2,}|\|{2,}/g) ?? []).length;
  if (replacement > 0) return true;
  if (!LEASE_HINT.test(text) && compact.length < 280) return true;
  if (digits > compact.length * 0.7) return true;
  return false;
}

const LEASE_TERMS =
  /שוכר|משכיר|שכירות|מושכר|הסכם|חוזה|ח\.?\s*פ|ת\.?\s*ז|גוש|חלק[הות]|מ["״']ר|שטח|מע["״']?מ|ערבות|ביטוח|מדד|אופצי|תקופ|סעיף|tenant|landlord|lease|rent/gi;

/**
 * Comparable quality score for one page of OCR text (higher = more readable lease content).
 * Length alone rewards noise, so OCR garbage is penalised explicitly.
 */
export function pageTextQualityScore(text: string): number {
  const body = text.replace(/--- עמוד \d+ ---/g, '');
  const tokens = body.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0;
  let words = 0;
  let garbage = 0;
  for (const t of tokens) {
    if (/^[\u0590-\u05FF"״'׳.,:;()\-]{2,16}$/.test(t) && /[\u0590-\u05FF]{2}/.test(t)) words += 1;
    else if (/^[A-Za-z]{2,16}[.,:;]?$/.test(t) || /^[\d.,/\-:%₪]+$/.test(t)) words += 0.5;
    else garbage += 1;
  }
  const terms = (body.match(LEASE_TERMS) ?? []).length;
  return Math.round(words + terms * 4 - garbage * 1.5);
}

export function documentTextLooksWeak(pages: string[]): boolean {
  if (pages.length === 0) return true;
  const weakPages = pages.filter((page) => pageTextLooksWeak(page)).length;
  return weakPages > 0;
}
