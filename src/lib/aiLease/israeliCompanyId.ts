/** Israeli company / עוסק מורשה style 9-digit identifier checksum (not ת.ז.). */
export function isValidIsraeliCompanyId(raw: string | null | undefined): boolean {
  const id = (raw ?? '').replace(/\D/g, '');
  if (!/^\d{9}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    const digit = Number(id[i]);
    const weight = i % 2 === 0 ? 1 : 2;
    let weighted = digit * weight;
    if (weighted > 9) weighted -= 9;
    sum += weighted;
  }
  return sum % 10 === 0;
}

export function companyIdReviewHint(raw: string | null | undefined): string | null {
  const id = (raw ?? '').replace(/\D/g, '');
  if (!id) return null;
  if (id.length !== 9) return 'מספר ח.פ. אינו בן 9 ספרות — נדרשת בדיקה';
  if (!isValidIsraeliCompanyId(id)) return 'ספרת ביקורת של מספר ח.פ. אינה תואמת — נדרשת בדיקה מול המסמך';
  return null;
}