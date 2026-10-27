import type { PropsWithChildren } from 'react';
import { Alert } from '@mui/material';
import { Navigate, useLocation } from 'react-router-dom';
import { usePrivacy } from '../contexts/PrivacyContext';
import PrivacyConsent from './PrivacyConsent';
import PageLoadingSkeleton from './PageLoadingSkeleton';

export default function ProtectedRoute({ children, allowSignedOut = false }: PropsWithChildren<{ allowSignedOut?: boolean }>) {
  const { user, ready, allowed, error } = usePrivacy();
  const location = useLocation();
  if (!ready) return <PageLoadingSkeleton />;
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!user) return allowSignedOut ? children : <Navigate to="/login" state={{ from: `${location.pathname}${location.search}${location.hash}` }} replace />;
  if (!allowed) return <PrivacyConsent />;
  return children;
}
