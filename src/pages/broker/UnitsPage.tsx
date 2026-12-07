import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ManagedUnitsSection } from '../../components/broker/ManagedUnitsSection';
import { PageLoader } from '../../components/ui/PageLoader';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';

/** Global units list — property-scoped URLs redirect into property workspace. */
export function UnitsPage() {
  useSetPageHeader('ניהול יחידות', 'כל היחידות בנכסים המורשים');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const propertyFilter = searchParams.get('property');

  useEffect(() => {
    if (!propertyFilter) return;
    const open = searchParams.get('open');
    const params = new URLSearchParams({ tab: 'units' });
    if (open) params.set('open', open);
    navigate(`/broker/properties/${propertyFilter}?${params.toString()}`, { replace: true });
  }, [propertyFilter, searchParams, navigate]);

  if (propertyFilter) {
    return <PageLoader />;
  }

  return <ManagedUnitsSection />;
}