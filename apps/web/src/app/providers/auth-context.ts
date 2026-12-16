import { createContext, useContext } from 'react';
import type { CurrentUser, Membership } from '@/types/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: CurrentUser | null;
  /** The membership (organization + role) the user is currently working in. */
  activeMembership: Membership | null;
  setActiveMembership: (membershipId: string) => void;
  login: (email: string, password: string) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  sessionExpired: boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Alias matching the domain-hook naming used across features. */
export const useCurrentUser = () => useAuth().user;
