import { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from './components/ui/PageLoader';
import {
  LazyAdminHome,
  LazyAdminNotificationsPage,
  LazyAgreementsPage,
  LazyAuctionsPage,
  LazyBrokerHome,
  LazyBrokerNotificationsPage,
  LazyBuyerHome,
  LazyDocumentsVaultPage,
  LazyLandingPage,
  LazyTenantPortalPage,
  LazyLeadsPage,
  LazyLeasesPage,
  LazyAiLeaseImportPage,
  LazyAiInvoicePage,
  LazyExpensesPage,
  LazyAssistantPage,
  LazyMarketingPerformancePage,
  LazyVideoStudioPage,
  LazyMyPropertiesPage,
  LazyPaymentsPage,
  LazyProfilePage,
  LazyPropertiesPage,
  LazyPropertyDetailPage,
  LazyReportsPage,
  LazyFinanceAutomationsSettingsPage,
  LazyVendorsPage,
  LazyMaintenanceHubPage,
  LazySettingsPage,
  LazyTasksPage,
  LazyTenantsPage,
  LazyUnitsPage,
} from './App.lazy';

import { OpenEntityRedirect } from './components/OpenEntityRedirect';
import { DashboardRedirect, ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { AuthCallbackPage } from './pages/auth/AuthCallbackPage';
import { AdminApprovedPage } from './pages/admin/ApprovedPage';
import { AdminDashboard } from './pages/admin/Dashboard';
import { AdminImportPage } from './pages/admin/ImportPage';
import { AdminPendingPage } from './pages/admin/PendingPage';
import { AdminPropertyDrilldownPage } from './pages/admin/AdminPropertyDrilldownPage';
import { AdminPropertiesPage } from './pages/admin/PropertiesPage';
import { AdminRejectedPage } from './pages/admin/RejectedPage';
import { AdminSharesPage } from './pages/admin/SharesPage';
import { AdminSupportPage } from './pages/admin/SupportPage';
import { AdminUsersPage } from './pages/admin/UsersPage';
import { BrokerDashboard } from './pages/broker/Dashboard';
import { BuyerDashboard } from './pages/buyer/Dashboard';
import { FavoritesPage } from './pages/buyer/FavoritesPage';
import { BuyerNotificationsPage } from './pages/buyer/NotificationsPage';
import { BuyerSearchPage } from './pages/buyer/SearchPage';
import { SharedPropertiesPage } from './pages/buyer/SharedPropertiesPage';
import { SharedPropertyDetailPage } from './pages/buyer/SharedPropertyDetailPage';
import {
  AccessibilityPage,
  CookiesPage,
  ListingTermsPage,
  PrivacyPage,
  TermsPage,
} from './pages/legal/LegalPage';
import { CalculatorPage } from './pages/market/CalculatorPage';
import { ContactPage } from './pages/landing/ContactPage';
import { HelpPage } from './pages/landing/HelpPage';
import { SolutionAudiencePage, SolutionsHubPage } from './pages/landing/SolutionAudiencePage';
import { PublicLayout } from './components/layout/PublicLayout';
import { MarketPage } from './pages/market/MarketPage';
import { PropertyReelsPage } from './pages/market/PropertyReelsPage';
import { PublicAgencyProfilePage } from './pages/market/PublicAgencyProfilePage';
import { PublicBrokerProfilePage } from './pages/market/PublicBrokerProfilePage';
import { PublicMarketingListingPage } from './pages/market/PublicMarketingListingPage';
import { PricesPage } from './pages/market/PricesPage';
import { SignPage } from './pages/sign/SignPage';
import { BrandPreviewPage } from './pages/BrandPreviewPage';
import { BrokerSearchPage } from './pages/broker/BrokerSearchPage';
import { BrokerActionsPage } from './pages/broker/BrokerActionsPage';
import { LeaseDraftPage } from './pages/broker/LeaseDraftPage';
import { TenantPortalFeatureGate } from './components/tenant/TenantPortalFeatureGate';

function UnavailablePublicData({ title }: { title: string }) {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-4">אין כרגע נתונים מאומתים להצגה.</p>
      </div>
    </PublicLayout>
  );
}

export function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Suspense fallback={<PageLoader />}>
            <LazyLandingPage />
          </Suspense>
        }
      />
      <Route path="/market" element={<MarketPage />} />
      <Route path="/market/listing/:id" element={<PublicMarketingListingPage />} />
      <Route path="/reels" element={<PropertyReelsPage />} />
      <Route path="/agent/:slug" element={<PublicBrokerProfilePage />} />
      <Route path="/agency/:slug" element={<PublicAgencyProfilePage />} />
      <Route path="/auctions" element={<UnavailablePublicData title="מכירות פומביות" />} />
      <Route path="/deals" element={<UnavailablePublicData title="מפת עסקאות" />} />
      <Route path="/players" element={<UnavailablePublicData title="אנשי מקצוע" />} />
      <Route path="/opportunities" element={<UnavailablePublicData title="הזדמנויות" />} />
      <Route path="/calculator" element={<CalculatorPage />} />
      <Route path="/solutions" element={<SolutionsHubPage />} />
      <Route path="/solutions/:audience" element={<SolutionAudiencePage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/help" element={<HelpPage />} />
      <Route path="/prices" element={<PricesPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/cookies" element={<CookiesPage />} />
      <Route path="/listing-terms" element={<ListingTermsPage />} />
      <Route path="/accessibility" element={<AccessibilityPage />} />
      <Route path="/brand-preview" element={<BrandPreviewPage />} />
      <Route path="/sign/:token" element={<SignPage />} />

      <Route element={<TenantPortalFeatureGate />}>
        <Route
          path="/tenant/portal"
          element={
            <Suspense fallback={<PageLoader />}>
              <LazyTenantPortalPage />
            </Suspense>
          }
        />
      </Route>

      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/dashboard" element={<DashboardRedirect />} />

      <Route element={<ProtectedRoute allowedRoles={['broker', 'admin', 'superadmin', 'owner', 'manager', 'partner']} />}>
        <Route path="/broker" element={<BrokerDashboard />}>
          <Route
            index
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyBrokerHome />
              </Suspense>
            }
          />
          <Route
            path="my-properties"
            element={<Navigate to="/broker/marketing-listings" replace />}
          />
          <Route
            path="marketing-listings"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyMyPropertiesPage />
              </Suspense>
            }
          />
          <Route
            path="marketing-performance"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyMarketingPerformancePage />
              </Suspense>
            }
          />
          <Route
            path="video-studio"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyVideoStudioPage />
              </Suspense>
            }
          />
          <Route
            path="auctions"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAuctionsPage />
              </Suspense>
            }
          />
          <Route
            path="notifications"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyBrokerNotificationsPage />
              </Suspense>
            }
          />
          <Route path="search" element={<BrokerSearchPage />} />
          <Route path="actions" element={<BrokerActionsPage />} />
          <Route path="lease-drafts" element={<LeaseDraftPage />} />
          <Route
            path="clients"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyLeadsPage />
              </Suspense>
            }
          />
          <Route
            path="leads"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyLeadsPage />
              </Suspense>
            }
          />
          <Route
            path="tasks"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyTasksPage />
              </Suspense>
            }
          />
          <Route
            path="agreements"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAgreementsPage />
              </Suspense>
            }
          />
          <Route
            path="documents"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyDocumentsVaultPage />
              </Suspense>
            }
          />
          <Route
            path="properties"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyPropertiesPage />
              </Suspense>
            }
          />
          <Route
            path="properties/:id"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyPropertyDetailPage />
              </Suspense>
            }
          />
          <Route
            path="units"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyUnitsPage />
              </Suspense>
            }
          />
          <Route path="units/:id" element={<OpenEntityRedirect listPath="/broker/units" />} />
          <Route
            path="reports"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyReportsPage />
              </Suspense>
            }
          />
          <Route
            path="vendors"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyVendorsPage />
              </Suspense>
            }
          />
          <Route
            path="maintenance"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyMaintenanceHubPage />
              </Suspense>
            }
          />
          <Route
            path="profile"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyProfilePage />
              </Suspense>
            }
          />
          <Route
            path="settings"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazySettingsPage />
              </Suspense>
            }
          />
          <Route
            path="settings/finance-automations"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyFinanceAutomationsSettingsPage basePath="/broker" />
              </Suspense>
            }
          />
          <Route
            path="tenants"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyTenantsPage />
              </Suspense>
            }
          />
          <Route path="tenants/:id" element={<OpenEntityRedirect listPath="/broker/tenants" />} />
          <Route
            path="lease-import"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAiLeaseImportPage />
              </Suspense>
            }
          />
          <Route
            path="lease-import/bulk"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAiLeaseImportPage />
              </Suspense>
            }
          />
          <Route
            path="invoices"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAiInvoicePage />
              </Suspense>
            }
          />
          <Route
            path="expenses"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyExpensesPage />
              </Suspense>
            }
          />
          <Route
            path="assistant"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAssistantPage />
              </Suspense>
            }
          />
          <Route
            path="leases"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyLeasesPage />
              </Suspense>
            }
          />
          <Route
            path="leases/:id"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyLeasesPage />
              </Suspense>
            }
          />
          <Route
            path="payments"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyPaymentsPage />
              </Suspense>
            }
          />
          <Route path="payments/:id" element={<OpenEntityRedirect listPath="/broker/payments" />} />
          <Route path="*" element={<Navigate to="/broker" replace />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['buyer', 'admin', 'superadmin']} />}>
        <Route path="/buyer" element={<BuyerDashboard />}>
          <Route
            index
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyBuyerHome />
              </Suspense>
            }
          />
          <Route path="shared" element={<SharedPropertiesPage />} />
          <Route path="shared/:id" element={<SharedPropertyDetailPage />} />
          <Route path="search" element={<BuyerSearchPage />} />
          <Route path="favorites" element={<FavoritesPage />} />
          <Route path="notifications" element={<BuyerNotificationsPage />} />
          <Route
            path="settings"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazySettingsPage variant="buyer" />
              </Suspense>
            }
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin', 'superadmin']} />}>
        <Route path="/admin" element={<AdminDashboard />}>
          <Route
            index
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAdminHome />
              </Suspense>
            }
          />
          <Route path="properties" element={<AdminPropertiesPage />} />
          <Route path="properties/:id" element={<AdminPropertyDrilldownPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="shares" element={<AdminSharesPage />} />
          <Route path="support" element={<AdminSupportPage />} />
          <Route path="import" element={<AdminImportPage />} />
          <Route path="pending" element={<AdminPendingPage />} />
          <Route path="approved" element={<AdminApprovedPage />} />
          <Route path="rejected" element={<AdminRejectedPage />} />
          <Route
            path="settings"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazySettingsPage variant="admin" />
              </Suspense>
            }
          />
          <Route
            path="settings/finance-automations"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyFinanceAutomationsSettingsPage basePath="/admin" />
              </Suspense>
            }
          />
          <Route
            path="notifications"
            element={
              <Suspense fallback={<PageLoader />}>
                <LazyAdminNotificationsPage />
              </Suspense>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
