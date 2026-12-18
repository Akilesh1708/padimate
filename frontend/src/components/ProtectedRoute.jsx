import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isAuthenticated, isAdmin } from '../services/auth';

function ProtectedRoute({ children, adminOnly = false }) {
  const location = useLocation();
  if (!isAuthenticated()) {
    // Preserve the intended page so login can return the user there
    // (e.g. a direct visit to /codearena while logged out).
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }
  if (adminOnly && !isAdmin()) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default ProtectedRoute;
