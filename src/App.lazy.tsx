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
export const LazyReportsPage = lazy(() =>
  import('./pages/broker/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
export const LazyLeasesPage = lazy(() =>
  import('./pages/broker/LeasesPage').then((m) => ({ default: m.LeasesPage })),
);
export const LazyAdminHome = lazy(() =>
  import('./pages/admin/Home').then((m) => ({ default: m.AdminHome })),
);
export const LazyBuyerHome = lazy(() =>
  import('./pages/buyer/Home').then((m) => ({ default: m.BuyerHome })),
);
export const LazyLandingPage = lazy(() =>
  import('./pages/landing/LandingPage').then((m) => ({ default: m.LandingPage })),
);