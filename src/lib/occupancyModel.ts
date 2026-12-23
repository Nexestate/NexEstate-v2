import { daysUntilDate } from './brokerDashboardInsights';
import type { Lease, PropertyUnit } from '../types/domain';

export type DerivedOccupancy =
  | 'vacant'
  | 'occupied_active_lease'
  | 'occupied_expired_open_lease'
  | 'occupied_without_lease'
  | 'future_lease'
  | 'status_conflict';

export type OccupancyException = {
  unitId: string;
  unitLabel: string;
  kind: DerivedOccupancy | 'dual_status_mismatch';
  detailHe: string;
};

function unitLabel(unit: Pick<PropertyUnit, 'unit_number' | 'unit_name'>): string {
  return unit.unit_name ? `${unit.unit_number} · ${unit.unit_name}` : unit.unit_number;
}

type OccupancyUnit = Pick<PropertyUnit, 'id' | 'unit_status' | 'tenant_id'> & {
  status?: string | null;
};

export function deriveUnitOccupancy(
  unit: OccupancyUnit,
  leases: Array<Pick<Lease, 'unit_id' | 'is_active' | 'start_date' | 'end_date'>>,
): DerivedOccupancy {
  const unitLeases = leases.filter((l) => l.unit_id === unit.id);
  const active = unitLeases.filter((l) => l.is_active);
  const future = unitLeases.filter((l) => daysUntilDate(l.start_date) > 0);
  const expiredOpen = active.filter((l) => daysUntilDate(l.end_date) < 0);
  const currentActive = active.filter((l) => daysUntilDate(l.end_date) >= 0 && daysUntilDate(l.start_date) <= 0);

  if (unit.unit_status && unit.status && unit.unit_status !== unit.status) {
    if (currentActive.length > 0) return 'occupied_active_lease';
    if (expiredOpen.length > 0) return 'occupied_expired_open_lease';
    return 'status_conflict';
  }
  if (currentActive.length > 0) return 'occupied_active_lease';
  if (expiredOpen.length > 0) return 'occupied_expired_open_lease';
  if (future.length > 0 && active.length === 0) return 'future_lease';
  if (unit.tenant_id || unit.unit_status === 'occupied') return 'occupied_without_lease';
  return 'vacant';
}

export function occupancyLabelHe(kind: DerivedOccupancy): string {
  if (kind === 'occupied_active_lease') return 'תפוסה לפי חוזה פעיל';
  if (kind === 'occupied_expired_open_lease') return 'חוזה פג שעדיין פתוח';
  if (kind === 'occupied_without_lease') return 'תפוסה בלי חוזה פעיל';
  if (kind === 'future_lease') return 'חוזה עתידי';
  if (kind === 'status_conflict') return 'סתירת סטטוס';
  return 'פנויה';
}

export function occupancyExceptions(
  units: Array<OccupancyUnit & Pick<PropertyUnit, 'unit_number' | 'unit_name'>>,
  leases: Array<Pick<Lease, 'unit_id' | 'is_active' | 'start_date' | 'end_date'>>,
): OccupancyException[] {
  const rows: OccupancyException[] = [];
  for (const unit of units) {
    if (unit.unit_status && unit.status && unit.unit_status !== unit.status) {
      rows.push({
        unitId: unit.id,
        unitLabel: unitLabel(unit),
        kind: 'dual_status_mismatch',
        detailHe: `סטטוס כפול לא תואם: status=${unit.status}, unit_status=${unit.unit_status}`,
      });
    }
    const derived = deriveUnitOccupancy(unit, leases);
    if (derived === 'occupied_expired_open_lease') {
      rows.push({
        unitId: unit.id,
        unitLabel: unitLabel(unit),
        kind: derived,
        detailHe: 'חוזה פעיל שתאריך הסיום שלו עבר — נדרשת החלטה עסקית, בלי סגירה אוטומטית.',
      });
    } else if (derived === 'occupied_without_lease') {
      rows.push({
        unitId: unit.id,
        unitLabel: unitLabel(unit),
        kind: derived,
        detailHe: 'היחידה מסומנת כתפוסה או משויכת לשוכר בלי חוזה פעיל.',
      });
    } else if (derived === 'status_conflict') {
      rows.push({
        unitId: unit.id,
        unitLabel: unitLabel(unit),
        kind: derived,
        detailHe: 'יש סתירה בין סטטוס היחידה לבין החוזים המשויכים.',
      });
    }
  }
  return rows;
}
