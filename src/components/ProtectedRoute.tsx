import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { canAccessRoute } from '../lib/roles';
import type { UserRole } from '../types';
import { AccessDenied } from './AccessDenied';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, loading, mfaPending } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user || mfaPending) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <AccessDenied role={user.role} />;
  }

  if (!canAccessRoute(user.role, location.pathname)) {
    return <AccessDenied role={user.role} />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, loading, getRedirectPath, mfaPending } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (user && !mfaPending) {
    return <Navigate to={getRedirectPath()} replace />;
  }

  return <Outlet />;
}

export function DashboardRedirect() {
  const { user, loading, getRedirectPath, mfaPending } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user || mfaPending) return <Navigate to="/login" replace />;
  return <Navigate to={getRedirectPath()} replace />;
}
