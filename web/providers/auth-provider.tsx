'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from 'react';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { User, Role } from '@/lib/types';
import {
  getStoredUser,
  purgeLegacyStoredToken,
  setStoredAuth,
  clearStoredAuth,
  logoutUser,
  fetchUserProfile,
} from '@/lib/api';
import { useLanguage } from '@/lib/i18n';

export interface AuthContextValue {
  user: User | null;
  role: Role | null;
  token: string | null;
  isLoading: boolean;
  isInitializing: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { lang, dir } = useLanguage();

  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);

  // Initialize auth state once on client mount
  useEffect(() => {
    let isMounted = true;

    try {
      // Older versions kept the JWT in localStorage: remove it (session = HttpOnly cookie only)
      purgeLegacyStoredToken();
      const storedUser = getStoredUser();

      if (storedUser && storedUser.role) {
        if (isMounted) {
          setUser(storedUser);
        }

        // Validate the cookie session with the backend in background (401 => interceptor logs out)
        fetchUserProfile()
          .then((freshUser) => {
            if (isMounted && freshUser && freshUser.role) {
              setUser(freshUser);
              setStoredAuth(null, freshUser);
            }
          })
          .catch(() => {
            // Backend validation handled by 401 interceptor in api.ts
          });
      } else {
        if (isMounted) {
          setToken(null);
          setUser(null);
        }
      }
    } catch {
      if (isMounted) {
        setToken(null);
        setUser(null);
      }
    } finally {
      if (isMounted) {
        setIsInitializing(false);
      }
    }

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(
    (_newToken: string, newUser: User) => {
      // The token itself stays in the HttpOnly cookie set by the API; only the profile is kept
      setStoredAuth(null, newUser);
      setUser(newUser);
    },
    [],
  );

  const logout = useCallback(async () => {
    // logoutUser() clears the local profile synchronously (so the login page never bounces back),
    // then asks the API to clear the HttpOnly session cookie. Wait for it briefly before leaving.
    const notifyServer = logoutUser();
    clearStoredAuth();
    setToken(null);
    setUser(null);
    await Promise.race([notifyServer, new Promise((resolve) => setTimeout(resolve, 1500))]);
    if (typeof window !== 'undefined') {
      window.location.replace('/');
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      if (!getStoredUser()) return null;
      const fresh = await fetchUserProfile();
      if (fresh && fresh.role) {
        setUser(fresh);
        setStoredAuth(null, fresh);
        return fresh;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const role = user?.role || null;
  const isAuthenticated = Boolean(user && user.role);
  const isLoading = isInitializing;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role,
      token,
      isLoading,
      isInitializing,
      isAuthenticated,
      login,
      logout,
      refreshUser,
      setUser,
    }),
    [user, role, token, isLoading, isInitializing, isAuthenticated, login, logout, refreshUser],
  );

  const isDashboardRoute = pathname?.startsWith('/dashboard');

  // Strict loading block on protected dashboard routes:
  // Prevents rendering incomplete layout, children, or wrong sidebar state.
  if (isInitializing && isDashboardRoute) {
    return (
      <AuthContext.Provider value={value}>
        <div
          className="min-h-screen flex flex-col justify-center items-center bg-[#F2F2F7] dark:bg-[#000000] text-[#1C1C1E] dark:text-white transition-colors duration-300 relative overflow-hidden select-none"
          dir={dir}
        >
          {/* Ambient lighting backdrop */}
          <div className="fixed inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-[25%] -left-[10%] w-[60vw] h-[60vw] rounded-full bg-gradient-to-br from-[#007AFF]/15 to-[#AF52DE]/10 dark:from-[#0A84FF]/20 dark:to-[#BF5AF2]/15 blur-[120px]" />
            <div className="absolute -bottom-[20%] -right-[10%] w-[55vw] h-[55vw] rounded-full bg-gradient-to-tl from-[#34C759]/10 to-[#007AFF]/15 dark:from-[#30D158]/15 dark:to-[#0A84FF]/20 blur-[130px]" />
          </div>

          {/* Cupertino frosted loading container */}
          <div className="relative z-10 flex flex-col items-center gap-5 p-8 rounded-3xl bg-white/80 dark:bg-[#1C1C1E]/80 backdrop-blur-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-2xl max-w-sm w-full mx-4 animate-fadeIn">
            <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-black/5 dark:ring-white/10">
              <Image
                src="/images/ufc-logo.png"
                alt="UFC"
                width={112}
                height={112}
                unoptimized
                className="w-full h-full object-contain scale-[1.12]"
                priority
              />
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                {lang === 'ar'
                  ? 'جامعة التكوين المتواصل'
                  : 'Université de la Formation Continue'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'ar'
                  ? 'التحقق الآمن من الصلاحيات والبيانات...'
                  : 'Vérification sécurisée de la session...'}
              </p>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-[#007AFF] text-xs font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {lang === 'ar' ? 'جارٍ تحميل واجهة العمل' : 'Chargement du poste de travail'}
              </span>
            </div>
          </div>
        </div>
      </AuthContext.Provider>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
