import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { BROKER_NAV, getMobileNavVariant, getNavSectionsForRole } from '../../config/navigation';
import { useBrokerSidebarData } from '../../hooks/useBrokerSidebarData';
import { useAuth } from '../../contexts/AuthContext';
import { RentDisplayProvider } from '../../contexts/RentDisplayContext';
import { useEffect } from 'react';
import { isSupabaseConfigured } from '../../lib/supabase';
import { clearTenantMessagingMockStorage } from '../../lib/tenantMessagingCleanup';

export function BrokerDashboard() {
  const { user } = useAuth();

  useEffect(() => {
    if (isSupabaseConfigured) {
      clearTenantMessagingMockStorage();
    }
  }, []);
  const { managedProperties, sharedProperties, loading } = useBrokerSidebarData();
  const sections = user ? getNavSectionsForRole(user.role) : BROKER_NAV;
  const mobileNav = user ? getMobileNavVariant(user.role) : 'broker';

  return (
    <RentDisplayProvider userId={user?.id}>
      <DashboardLayout
        sections={sections}
        managedProperties={managedProperties}
        managedPropertiesLoading={loading}
        sharedProperties={sharedProperties}
        mobileNav={mobileNav}
        notificationsPath="/broker/notifications"
      />
    </RentDisplayProvider>
  );
}
