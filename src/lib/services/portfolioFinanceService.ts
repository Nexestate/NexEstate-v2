import { requireSupabase, throwIfError } from './serviceHelpers';

export type PortfolioFinanceTotals = {
  propertyCount: number;
  debtDue: number;
  outstanding: number;
  openCharges: number;
};

export async function fetchPortfolioFinanceTotals(propertyIds: string[]): Promise<PortfolioFinanceTotals> {
  if (propertyIds.length === 0) {
    return { propertyCount: 0, debtDue: 0, outstanding: 0, openCharges: 0 };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('finance_property_balances')
    .select('property_id, debt_due, outstanding, open_charges')
    .in('property_id', propertyIds);
  throwIfError(error);
  const rows = data ?? [];
  return rows.reduce<PortfolioFinanceTotals>(
    (acc, row) => ({
      propertyCount: acc.propertyCount + 1,
      debtDue: acc.debtDue + Number(row.debt_due ?? 0),
      outstanding: acc.outstanding + Number(row.outstanding ?? 0),
      openCharges: acc.openCharges + Number(row.open_charges ?? 0),
    }),
    { propertyCount: 0, debtDue: 0, outstanding: 0, openCharges: 0 },
  );
}