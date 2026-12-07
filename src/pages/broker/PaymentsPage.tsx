import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { ManagedPaymentsSection } from '../../components/broker/ManagedPaymentsSection';

export function PaymentsPage() {
  useSetPageHeader('תשלומים', 'כל התשלומים בנכסים המורשים');
  return <ManagedPaymentsSection />;
}