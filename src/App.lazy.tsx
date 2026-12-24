/**
 * Lazy route modules — keeps initial bundle smaller (landing + auth stay eager in App.tsx).
 */
import { lazy } from 'react';

export const LazyBrokerHome = lazy(() =>
  import('./pages/broker/Home').then((m) => ({ default: m.BrokerHome })),
);
export const LazyPropertyDetailPage = lazy(() =>
  import('./pages/broker/PropertyDetailPage').then((m) => ({ default: m.PropertyDetailPage })),
);
export const LazyPropertiesPage = lazy(() =>
  import('./pages/broker/PropertiesPage').then((m) => ({ default: m.PropertiesPage })),
);
export const LazyUnitsPage = lazy(() =>
  import('./pages/broker/UnitsPage').then((m) => ({ default: m.UnitsPage })),
);
export const LazyTenantsPage = lazy(() =>
  import('./pages/broker/TenantsPage').then((m) => ({ default: m.TenantsPage })),
);
export const LazyPaymentsPage = lazy(() =>
  import('./pages/broker/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
);
export const LazyDocumentsVaultPage = lazy(() =>
  import('./pages/broker/DocumentsVaultPage').then((m) => ({ default: m.DocumentsVaultPage })),
);
export const LazyLeadsPage = lazy(() =>
  import('./pages/broker/LeadsPage').then((m) => ({ default: m.LeadsPage })),
);
export const LazyTasksPage = lazy(() =>
  import('./pages/broker/TasksPage').then((m) => ({ default: m.TasksPage })),
);
export const LazyAgreementsPage = lazy(() =>
  import('./pages/broker/AgreementsPage').then((m) => ({ default: m.AgreementsPage })),
);
export const LazySettingsPage = lazy(() =>
  import('./pages/broker/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
export const LazyProfilePage = lazy(() =>
  import('./pages/broker/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
export const LazyMyPropertiesPage = lazy(() =>
  import('./pages/broker/MyPropertiesPage').then((m) => ({ default: m.MyPropertiesPage })),
);
export const LazyBrokerNotificationsPage = lazy(() =>
  import('./pages/broker/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
export const LazyAuctionsPage = lazy(() =>
  import('./pages/broker/AuctionsPage').then((m) => ({ default: m.AuctionsPage })),
);
export const LazyMarketingPerformancePage = lazy(() =>
  import('./pages/broker/MarketingPerformancePage').then((m) => ({ default: m.MarketingPerformancePage })),
);
export const LazyVideoStudioPage = lazy(() =>
  import('./pages/broker/VideoStudioPage').then((m) => ({ default: m.VideoStudioPage })),
);
export const LazyReportsPage = lazy(() =>
  import('./pages/broker/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
export const LazyFinanceAutomationsSettingsPage = lazy(() =>
  import('./pages/broker/FinanceAutomationsSettingsPage').then((m) => ({
    default: m.FinanceAutomationsSettingsPage,
  })),
);
export const LazyVendorsPage = lazy(() =>
  import('./pages/broker/VendorsPage').then((m) => ({ default: m.VendorsPage })),
);
export const LazyMaintenanceHubPage = lazy(() =>
  import('./pages/broker/MaintenanceHubPage').then((m) => ({ default: m.MaintenanceHubPage })),
);
export const LazyLeasesPage = lazy(() =>
  import('./pages/broker/LeasesPage').then((m) => ({ default: m.LeasesPage })),
);
export const LazyAiLeaseImportPage = lazy(() =>
  import('./pages/broker/AiLeaseImportPage').then((m) => ({ default: m.AiLeaseImportPage })),
);
export const LazyAiInvoicePage = lazy(() =>
  import('./pages/broker/AiInvoicePage').then((m) => ({ default: m.AiInvoicePage })),
);
export const LazyExpensesPage = lazy(() =>
  import('./pages/broker/ExpensesPage').then((m) => ({ default: m.ExpensesPage })),
);
export const LazyAssistantPage = lazy(() =>
  import('./pages/broker/AssistantPage').then((m) => ({ default: m.AssistantPage })),
);
export const LazyAdminHome = lazy(() =>
  import('./pages/admin/Home').then((m) => ({ default: m.AdminHome })),
);
export const LazyAdminNotificationsPage = lazy(() =>
  import('./pages/admin/NotificationsPage').then((m) => ({ default: m.AdminNotificationsPage })),
);
export const LazyBuyerHome = lazy(() =>
  import('./pages/buyer/Home').then((m) => ({ default: m.BuyerHome })),
);
export const LazyLandingPage = lazy(() =>
  import('./pages/landing/LandingPage').then((m) => ({ default: m.LandingPage })),
);
export const LazyTenantPortalPage = lazy(() =>
  import('./pages/tenant/TenantPortalPage').then((m) => ({ default: m.TenantPortalPage })),
);