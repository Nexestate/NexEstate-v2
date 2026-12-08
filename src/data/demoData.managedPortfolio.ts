import type { PropertyWithUnits } from '../types/domain';

/** Second managed asset for QA — mixed unit statuses, smaller portfolio. */
export function buildDemoManagedPropertyMetal34(): PropertyWithUnits {
  const units: PropertyWithUnits['units'] = [
    { id: 'unit-prop-3-1', property_id: 'prop-3', unit_number: '1', area_sqm: 85, monthly_rent: 6200, unit_status: 'occupied', tenant_name: 'לוגיסטיקה בע"מ' },
    { id: 'unit-prop-3-2', property_id: 'prop-3', unit_number: '2', area_sqm: 72, monthly_rent: 5400, unit_status: 'occupied', tenant_name: 'פיננסים 360' },
    { id: 'unit-prop-3-3', property_id: 'prop-3', unit_number: '3', area_sqm: 60, monthly_rent: 4800, unit_status: 'occupied', tenant_name: 'דיגיטל מedia' },
    { id: 'unit-prop-3-4', property_id: 'prop-3', unit_number: '4', area_sqm: 55, monthly_rent: 4500, unit_status: 'reserved' },
    { id: 'unit-prop-3-5', property_id: 'prop-3', unit_number: '5', area_sqm: 50, monthly_rent: 4200, unit_status: 'available' },
    { id: 'unit-prop-3-6', property_id: 'prop-3', unit_number: '6', area_sqm: 48, monthly_rent: 4000, unit_status: 'available' },
    { id: 'unit-prop-3-7', property_id: 'prop-3', unit_number: '7', area_sqm: 45, monthly_rent: 3900, unit_status: 'maintenance' },
    { id: 'unit-prop-3-8', property_id: 'prop-3', unit_number: '8', area_sqm: 42, monthly_rent: 3700, unit_status: 'occupied', tenant_name: 'עו"ד כהן ושות' },
  ];
  const occupiedUnits = units.filter((u) => u.unit_status === 'occupied').length;
  const monthlyIncome = units
    .filter((u) => u.unit_status === 'occupied')
    .reduce((s, u) => s + (u.monthly_rent ?? 0), 0);

  return {
    id: 'prop-3',
    title: 'מתכת 34',
    address: 'רחוב מתכת 34',
    city: 'חולון',
    kind: 'office',
    status: 'for_rent',
    visibility: 'private',
    featured: false,
    area_sqm: 520,
    broker_id: 'demo-user-qa',
    created_at: '2025-03-01T10:00:00Z',
    units,
    totalUnits: units.length,
    occupiedUnits,
    monthlyIncome,
  };
}