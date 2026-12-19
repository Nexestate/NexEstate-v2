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

export function documentTextLooksWeak(pages: string[]): boolean {
  if (pages.length === 0) return true;
  const weakPages = pages.filter((page) => pageTextLooksWeak(page)).length;
  return weakPages > 0;
}
