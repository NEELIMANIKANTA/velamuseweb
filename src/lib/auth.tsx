import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, deviceInfo, setUnauthorizedHandler, tokenStore } from './api';
import type { AuthResponse, Role, User } from './types';

interface Ctx {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<User>;
  register: (input: { fullName: string; email: string; password: string; phone?: string; countryCode?: string }) => Promise<User>;
  googleLogin: (idToken: string, remember: boolean) => Promise<User>;
  /** customRoleId: for admins, the named role to look at the app as (for example "Instructor"). */
  switchRole: (role: Role, customRoleId?: number | null) => Promise<User>;
  /** Takes a new sign-in (after switching school or accepting an invite). */
  adopt: (r: AuthResponse) => User;
  refresh: () => Promise<void>;
  setUser: (u: User) => void;
  logout: () => void;
}

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
const USER_KEY = 'vela.user';

function cacheUser(u: User | null) {
  try {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

/** Signed-in person. The token is kept in this browser (or this tab only without "Remember me"). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => {
    if (!tokenStore.get()) return null;
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(false);

  const setUser = useCallback((u: User) => {
    setUserState(u);
    cacheUser(u);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    cacheUser(null);
    setUserState(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => logout());
    if (!tokenStore.get()) {
      setReady(true);
      return;
    }
    api
      .get<User>('/auth/me')
      .then(setUser)
      .catch(() => logout())
      .finally(() => setReady(true));
  }, [logout, setUser]);

  const accept = useCallback(
    (r: AuthResponse, remember: boolean) => {
      tokenStore.set(r.token, remember);
      setUser(r.user);
      return r.user;
    },
    [setUser],
  );

  const value = useMemo<Ctx>(
    () => ({
      user,
      ready,
      setUser,
      logout,
      login: async (email, password, remember) =>
        accept(await api.post<AuthResponse>('/auth/login', { email: email.trim(), password, ...deviceInfo() }, { auth: false }), remember),
      register: async (input) =>
        accept(
          await api.post<AuthResponse>(
            '/auth/register',
            {
              fullName: input.fullName.trim(),
              email: input.email.trim(),
              password: input.password,
              phone: input.phone?.trim() || null,
              countryCode: input.countryCode || '+1',
              role: 'ROLE_CLIENT',
              roles: ['ROLE_CLIENT'],
              salonId: 1,
              ...deviceInfo(),
            },
            { auth: false },
          ),
          true,
        ),
      googleLogin: async (idToken, remember) =>
        accept(
          await api.post<AuthResponse>(
            '/auth/oauth',
            { provider: 'GOOGLE', idToken, providerId: '', email: '', fullName: '', role: 'ROLE_CLIENT', initialRoles: ['ROLE_CLIENT'], salonId: 1, ...deviceInfo() },
            { auth: false },
          ),
          remember,
        ),
      switchRole: async (role, customRoleId) => {
        const r = await api.post<AuthResponse>('/auth/switch-role', { targetRole: role, customRoleId: customRoleId ?? null });
        let remember = true;
        try {
          remember = localStorage.getItem('vela.remember') !== '0';
        } catch {
          /* ignore */
        }
        return accept(r, remember);
      },
      adopt: (r) => {
        let remember = true;
        try {
          remember = localStorage.getItem('vela.remember') !== '0';
        } catch {
          /* ignore */
        }
        return accept(r, remember);
      },
      refresh: async () => {
        setUser(await api.get<User>('/auth/me'));
      },
    }),
    [user, ready, setUser, logout, accept],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/**
 * The roles the signed-in person is using the app as. An admin who switched to another role is that role alone
 * (the server treats them the same way), so they see exactly what a person with that role sees.
 */
export function actingRoles(u: User | null | undefined): Role[] {
  if (!u) return [];
  const held = u.roles ?? [];
  const viewing = held.includes('ROLE_ADMIN') && !!u.activeRole && u.activeRole !== 'ROLE_ADMIN' && held.includes(u.activeRole);
  return viewing ? [u.activeRole] : held;
}

/** For the signed-in person: follows the role they are using the app as. */
export function hasRole(u: User | null | undefined, ...roles: Role[]) {
  const acting = actingRoles(u);
  return roles.some((r) => acting.includes(r));
}
