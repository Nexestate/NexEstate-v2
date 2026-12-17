import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isTenantPortalEnabled } from '../../lib/productCapabilities';
import { EmptyState } from '../ui/EmptyState';
import { Home } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

const PORTAL_ROLES = ['buyer', 'broker', 'admin', 'superadmin', 'owner', 'manager', 'partner'] as const;

export function TenantPortalFeatureGate() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!PORTAL_ROLES.includes(user.role as (typeof PORTAL_ROLES)[number])) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!isTenantPortalEnabled()) {
    return (
      <div className="min-h-screen bg-background p-6" dir="rtl">
        <EmptyState
          icon={Home}
          title="פורטל שוכרים לא פעיל"
          description="הפעילו VITE_ENABLE_TENANT_PORTAL בסביבת בדיקה או השתמשו במצב דמו."
        />
        <p className="mt-6 text-center">
          <Link to="/broker" className="text-primary font-medium hover:underline">
            חזרה ללוח הבקרה
          </Link>
        </p>
      </div>
    );
  }

  return <Outlet />;
}