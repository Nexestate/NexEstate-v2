import { rentPercentChange } from '../aiLease/rentChange';
import type { Lease, PropertyUnit } from '../../types/domain';

export type UnitRentChangeRow = {
  unitId: string;
  previousRent: number;
  newRent: number;
  percentChange: number;
};

export type PortfolioRentInsights = {
  pairCount: number;
  averagePercentChange: number | null;
  weightedPercentChange: number | null;
  averagePerSqm: number | null;
  honestyHe: string;
};

function unitKey(lease: Lease): string | null {
  return lease.unit_id ?? null;
}

/** Sequential stored leases on the same unit. Does not invent annex versions. */
export function sequentialUnitRentChanges(leases: Lease[]): UnitRentChangeRow[] {
  const byUnit = new Map<string, Lease[]>();
  for (const lease of leases) {
    const key = unitKey(lease);
    if (!key) continue;
    const list = byUnit.get(key) ?? [];
    list.push(lease);
    byUnit.set(key, list);
  }

  const rows: UnitRentChangeRow[] = [];
  for (const [unitId, list] of byUnit) {
    const ordered = [...list].sort((a, b) => a.start_date.localeCompare(b.start_date));
    for (let i = 1; i < ordered.length; i += 1) {
      const previous = ordered[i - 1]!;
      const next = ordered[i]!;
      const percent = rentPercentChange(previous.monthly_rent, next.monthly_rent);
      if (percent == null) continue;
      rows.push({
        unitId,
        previousRent: previous.monthly_rent,
        newRent: next.monthly_rent,
        percentChange: percent,
      });
    }
  }
  return rows;
}

export function averageActiveRentPerSqm(leases: Lease[], units: PropertyUnit[]): number | null {
  const areaByUnit = new Map(units.map((unit) => [unit.id, unit.area_sqm]));
  let rentSum = 0;
  let areaSum = 0;
  for (const lease of leases.filter((row) => row.is_active)) {
    const area = lease.unit_id ? areaByUnit.get(lease.unit_id) : undefined;
    if (area == null || !Number.isFinite(area) || area <= 0) continue;
    if (!Number.isFinite(lease.monthly_rent) || lease.monthly_rent <= 0) continue;
    rentSum += lease.monthly_rent;
    areaSum += area;
  }
  if (areaSum <= 0) return null;
  return rentSum / areaSum;
}

export function buildPortfolioRentInsights(leases: Lease[], units: PropertyUnit[]): PortfolioRentInsights {
  const pairs = sequentialUnitRentChanges(leases);
  const averagePercentChange =
    pairs.length === 0 ? null : pairs.reduce((sum, row) => sum + row.percentChange, 0) / pairs.length;
  const weight = pairs.reduce((sum, row) => sum + row.previousRent, 0);
  const weightedPercentChange =
    pairs.length === 0 || weight === 0
      ? null
      : pairs.reduce((sum, row) => sum + row.percentChange * row.previousRent, 0) / weight;

  return {
    pairCount: pairs.length,
    averagePercentChange,
    weightedPercentChange,
    averagePerSqm: averageActiveRentPerSqm(leases, units),
    honestyHe:
      pairs.length === 0
        ? 'אין מספיק חוזים עוקבים לאותה יחידה כדי לחשב שינוי מחיר. לא מוצגת תחזית כהכנסה ודאית.'
        : 'השינוי מחושב מחוזים שמורים עוקבים באותה יחידה בלבד. זו אינה הכנסה שהתקבלה בפועל.',
  };
}
