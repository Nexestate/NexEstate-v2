import { Banknote, PiggyBank, Receipt } from 'lucide-react';
import { useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { fetchAccessiblePropertyIds } from '../../lib/services';
import { fetchPortfolioFinanceTotals } from '../../lib/services/portfolioFinanceService';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { formatCurrency } from '../../lib/utils';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';

export function PortfolioLedgerSummary() {
  const { user } = useAuth();
  const load = useCallback(async () => {
    if (!user?.id || isDemoMode()) return null;
    const propertyIds = await fetchAccessiblePropertyIds(user.id, user.role);
    return fetchPortfolioFinanceTotals(propertyIds);
  }, [user?.id, user?.role]);

  const { data, loading, error } = useAsyncData(load, [load]);
  if (isDemoMode() || loading || error || !data || data.propertyCount === 0) return null;

  const hasLedgerActivity = data.debtDue > 0 || data.outstanding > 0 || data.openCharges > 0;
  if (!hasLedgerActivity) {
    return (
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        יתרות הנהלת חשבונות נטענו מהמערכת. אין חיובים פתוחים או יתרות חוב בנכסים המורשים — תשלומי חוזה (`lease_payments`) מוצגים בטבלה למטה.
      </p>
    );
  }

  return (
    <StatCardGrid className="workspace-kpi-rail">
      <StatCard label="חוב לתשלום" value={formatCurrency(data.debtDue)} icon={Banknote} color="#d97706" />
      <StatCard label="יתרה פתוחה" value={formatCurrency(data.outstanding)} icon={PiggyBank} color="#2563eb" />
      <StatCard label="חיובים פתוחים" value={data.openCharges} icon={Receipt} color="#059669" />
    </StatCardGrid>
  );
}