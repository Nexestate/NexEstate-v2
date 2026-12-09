import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useRealtimeNotifications } from '../../hooks/useRealtimeNotifications';
import { QuickAddProvider } from '../../contexts/QuickAddContext';
import { lazy, Suspense } from 'react';
import { EntityDetailProvider } from '../../contexts/EntityDetailContext';
import type { NavSection, PermissionLevel } from '../../types';
import { PageHeaderProvider } from '../../contexts/PageHeaderContext';
import { RentDisplayProvider } from '../../contexts/RentDisplayContext';
const LazyEntityDetailModal = lazy(() =>
  import('../broker/EntityDetailModal').then((m) => ({ default: m.EntityDetailModal })),
);
import { QuickAddModals } from '../broker/QuickAddModals';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { DemoModeBanner } from './DemoModeBanner';
import { Header } from './Header';
import { MobileBottomNav } from '../mobile/MobileBottomNav';
import { Sidebar, SidebarOverlay, MobileSidebarDrawer } from './Sidebar';

interface DashboardLayoutProps {
  sections: NavSection[];
  managedProperties?: import('../../lib/services/brokerStatsService').ManagedPropertySidebarItem[];
  managedPropertiesLoading?: boolean;
  sharedProperties?: Array<{ id: string; title: string; permissionLevel: PermissionLevel }>;
  mobileNav?: 'broker' | 'buyer' | 'admin' | 'partner';
  notificationsPath?: string;
  /** Show global «כולל מע״מ» toggle (broker managed rent). */
  showRentVatToggle?: boolean;
}

export function DashboardLayout({
  sections,
  managedProperties,
  sharedProperties,
  mobileNav = 'broker',
  notificationsPath,
  showRentVatToggle = false,
}: DashboardLayoutProps) {
  const bottomNav = mobileNav === 'partner' ? 'broker' : mobileNav;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  useRealtimeNotifications(user?.id);

  useEffect(() => {
    document.documentElement.classList.add('dashboard-shell');
    return () => document.documentElement.classList.remove('dashboard-shell');
  }, []);

  useEffect(() => {
    if (sidebarOpen) document.body.classList.add('mobile-menu-open');
    else document.body.classList.remove('mobile-menu-open');
    return () => document.body.classList.remove('mobile-menu-open');
  }, [sidebarOpen]);

  const header = (
    <Header
      onMenuClick={() => setSidebarOpen(true)}
      notificationsPath={notificationsPath}
      showRentVatToggle={showRentVatToggle}
      className="pb-0"
    />
  );

  const shell = (
    <QuickAddProvider>
      <PageHeaderProvider>
      <EntityDetailProvider userId={user?.id}>
        <div className="flex h-[100dvh] min-h-0 min-w-0 overflow-hidden bg-shell">
          <div className="hidden h-full shrink-0 shadow-2xl shadow-black/40 ring-1 ring-white/5 lg:block">
            <Sidebar
              sections={sections}
              managedProperties={managedProperties}
              sharedProperties={sharedProperties}
            />
          </div>

          <SidebarOverlay open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <MobileSidebarDrawer open={sidebarOpen} onClose={() => setSidebarOpen(false)}>
            <Sidebar
              sections={sections}
              managedProperties={managedProperties}
              sharedProperties={sharedProperties}
              onClose={() => setSidebarOpen(false)}
            />
          </MobileSidebarDrawer>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-2 sm:p-3 lg:pe-4 lg:ps-2 lg:pt-3 lg:pb-3">
            <div className="workspace-frame elevation-shell flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl lg:rounded-3xl">
              <div
                className="sticky top-0 z-40 shrink-0 border-b border-border/80 bg-workspace/95 px-4 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-workspace/85 sm:px-6 lg:px-8 lg:py-3"
                style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))' }}
              >
                {header}
              </div>

              <DemoModeBanner />

              <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="p-4 pb-28 sm:p-5 lg:px-8 lg:pb-10 lg:pt-5 xl:max-w-[1600px] xl:mx-auto">
                  <ErrorBoundary fallbackTitle="שגיאה בטעינת העמוד">
                    <Outlet />
                  </ErrorBoundary>
                </div>
              </main>

              <MobileBottomNav variant={bottomNav} />
            </div>
          </div>
        </div>
        <QuickAddModals />
        <Suspense fallback={null}>
          <LazyEntityDetailModal />
        </Suspense>
      </EntityDetailProvider>
      </PageHeaderProvider>
    </QuickAddProvider>
  );

  if (showRentVatToggle) {
    return <RentDisplayProvider userId={user?.id}>{shell}</RentDisplayProvider>;
  }
  return shell;
}
