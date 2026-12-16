import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { onSessionExpired } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import type { CurrentUser } from '@/types/auth';
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context';

/**
 * Holds the signed-in user in memory only. The session itself is an HttpOnly cookie the browser manages; nothing
 * authentication-related is persisted in web storage. All user data is dropped on logout or session expiry.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [activeMembershipId, setActiveMembershipId] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const applyUser = useCallback((next: CurrentUser | null) => {
    setUser(next);
    setStatus(next ? 'authenticated' : 'anonymous');
    // Keep the current organization if still valid; otherwise fall back to the first membership.
    setActiveMembershipId((current) =>
      next?.memberships.some((m) => m.id === current) ? current : (next?.memberships[0]?.id ?? null),
    );
  }, []);

  const refresh = useCallback(async () => {
    try {
      applyUser(await authService.me());
    } catch {
      applyUser(null);
    }
  }, [applyUser]);

  useEffect(() => {
    let cancelled = false;
    authService.me().then(
      (me) => !cancelled && applyUser(me),
      () => !cancelled && applyUser(null),
    );
    return () => {
      cancelled = true;
    };
  }, [applyUser]);

  useEffect(
    () =>
      onSessionExpired(() => {
        setUser((prev) => {
          if (prev) {
            setSessionExpired(true);
            toast.warning('Your session has ended. Please sign in again.');
          }
          return null;
        });
        setStatus('anonymous');
        setActiveMembershipId(null);
      }),
    [],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const me = await authService.login(email, password);
      setSessionExpired(false);
      applyUser(me);
      return me;
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      applyUser(null);
    }
  }, [applyUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      activeMembership: user?.memberships.find((m) => m.id === activeMembershipId) ?? null,
      setActiveMembership: setActiveMembershipId,
      login,
      logout,
      refresh,
      sessionExpired,
    }),
    [status, user, activeMembershipId, login, logout, refresh, sessionExpired],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
