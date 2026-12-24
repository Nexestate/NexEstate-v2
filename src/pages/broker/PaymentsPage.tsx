import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { ManagedPaymentsSection } from '../../components/broker/ManagedPaymentsSection';
import { PortfolioLedgerSummary } from '../../components/finance/PortfolioLedgerSummary';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isDemoMode } from '../../lib/services/serviceHelpers';

export function PaymentsPage() {
  useSetPageHeader('תשלומים', undefined, { showRentVat: true });
  return (
    <div className="workspace-page-stack">
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — הסכומים במסך זה אינם נתוני פרודקשן.
        </p>
      ) : (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          תשלומי השכירות נטענים מהשרת. כתיבת כרטסת פיננסית נשארת כבויה עד אישור נפרד. יתרה חסרה אינה מוצגת כאפס.
        </p>
      )}
      <GlobalPortfolioBanner moduleLabel="תשלומים" globalPath="/broker/payments" />
      <PortfolioLedgerSummary />
      <ManagedPaymentsSection />
    </div>
  );
}