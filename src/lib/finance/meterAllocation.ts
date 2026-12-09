export type MeterAllocationMethod = 'percent_manual' | 'equal' | 'by_area';

export type UnitAllocationRow = {
  unitId: string;
  tenantId: string;
  leaseId: string | null;
  unitNumber: string;
  areaSqm: number | null;
  sharePercent: number;
};

export function computeMeterShares(
  method: MeterAllocationMethod,
  rows: Omit<UnitAllocationRow, 'sharePercent'>[],
  manualPercents?: Record<string, number>,
): UnitAllocationRow[] {
  if (rows.length === 0) return [];

  if (method === 'equal') {
    const each = Math.round((10000 / rows.length) as number) / 100;
    let allocated = 0;
    const out = rows.map((r, i) => {
      const pct = i === rows.length - 1 ? Math.round((100 - allocated) * 100) / 100 : each;
      allocated += pct;
      return { ...r, sharePercent: pct };
    });
    return out;
  }

  if (method === 'by_area') {
    const totalArea = rows.reduce((s, r) => s + (r.areaSqm ?? 0), 0);
    if (!(totalArea > 0)) throw new Error('נדרש שטח (מ״ר) ליחידות לחלוקה לפי שטח');
    let allocated = 0;
    return rows.map((r, i) => {
      if (i === rows.length - 1) {
        return { ...r, sharePercent: Math.round((100 - allocated) * 100) / 100 };
      }
      const pct = Math.round(((r.areaSqm ?? 0) / totalArea) * 10000) / 100;
      allocated += pct;
      return { ...r, sharePercent: pct };
    });
  }

  return rows.map((r) => ({
    ...r,
    sharePercent: manualPercents?.[r.unitId] ?? 0,
  }));
}

export function validateShareTotal(rows: UnitAllocationRow[]): string | null {
  const sum = Math.round(rows.reduce((s, r) => s + r.sharePercent, 0) * 100) / 100;
  if (Math.abs(sum - 100) > 0.02) return `סכום האחוזים ${sum}% — חייב להיות 100%`;
  if (rows.some((r) => !(r.sharePercent > 0))) return 'לכל יחידה נדרש אחוז חיובי';
  return null;
}