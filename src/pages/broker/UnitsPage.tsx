import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { ManagedUnitsSection } from '../../components/broker/ManagedUnitsSection';
import { PageLoader } from '../../components/ui/PageLoader';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isDemoMode } from '../../lib/services/serviceHelpers';

/** Global units list — property-scoped URLs redirect into property workspace. */
export function UnitsPage() {
  useSetPageHeader('ניהול יחידות', undefined, { showRentVat: true });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const propertyFilter = searchParams.get('property');

  useEffect(() => {
    if (!propertyFilter) return;
    const open = searchParams.get('open');
    const params = new URLSearchParams({ tab: 'units' });
    if (open) params.set('open', open);
    const unitStatus = searchParams.get('unitStatus');
    if (unitStatus) params.set('unitStatus', unitStatus);
    navigate(`/broker/properties/${propertyFilter}?${params.toString()}`, { replace: true });
  }, [propertyFilter, searchParams, navigate]);

  if (propertyFilter) {
    return <PageLoader />;
  }

  return (
    <div className="workspace-page-stack">
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — היחידות במסך זה אינן נתוני פרודקשן.
        </p>
      ) : null}
      <GlobalPortfolioBanner moduleLabel="יחידות" globalPath="/broker/units" />
      <ManagedUnitsSection />
    </div>
  );
}