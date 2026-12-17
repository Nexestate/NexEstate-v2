import type { PropertyUnit } from '../types/domain';
import { UNIT_STATUS_LABELS, type UnitStatus } from '../types/domain';
import { getOccupancyPercent } from './utils';

export type UnitStatusBreakdownRow = {
  status: UnitStatus;
  label: string;
  count: number;
};

export type AdminPropertyOccupancySummary = {
  totalUnits: number;
  occupiedUnits: number;
  occupancyPercent: number;
  vacantUnits: number;
  breakdown: UnitStatusBreakdownRow[];
};

export function summarizePropertyOccupancy(units: PropertyUnit[]): AdminPropertyOccupancySummary {
  const byStatus = new Map<UnitStatus, number>();
  for (const unit of units) {
    const key = unit.unit_status;
    byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
  }

  const occupiedUnits = byStatus.get('occupied') ?? 0;
  const totalUnits = units.length;

  const breakdown = (Object.keys(UNIT_STATUS_LABELS) as UnitStatus[])
    .map((status) => ({
      status,
      label: UNIT_STATUS_LABELS[status],
      count: byStatus.get(status) ?? 0,
    }))
    .filter((row) => row.count > 0);

  return {
    totalUnits,
    occupiedUnits,
    occupancyPercent: getOccupancyPercent(occupiedUnits, totalUnits),
    vacantUnits: Math.max(0, totalUnits - occupiedUnits),
    breakdown,
  };
}