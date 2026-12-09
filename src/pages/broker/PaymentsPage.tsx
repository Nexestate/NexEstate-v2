import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { ManagedPaymentsSection } from '../../components/broker/ManagedPaymentsSection';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';

export function PaymentsPage() {
  useSetPageHeader('תשלומים', 'תצוגה מרוכזת — מומלץ דרך נכס מנוהל', { showRentVat: true });
  return (
    <div className="space-y-4">
      <GlobalPortfolioBanner moduleLabel="תשלומים" globalPath="/broker/payments" />
      <ManagedPaymentsSection />
    </div>
  );
}