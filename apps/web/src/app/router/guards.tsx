import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { FullPageLoader } from '@/components/feedback/page-states';
import type { Role } from '@/types/auth';

export const PORTAL_BY_ROLE: Record<Role, string> = {
  PATIENT: '/patient',
  CLINICIAN: '/clinician',
  COORDINATOR: '/coordinator',
  ADMIN: '/admin',
};

/** Navigation guard only — the API enforces every permission independently. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { activeMembership, user, setActiveMembership } = useAuth();
  // Following a deep link into another portal switches to a membership with that role, if the user has one.
  const match = activeMembership?.role === role ? activeMembership : user?.memberships.find((m) => m.role === role);
  useEffect(() => {
    if (match && match.id !== activeMembership?.id) setActiveMembership(match.id);
  }, [match, activeMembership, setActiveMembership]);
  if (activeMembership?.role === role) return <>{children}</>;
  if (match) return <FullPageLoader />;
  return <Navigate to="/" replace />;
}

export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Sends the user to the portal of their active role, or to the no-access page. */
export function HomeRedirect() {
  const { activeMembership } = useAuth();
  return <Navigate to={activeMembership ? PORTAL_BY_ROLE[activeMembership.role] : '/no-access'} replace />;
}
