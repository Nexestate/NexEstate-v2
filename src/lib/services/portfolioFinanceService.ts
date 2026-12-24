import { ledgerBalanceKnown } from '../finance/ledgerBalanceKnown';
import { requireSupabase, throwIfError } from './serviceHelpers';

export type PortfolioFinanceTotals = {
  propertyCount: number;
  debtDue: number;
  outstanding: number;
  openCharges: number;
  ledgerKnown: boolean;
};

export async function fetchPortfolioFinanceTotals(propertyIds: string[]): Promise<PortfolioFinanceTotals> {
  if (propertyIds.length === 0) {
    return { propertyCount: 0, debtDue: 0, outstanding: 0, openCharges: 0, ledgerKnown: false };
  }
  const client = requireSupabase();
  const [{ data, error }, charges, tenants] = await Promise.all([
    client
      .from('finance_property_balances')
      .select('property_id, debt_due, outstanding, open_charges')
      .in('property_id', propertyIds),
    client.from('finance_charge_balances').select('id', { count: 'exact', head: true }).in('property_id', propertyIds),
    client.from('tenants').select('id').in('property_id', propertyIds),
  ]);
  throwIfError(error);
  throwIfError(charges.error);
  throwIfError(tenants.error);
  const tenantIds = (tenants.data ?? []).map((row) => row.id);
  const receipts = tenantIds.length
    ? await client.from('finance_receipt_balances').select('id', { count: 'exact', head: true }).in('tenant_id', tenantIds)
    : { count: 0, error: null };
  throwIfError(receipts.error);
  const rows = data ?? [];
  const totals = rows.reduce<Omit<PortfolioFinanceTotals, 'ledgerKnown'>>(
    (acc, row) => ({
      propertyCount: acc.propertyCount + 1,
      debtDue: acc.debtDue + Number(row.debt_due ?? 0),
      outstanding: acc.outstanding + Number(row.outstanding ?? 0),
      openCharges: acc.openCharges + Number(row.open_charges ?? 0),
    }),
    { propertyCount: 0, debtDue: 0, outstanding: 0, openCharges: 0 },
  );
  return {
    ...totals,
    ledgerKnown: ledgerBalanceKnown({
      chargeCount: charges.count ?? 0,
      receiptCount: receipts.count ?? 0,
    }),
  };
}
