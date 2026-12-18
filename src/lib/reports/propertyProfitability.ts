import { collectedPaymentsInPeriod } from '../reportPeriodFilter';
import { contractMonthlyIncome, overduePayments, sumPaymentAmounts } from '../brokerDashboardInsights';
import type { Lease, Payment, PropertyWithUnits } from '../../types/domain';

export type PropertyProfitabilityRow = {
  id: string;
  title: string;
  expectedMonthly: number;
  collected: number;
  overdue: number;
  occupancyPercent: number;
  variance: number;
  collectionPercent: number;
};

export function propertyProfitabilityRows(
  properties: PropertyWithUnits[],
  leases: Lease[],
  payments: Payment[],
  showIncludingVat: boolean,
): PropertyProfitabilityRow[] {
  return properties.map((property) => {
    const propertyLeases = leases.filter((lease) => lease.property_id === property.id);
    const propertyPayments = payments.filter((payment) => payment.property_id === property.id);
    const total = property.totalUnits ?? property.units?.length ?? 0;
    const occupied = property.occupiedUnits ?? 0;
    const expectedMonthly = contractMonthlyIncome(propertyLeases, showIncludingVat);
    const collected = sumPaymentAmounts(collectedPaymentsInPeriod(propertyPayments, null));
    return {
      id: property.id,
      title: property.title,
      expectedMonthly,
      collected,
      overdue: sumPaymentAmounts(overduePayments(propertyPayments)),
      occupancyPercent: total > 0 ? Math.round((occupied / total) * 100) : 0,
      variance: collected - expectedMonthly,
      collectionPercent: expectedMonthly > 0 ? Math.round((collected / expectedMonthly) * 100) : 0,
    };
  });
}
