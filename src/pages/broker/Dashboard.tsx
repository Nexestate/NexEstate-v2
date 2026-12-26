import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { BROKER_NAV, getMobileNavVariant, getNavSectionsForRole } from '../../config/navigation';
import { useBrokerSidebarData } from '../../hooks/useBrokerSidebarData';
import { useAuth } from '../../contexts/AuthContext';
import { useEffect } from 'react';
import { isSupabaseConfigured } from '../../lib/supabase';
import { clearTenantMessagingMockStorage } from '../../lib/tenantMessagingCleanup';
import { useActivateDueFutureLeases } from '../../hooks/useActivateDueFutureLeases';

export function BrokerDashboard() {
  const { user } = useAuth();
  const futureLeaseActivation = useActivateDueFutureLeases();

  useEffect(() => {
    if (isSupabaseConfigured) {
      clearTenantMessagingMockStorage();
    }
  }, []);
  const { managedProperties, sharedProperties, loading } = useBrokerSidebarData();
  const sections = user ? getNavSectionsForRole(user.role) : BROKER_NAV;
  const mobileNav = user ? getMobileNavVariant(user.role) : 'broker';

  return (
    <>
      {futureLeaseActivation?.blockedReasonHe ? (
        <p className="bg-warning/15 px-4 py-2 text-center text-sm text-warning">
          {futureLeaseActivation.blockedReasonHe}
        </p>
      ) : null}
      {futureLeaseActivation?.activatedLeaseIds.length ? (
        <p className="bg-success/15 px-4 py-2 text-center text-sm text-success">
          הופעלו {futureLeaseActivation.activatedLeaseIds.length} חוזים עתידיים לפי שעון ישראל.
        </p>
      ) : null}
    <DashboardLayout
      sections={sections}
      managedProperties={managedProperties}
      managedPropertiesLoading={loading}
      sharedProperties={sharedProperties}
      mobileNav={mobileNav}
      notificationsPath="/broker/notifications"
    />
    </>
  );
}
