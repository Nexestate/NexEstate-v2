import { Banknote, PiggyBank, Receipt } from 'lucide-react';
import { useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { LEDGER_UNKNOWN_BALANCE_HE } from '../../lib/finance/ledgerBalanceKnown';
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
  if (isDemoMode()) return null;
  if (loading) {
    return (
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        טוען יתרות הנהלת חשבונות מהמערכת…
      </p>
    );
  }
  if (error) {
    return (
      <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive" role="alert">
        לא ניתן לטעון יתרות כספיות כרגע. הנתונים בטבלה למטה לא השתנו.
      </p>
    );
  }
  if (!data || data.propertyCount === 0) {
    return (
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        אין נכסים מורשים לסיכום יתרות. זה אינו אומר שהיתרה היא אפס.
      </p>
    );
  }
  if (!data.ledgerKnown) {
    return (
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        {LEDGER_UNKNOWN_BALANCE_HE}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <StatCardGrid className="workspace-kpi-rail">
        <StatCard label="חוב לתשלום" value={formatCurrency(data.debtDue)} icon={Banknote} color="#d97706" />
        <StatCard label="יתרה פתוחה" value={formatCurrency(data.outstanding)} icon={PiggyBank} color="#2563eb" />
        <StatCard label="חיובים פתוחים" value={String(data.openCharges)} icon={Receipt} color="#059669" />
      </StatCardGrid>
      <p className="text-xs text-muted-foreground">
        הסכומים מגיעים מיתרות חיות. אפס כאן הוא יתרה ידועה, לא נתון חסר. תחזית אינה מוצגת כתשלום שהתקבל.
      </p>
    </div>
  );
}
