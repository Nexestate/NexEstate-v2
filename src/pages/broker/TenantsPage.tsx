import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { PropertyTenantsSection } from '../../components/broker/PropertyTenantsSection';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isDemoMode } from '../../lib/services/serviceHelpers';

/** Global tenants list. Property-scoped URLs redirect to property detail. */
export function TenantsPage() {
  useSetPageHeader('ניהול שוכרים');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const propertyFilter = searchParams.get('property');
  const fromClient = searchParams.get('fromClient');

  useEffect(() => {
    if (!propertyFilter) {
      const list = searchParams.get('list');
      const attention = searchParams.get('attention');
      if (list === 'leases' || attention === 'renewal') {
        const q = attention === 'renewal' ? '?filter=renewal' : '';
        navigate(`/broker/leases${q}`, { replace: true });
      }
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('property');
    const legacyTab = next.get('tab');
    const legacyList = next.get('list');
    next.delete('tab');
    next.delete('list');
    if (legacyTab === 'leases' || legacyList === 'leases' || next.get('attention') === 'renewal') {
      next.set('tab', 'leases');
    } else {
      next.set('tab', 'tenants');
    }
    navigate(`/broker/properties/${propertyFilter}?${next.toString()}`, { replace: true });
  }, [propertyFilter, searchParams, navigate]);

  if (propertyFilter) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="workspace-page-stack">
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — השוכרים במסך זה אינם נתוני פרודקשן.
        </p>
      ) : null}
      {fromClient ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מעבר מלקוח לשוכר נעשה ידנית במסך זה. אין יצירת שוכר כפול ואין שינוי אוטומטי של שיוכים קיימים.
        </p>
      ) : null}
      <GlobalPortfolioBanner moduleLabel="שוכרים" globalPath="/broker/tenants" />
      <PropertyTenantsSection />
    </div>
  );
}
