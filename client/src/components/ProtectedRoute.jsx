import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { hasPermission, permissionForPath, defaultRouteForStaff } from '../utils/permissions';

export default function ProtectedRoute({ children, permission }) {
  const { staff, isAuthenticated, loading } = useAuth();
  const location = useLocation();
  const required = permission || permissionForPath(location.pathname);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  if (required && !hasPermission(staff, required)) {
    return <Navigate to={defaultRouteForStaff(staff)} replace />;
  }

  return children;
}
