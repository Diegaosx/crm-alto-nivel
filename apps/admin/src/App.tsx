/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Locale, User, translations } from '@kore-base/shared';
import { AuthSplitScreen } from './components/AuthSplitScreen';
import { GhlShellLayout } from './components/shell/GhlShellLayout';
import { PublicBookingWidgetView } from './components/calendars/PublicBookingWidgetView';
import { apiFetch, setAuthHandlers, setAuthToken } from './api';

const PUBLIC_TITLES: Record<Locale, string> = {
  'pt-BR': 'CRM Alto Nivel — Plataforma Multi-Tenant Empresarial com Seguranca Kore-Base',
  es: 'CRM Alto Nivel — Plataforma Multi-Tenant Empresarial con Seguridad Kore-Base',
  en: 'CRM Alto Nivel — Enterprise Multi-Tenant Platform with Kore-Base Security',
};

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'pt-BR';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/es') return 'es';
  if (path === '/en') return 'en';
  const langParam = new URLSearchParams(window.location.search).get('lang');
  if (langParam === 'es' || langParam === 'en' || langParam === 'pt-BR') return langParam;
  return 'pt-BR';
}

function detectPublicBookingSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const normalized = window.location.pathname.replace(/\/+$/, '');
  const match = normalized.match(/^\/widget\/booking\/([A-Za-z0-9._-]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

type RestoredSession = { token: string; user: User } | null;
let initialSessionRestorePromise: Promise<RestoredSession> | null = null;

function restoreSessionOnce(): Promise<RestoredSession> {
  if (initialSessionRestorePromise) return initialSessionRestorePromise;
  initialSessionRestorePromise = (async () => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (
      params.has('oauth_code') ||
      params.has('magic_token') ||
      params.has('verify_email') ||
      params.has('reset_token')
    ) {
      return null;
    }
    try {
      const doRefresh = async (): Promise<RestoredSession> => {
        const res = await apiFetch('/api/auth/refresh', { method: 'POST' });
        if (!res.ok) return null;
        const data = (await res.json()) as { token?: string; user?: User };
        if (data?.token && data?.user) {
          return { token: data.token, user: data.user };
        }
        return null;
      };
      const locks =
        typeof navigator !== 'undefined'
          ? (
              navigator as Navigator & {
                locks?: { request: <T>(name: string, cb: () => Promise<T>) => Promise<T> };
              }
            ).locks
          : undefined;
      if (locks?.request) {
        return await locks.request('kore-auth-refresh', doRefresh);
      }
      return await doRefresh();
    } catch {
      return null;
    }
  })();
  return initialSessionRestorePromise;
}

export default function App() {
  const [publicBookingSlug, setPublicBookingSlug] = useState<string | null>(
    detectPublicBookingSlug
  );
  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [requireAdminMfaSetup, setRequireAdminMfaSetup] = useState(false);
  const [restoringSession, setRestoringSession] = useState(() => !detectPublicBookingSlug());

  const t = translations[locale];
  const isAuthenticated = Boolean(token && user);

  useEffect(() => {
    const onPopState = () => {
      setPublicBookingSlug(detectPublicBookingSlug());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    setAuthToken(token);
  }, [token]);

  const handleAuthExpired = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setRequireAdminMfaSetup(false);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/v2/')) {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    setAuthHandlers({
      onTokenRefreshed: (newToken, maybeUser) => {
        setToken(newToken);
        if (maybeUser && typeof maybeUser === 'object') {
          setUser(maybeUser as User);
        }
      },
      onAuthExpired: handleAuthExpired,
    });
    return () => {
      setAuthHandlers({});
    };
  }, [handleAuthExpired]);

  useEffect(() => {
    if (publicBookingSlug) {
      setRestoringSession(false);
      return;
    }
    let active = true;
    void restoreSessionOnce().then((restored) => {
      if (!active) return;
      if (restored) {
        setAuthToken(restored.token);
        setToken(restored.token);
        setUser(restored.user);
        if (restored.user.locale) {
          setLocale(restored.user.locale);
        }
      }
      setRestoringSession(false);
    });
    return () => {
      active = false;
    };
  }, [publicBookingSlug]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = publicBookingSlug
      ? `Booking · ${t.brand.name}`
      : isAuthenticated
        ? `CRM Alto Nivel · ${t.brand.name}`
        : PUBLIC_TITLES[locale];

    let robotsTag = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robotsTag) {
      robotsTag = document.createElement('meta');
      robotsTag.name = 'robots';
      document.head.appendChild(robotsTag);
    }
    robotsTag.content = 'noindex, nofollow, noarchive';
  }, [locale, isAuthenticated, publicBookingSlug, t]);

  const handlePublicLocaleChange = (nextLocale: Locale) => {
    setLocale(nextLocale);
    if (typeof window !== 'undefined' && !isAuthenticated && !publicBookingSlug) {
      const targetPath = nextLocale === 'pt-BR' ? '/' : `/${nextLocale}`;
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  };

  const handleAuthSuccess = (
    newToken: string,
    loggedUser: User,
    mfaPolicyRequired = false
  ) => {
    setAuthToken(newToken);
    setToken(newToken);
    setUser(loggedUser);
    setRequireAdminMfaSetup(mfaPolicyRequired);
    if (loggedUser.locale) {
      setLocale(loggedUser.locale);
    }
  };

  const handleSignOut = () => {
    const activeToken = token;
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setRequireAdminMfaSetup(false);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/v2/')) {
      window.history.replaceState(null, '', '/');
    }
    if (activeToken) {
      void apiFetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => undefined);
    }
  };

  if (publicBookingSlug) {
    return (
      <PublicBookingWidgetView
        slug={publicBookingSlug}
        locale={locale}
        onLocaleChange={setLocale}
      />
    );
  }

  if (restoringSession) {
    return (
      <div className="min-h-dvh w-full flex items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3 text-xs font-mono">
          <div className="w-4 h-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
          <span>CRM Alto Nivel...</span>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <AuthSplitScreen
        locale={locale}
        onLocaleChange={handlePublicLocaleChange}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  return (
    <GhlShellLayout
      token={token}
      user={user}
      locale={locale}
      requireAdminMfaSetup={requireAdminMfaSetup}
      onLocaleChange={setLocale}
      onUserUpdated={setUser}
      onTokenUpdated={(nextToken) => {
        setAuthToken(nextToken);
        setToken(nextToken);
      }}
      onSignOut={handleSignOut}
    />
  );
}
