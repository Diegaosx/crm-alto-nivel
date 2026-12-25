import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AGENCY_NAV_MODULES,
  AGENCY_SETTINGS_NAV,
  AgencySettingsKey,
  CrmAgency,
  CrmAgencyModuleKey,
  CrmLocation,
  CrmModuleKey,
  CrmOnboardingState,
  CrmWallet,
  Locale,
  SUB_ACCOUNT_NAV_MODULES,
  SUB_ACCOUNT_SETTINGS_NAV,
  ShellViewMode,
  SubAccountSettingsKey,
  User,
  UserRole,
  getCrmShellTranslations,
  resolveAgencyRoute,
  resolveSubAccountRoute,
} from '@kore-base/shared';
import { ShieldAlert } from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';
import { isChunkLoadError, tryRecoverFromChunkError } from '../../chunkRecovery';
import { CommandPaletteModal } from './CommandPaletteModal';
import { CrmModulePlaceholder } from './CrmModulePlaceholder';
import { GhlHeader } from './GhlHeader';
import { GhlSidebar } from './GhlSidebar';
import { QuickActionsPopover } from './QuickActionsPopover';
import {
  ShellActiveOverlay,
  ShellChangelogEntry,
  ShellDrawers,
  ShellNotification,
} from './ShellDrawers';

const DashboardView = React.lazy(() =>
  import('../DashboardView').then((m) => ({ default: m.DashboardView }))
);
const WorkspaceView = React.lazy(() =>
  import('../WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const UsersManagementView = React.lazy(() =>
  import('../UsersManagementView').then((m) => ({ default: m.UsersManagementView }))
);
const SettingsView = React.lazy(() =>
  import('../SettingsView').then((m) => ({ default: m.SettingsView }))
);
const ProfileView = React.lazy(() =>
  import('../ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AskAiOnboardingView = React.lazy(() =>
  import('../onboarding/AskAiOnboardingView').then((m) => ({ default: m.AskAiOnboardingView }))
);
const GhlDashboardView = React.lazy(() =>
  import('../dashboard/GhlDashboardView').then((m) => ({ default: m.GhlDashboardView }))
);
const ContactsModuleView = React.lazy(() =>
  import('../contacts/ContactsModuleView').then((m) => ({ default: m.ContactsModuleView }))
);
const ContactDetail360View = React.lazy(() =>
  import('../contacts/ContactDetail360View').then((m) => ({ default: m.ContactDetail360View }))
);
const OpportunitiesModuleView = React.lazy(() =>
  import('../opportunities/OpportunitiesModuleView').then((m) => ({
    default: m.OpportunitiesModuleView,
  }))
);
const CalendarsModuleView = React.lazy(() =>
  import('../calendars/CalendarsModuleView').then((m) => ({ default: m.CalendarsModuleView }))
);
const ConversationsModuleView = React.lazy(() =>
  import('../conversations/ConversationsModuleView').then((m) => ({
    default: m.ConversationsModuleView,
  }))
);
const PaymentsModuleView = React.lazy(() =>
  import('../payments/PaymentsModuleView').then((m) => ({
    default: m.PaymentsModuleView,
  }))
);
const AutomationModuleView = React.lazy(() =>
  import('../automation/AutomationModuleView').then((m) => ({
    default: m.AutomationModuleView,
  }))
);
const AiStudioView = React.lazy(() =>
  import('../ai/AiStudioView').then((m) => ({ default: m.AiStudioView }))
);
const AiAgentsModuleView = React.lazy(() =>
  import('../ai/AiAgentsModuleView').then((m) => ({
    default: m.AiAgentsModuleView,
  }))
);
const MarketingModuleView = React.lazy(() =>
  import('../marketing/MarketingModuleView').then((m) => ({
    default: m.MarketingModuleView,
  }))
);
const SitesModuleView = React.lazy(() =>
  import('../sites/SitesModuleView').then((m) => ({
    default: m.SitesModuleView,
  }))
);
const MembershipsModuleView = React.lazy(() =>
  import('../memberships/MembershipsModuleView').then((m) => ({
    default: m.MembershipsModuleView,
  }))
);
const MediaStorageModuleView = React.lazy(() =>
  import('../media/MediaStorageModuleView').then((m) => ({
    default: m.MediaStorageModuleView,
  }))
);
const ReputationModuleView = React.lazy(() =>
  import('../reputation/ReputationModuleView').then((m) => ({
    default: m.ReputationModuleView,
  }))
);
const ReportingModuleView = React.lazy(() =>
  import('../reporting/ReportingModuleView').then((m) => ({
    default: m.ReportingModuleView,
  }))
);
const MarketplaceModuleView = React.lazy(() =>
  import('../marketplace/MarketplaceModuleView').then((m) => ({
    default: m.MarketplaceModuleView,
  }))
);
const SubAccountSettingsModuleView = React.lazy(() =>
  import('../settings/SubAccountSettingsModuleView').then((m) => ({
    default: m.SubAccountSettingsModuleView,
  }))
);
const AiEngineSettingsView = React.lazy(() =>
  import('../settings/AiEngineSettingsView').then((m) => ({
    default: m.AiEngineSettingsView,
  }))
);
const AgencyViewModule = React.lazy(() =>
  import('../agency/AgencyViewModule').then((m) => ({
    default: m.AgencyViewModule,
  }))
);
const AgencySettingsModuleView = React.lazy(() =>
  import('../agency/AgencySettingsModuleView').then((m) => ({
    default: m.AgencySettingsModuleView,
  }))
);

const SIDEBAR_STORAGE_KEY = 'crm_alto_nivel_sidebar_collapsed';

interface GhlShellLayoutProps {
  token: string;
  user: User;
  locale: Locale;
  requireAdminMfaSetup: boolean;
  onLocaleChange: (loc: Locale) => void;
  onUserUpdated: (user: User) => void;
  onTokenUpdated: (token: string) => void;
  onSignOut: () => void;
}

function formatWalletPill(wallet: CrmWallet | null): string {
  const cents = wallet?.balanceCents ?? 200;
  const currency = wallet?.currency || 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(0)}`;
  }
}

interface ModuleErrorBoundaryProps {
  resetKey: string;
  locale: Locale;
  children: React.ReactNode;
}

interface ModuleErrorBoundaryState {
  errorMessage: string | null;
  isChunkError: boolean;
}

class ModuleErrorBoundary extends React.Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  state: ModuleErrorBoundaryState = { errorMessage: null, isChunkError: false };

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    return {
      errorMessage: error?.message || 'Unexpected module render error',
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: Error): void {
    if (isChunkLoadError(error)) {
      tryRecoverFromChunkError();
    }
  }

  componentDidUpdate(prevProps: ModuleErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.errorMessage) {
      this.setState({ errorMessage: null, isChunkError: false });
    }
  }

  render(): React.ReactNode {
    if (this.state.errorMessage) {
      const { locale } = this.props;
      const title = this.state.isChunkError
        ? locale === 'es'
          ? 'Nueva versión disponible'
          : locale === 'en'
            ? 'A new version is available'
            : 'Nova versão disponível'
        : locale === 'es'
          ? 'No se pudo cargar esta vista'
          : locale === 'en'
            ? 'Unable to load this workspace view'
            : 'Não foi possível carregar esta página';
      const detail = this.state.isChunkError
        ? locale === 'es'
          ? 'El sistema fue actualizado. Recarga la página para abrir este módulo.'
          : locale === 'en'
            ? 'The app was updated. Reload the page to open this module.'
            : 'O sistema foi atualizado. Recarregue a página para abrir este módulo.'
        : this.state.errorMessage;
      const actionLabel = this.state.isChunkError
        ? locale === 'es'
          ? 'Recargar página'
          : locale === 'en'
            ? 'Reload page'
            : 'Recarregar página'
        : locale === 'es'
          ? 'Reintentar módulo'
          : locale === 'en'
            ? 'Retry module'
            : 'Tentar novamente';
      return (
        <div className="bg-white border border-rose-200 rounded-xl p-6 max-w-xl mx-auto my-8 space-y-3 text-xs">
          <div className="font-bold text-rose-700 text-sm">{title}</div>
          <p className="text-slate-600 font-mono break-all">{detail}</p>
          <button
            type="button"
            onClick={() => {
              if (this.state.isChunkError) {
                window.location.reload();
              } else {
                this.setState({ errorMessage: null, isChunkError: false });
              }
            }}
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer hover:bg-slate-800"
          >
            {actionLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function GhlShellLayout({
  token,
  user,
  locale,
  requireAdminMfaSetup,
  onLocaleChange,
  onUserUpdated,
  onTokenUpdated,
  onSignOut,
}: GhlShellLayoutProps) {
  const t = getCrmShellTranslations(locale);
  const isSystemAdmin = user.role === UserRole.ADMIN;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  const [mode, setMode] = useState<ShellViewMode>('sub_account');
  const [activeSubModule, setActiveSubModule] = useState<CrmModuleKey>('dashboard');
  const [activeSubSetting, setActiveSubSetting] = useState<SubAccountSettingsKey>('business_profile');
  const [activeAgencyModule, setActiveAgencyModule] = useState<CrmAgencyModuleKey>('agency_dashboard');
  const [activeAgencySetting, setActiveAgencySetting] = useState<AgencySettingsKey>('my_profile');
  const [activeSubPath, setActiveSubPath] = useState<string>('/dashboard');

  const [agencies, setAgencies] = useState<CrmAgency[]>([]);
  const [locations, setLocations] = useState<CrmLocation[]>([]);
  const [activeLocationId, setActiveLocationId] = useState<string | null>(null);
  const [pinnedLocationIds, setPinnedLocationIds] = useState<string[]>([]);
  const [defaultLocationId, setDefaultLocationId] = useState<string | null>(null);
  const [wallet, setWallet] = useState<CrmWallet | null>(null);
  const [onboarding, setOnboarding] = useState<CrmOnboardingState | null>(null);

  const [notifications, setNotifications] = useState<ShellNotification[]>([]);
  const [changelog, setChangelog] = useState<ShellChangelogEntry[]>([]);
  const [shellError, setShellError] = useState<string | null>(null);
  const [shellReloadTick, setShellReloadTick] = useState(0);

  const [searchOpen, setSearchOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<ShellActiveOverlay>(null);

  const [impersonationState, setImpersonationState] = useState<{
    restoreToken: string;
    impersonatorName: string;
  } | null>(null);

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === activeLocationId) ?? locations[0] ?? null,
    [locations, activeLocationId]
  );

  const activeAgency = useMemo(() => {
    if (activeLocation) {
      return agencies.find((a) => a.id === activeLocation.agencyId) ?? agencies[0] ?? null;
    }
    return agencies[0] ?? null;
  }, [agencies, activeLocation]);

  const canAccessAgency = isSystemAdmin || agencies.length > 0;

  const pushBrowserUrl = useCallback((fullPath: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== fullPath) {
      window.history.pushState(null, '', fullPath);
    }
  }, []);

  const syncFromPathname = useCallback(
    (pathname: string) => {
      const normalized = pathname.replace(/\/+$/, '') || '/';
      if (normalized === '/v2/agency' || normalized.startsWith('/v2/agency/')) {
        const sub = normalized.replace('/v2/agency', '') || '/dashboard';
        const resolved = resolveAgencyRoute(sub);
        setMode(resolved.mode);
        setActiveSubPath(resolved.canonicalSubPath);
        if (resolved.mode === 'agency_settings' && resolved.settingKey) {
          setActiveAgencySetting(resolved.settingKey);
        } else {
          setActiveAgencyModule(resolved.moduleKey);
        }
        return;
      }
      const locMatch = normalized.match(/^\/v2\/location\/([^/]+)(\/.*)?$/);
      if (locMatch) {
        const locId = locMatch[1];
        const sub = locMatch[2] || '/dashboard';
        const resolved = resolveSubAccountRoute(sub);
        setActiveLocationId(locId);
        setMode(resolved.mode);
        setActiveSubPath(resolved.canonicalSubPath);
        if (resolved.mode === 'sub_account_settings' && resolved.settingKey) {
          setActiveSubSetting(resolved.settingKey);
        } else {
          setActiveSubModule(resolved.moduleKey);
        }
      }
    },
    []
  );

  // Persist sidebar collapsed state
  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync browser back/forward
  useEffect(() => {
    const onPopState = () => syncFromPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [syncFromPathname]);

  // Initial MFA redirect if enforced
  useEffect(() => {
    if (requireAdminMfaSetup && activeLocation?.id) {
      setMode('sub_account_settings');
      setActiveSubSetting('my_profile');
      setActiveSubPath('/settings/profile');
    }
  }, [requireAdminMfaSetup, activeLocation?.id]);

  // Load agencies, locations, preferences
  useEffect(() => {
    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };

    void (async () => {
      try {
        const [agRes, locRes, prefRes] = await Promise.all([
          apiFetch('/api/v1/agencies', { headers, signal: controller.signal }),
          apiFetch('/api/v1/locations', { headers, signal: controller.signal }),
          apiFetch('/api/v1/locations/preferences', { headers, signal: controller.signal }),
        ]);

        if (!agRes.ok && !locRes.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar agências e subcontas.'
              : locale === 'es'
                ? 'Error al cargar agencias y subcuentas.'
                : 'Failed to load agencies and sub-accounts.'
          );
        }

        const [agData, locData, prefData] = await Promise.all([
          agRes.ok ? agRes.json() : Promise.resolve({ agencies: [] }),
          locRes.ok ? locRes.json() : Promise.resolve({ locations: [] }),
          prefRes.ok
            ? prefRes.json()
            : Promise.resolve({ pinnedLocationIds: [], defaultLocationId: null }),
        ]);

        if (controller.signal.aborted) return;
        setShellError(null);
        const agList = (agData?.agencies ?? []) as CrmAgency[];
        const locList = (locData?.locations ?? []) as CrmLocation[];
        const pinned = (prefData?.pinnedLocationIds ?? []) as string[];
        const defId = (prefData?.defaultLocationId ?? null) as string | null;

        setAgencies(agList);
        setLocations(locList);
        setPinnedLocationIds(pinned);
        setDefaultLocationId(defId);

        const pathMatch = window.location.pathname.match(/^\/v2\/location\/([^/]+)/);
        const preferred =
          (pathMatch && locList.find((l) => l.id === pathMatch[1])?.id) ||
          (defId && locList.find((l) => l.id === defId)?.id) ||
          locList[0]?.id ||
          null;
        setActiveLocationId(preferred);

        if (window.location.pathname.startsWith('/v2/')) {
          syncFromPathname(window.location.pathname);
        } else if (preferred) {
          pushBrowserUrl(`/v2/location/${preferred}/dashboard`);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        setShellError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de conexão ao carregar o workspace.'
              : locale === 'es'
                ? 'Error de conexión al cargar el workspace.'
                : 'Connection error while loading workspace.'
          )
        );
      }
    })();

    return () => {
      controller.abort();
    };
  }, [token, locale, shellReloadTick, syncFromPathname, pushBrowserUrl]);

  // Load wallet & onboarding for active location
  useEffect(() => {
    if (!activeLocationId) return;
    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };
    void (async () => {
      try {
        const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(activeLocationId)}`, {
          headers,
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar dados da subconta ativa.'
              : locale === 'es'
                ? 'Error al cargar datos de la subcuenta activa.'
                : 'Failed to load active sub-account details.'
          );
        }
        const data = await res.json();
        if (controller.signal.aborted || !data) return;
        setWallet(data.wallet ?? null);
        setOnboarding(data.onboarding ?? null);
      } catch (err) {
        if (isAbortError(err)) return;
        setShellError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro ao sincronizar saldo e onboarding.'
              : locale === 'es'
                ? 'Error al sincronizar saldo y onboarding.'
                : 'Error syncing wallet and onboarding.'
          )
        );
      }
    })();
    return () => {
      controller.abort();
    };
  }, [token, activeLocationId, locale, shellReloadTick]);

  // Load notifications & changelog
  useEffect(() => {
    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };
    void (async () => {
      try {
        const [nRes, cRes] = await Promise.all([
          apiFetch(`/api/v1/notifications?locale=${encodeURIComponent(locale)}`, {
            headers,
            signal: controller.signal,
          }),
          apiFetch(`/api/v1/changelog?locale=${encodeURIComponent(locale)}`, {
            headers,
            signal: controller.signal,
          }),
        ]);
        const [nData, cData] = await Promise.all([
          nRes.ok ? nRes.json() : Promise.resolve({ notifications: [] }),
          cRes.ok ? cRes.json() : Promise.resolve({ entries: [] }),
        ]);
        if (controller.signal.aborted) return;
        setNotifications(nData?.notifications ?? []);
        setChangelog(cData?.entries ?? []);
      } catch (err) {
        if (isAbortError(err)) return;
        setShellError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Não foi possível carregar notificações.'
              : locale === 'es'
                ? 'No se pudieron cargar las notificaciones.'
                : 'Could not load notifications.'
          )
        );
      }
    })();
    return () => {
      controller.abort();
    };
  }, [token, locale, shellReloadTick]);

  const handleTogglePin = (locationId: string, pinned: boolean) => {
    const previous = pinnedLocationIds;
    setPinnedLocationIds((prev) =>
      pinned ? Array.from(new Set([...prev, locationId])) : prev.filter((id) => id !== locationId)
    );
    void apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/pin`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pinned }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('pin_failed');
      })
      .catch(() => {
        setPinnedLocationIds(previous);
        setShellError(
          locale === 'pt-BR'
            ? 'Não foi possível salvar subconta fixada.'
            : locale === 'es'
              ? 'No se pudo guardar la subcuenta fijada.'
              : 'Could not save pinned sub-account.'
        );
      });
  };

  const handleSetDefaultHome = (locationId: string) => {
    const previous = defaultLocationId;
    setDefaultLocationId(locationId);
    void apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/default`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('default_failed');
      })
      .catch(() => {
        setDefaultLocationId(previous);
        setShellError(
          locale === 'pt-BR'
            ? 'Não foi possível definir a subconta padrão.'
            : locale === 'es'
              ? 'No se pudo definir la subcuenta predeterminada.'
              : 'Could not set default sub-account.'
        );
      });
  };

  const handleSelectLocation = (locationId: string) => {
    setActiveLocationId(locationId);
    setMode('sub_account');
    setActiveSubModule('dashboard');
    setActiveSubPath('/dashboard');
    setMobileOpen(false);
    pushBrowserUrl(`/v2/location/${locationId}/dashboard`);
  };

  const handleSwitchToAgency = () => {
    setMode('agency');
    setActiveAgencyModule('agency_dashboard');
    setActiveSubPath('/dashboard');
    setMobileOpen(false);
    pushBrowserUrl('/v2/agency/dashboard');
  };

  const handleSelectSubModule = (key: CrmModuleKey) => {
    const locId = activeLocation?.id || 'default';
    if (key === 'settings') {
      setMode('sub_account_settings');
      setActiveSubSetting('business_profile');
      setActiveSubPath('/settings/company');
      setMobileOpen(false);
      pushBrowserUrl(`/v2/location/${locId}/settings/company`);
      return;
    }
    const mod = SUB_ACCOUNT_NAV_MODULES.find((m) => m.key === key);
    const nextPath = mod?.path || '/dashboard';
    setMode('sub_account');
    setActiveSubModule(key);
    setActiveSubPath(nextPath);
    setMobileOpen(false);
    pushBrowserUrl(`/v2/location/${locId}${nextPath}`);
  };

  const handleSelectSubSetting = (key: SubAccountSettingsKey) => {
    const locId = activeLocation?.id || 'default';
    const item = SUB_ACCOUNT_SETTINGS_NAV.find((s) => s.key === key);
    const nextPath = item?.path || '/settings/company';
    setMode('sub_account_settings');
    setActiveSubSetting(key);
    setActiveSubPath(nextPath);
    setMobileOpen(false);
    pushBrowserUrl(`/v2/location/${locId}${nextPath}`);
  };

  const handleSelectAgencyModule = (key: CrmAgencyModuleKey) => {
    const mod = AGENCY_NAV_MODULES.find((m) => m.key === key);
    const nextPath = mod?.path || '/dashboard';
    setMode('agency');
    setActiveAgencyModule(key);
    setActiveSubPath(nextPath);
    setMobileOpen(false);
    pushBrowserUrl(`/v2/agency${nextPath}`);
  };

  const handleSelectAgencySetting = (key: AgencySettingsKey) => {
    const item = AGENCY_SETTINGS_NAV.find((s) => s.key === key);
    const nextPath = item?.path || '/settings/profile';
    setMode('agency_settings');
    setActiveAgencySetting(key);
    setActiveSubPath(nextPath);
    setMobileOpen(false);
    pushBrowserUrl(`/v2/agency${nextPath}`);
  };

  const handleGoBackFromSettings = () => {
    if (mode === 'agency_settings') {
      handleSelectAgencyModule('agency_dashboard');
    } else {
      handleSelectSubModule('dashboard');
    }
  };

  const handleNavigateFullPath = (fullPath: string) => {
    pushBrowserUrl(fullPath);
    syncFromPathname(fullPath);
  };

  const handleNavigateSubPath = (subPath: string) => {
    if (mode === 'agency' || mode === 'agency_settings') {
      handleNavigateFullPath(`/v2/agency${subPath}`);
    } else {
      const locId = activeLocation?.id || 'default';
      handleNavigateFullPath(`/v2/location/${locId}${subPath}`);
    }
  };

  const handleMarkAllRead = () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void apiFetch('/api/v1/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('read_all_failed');
      })
      .catch(() => {
        setNotifications(previous);
        setShellError(
          locale === 'pt-BR'
            ? 'Não foi possível marcar notificações como lidas.'
            : locale === 'es'
              ? 'No se pudieron marcar las notificaciones como leídas.'
              : 'Could not mark notifications as read.'
        );
      });
  };

  const handleExitImpersonation = async () => {
    if (!impersonationState) return;
    try {
      const res = await apiFetch('/api/v1/auth/impersonate/exit', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ restoreToken: impersonationState.restoreToken }),
      });
      if (!res.ok) {
        setShellError(
          locale === 'pt-BR'
            ? 'Falha ao encerrar impersonação.'
            : locale === 'es'
              ? 'Error al finalizar la suplantación.'
              : 'Failed to exit impersonation.'
        );
        return;
      }
      const data = (await res.json()) as { token: string; user: User };
      setImpersonationState(null);
      setShellError(null);
      onTokenUpdated(data.token);
      onUserUpdated(data.user);
    } catch (err) {
      setShellError(
        getErrorMessage(
          err,
          locale === 'pt-BR'
            ? 'Erro de rede ao encerrar impersonação.'
            : locale === 'es'
              ? 'Error de red al finalizar la suplantación.'
              : 'Network error while exiting impersonation.'
        )
      );
    }
  };

  // Compute header title & Top Sub-Nav tabs
  const headerMeta = useMemo(() => {
    if (mode === 'sub_account') {
      const mod = SUB_ACCOUNT_NAV_MODULES.find((m) => m.key === activeSubModule);
      return {
        title: t.subAccountModules[activeSubModule],
        tabs: mod?.tabs ?? [],
      };
    }
    if (mode === 'sub_account_settings') {
      return {
        title: t.subAccountSettings[activeSubSetting],
        tabs: [],
      };
    }
    if (mode === 'agency') {
      const mod = AGENCY_NAV_MODULES.find((m) => m.key === activeAgencyModule);
      return {
        title: t.agencyModules[activeAgencyModule],
        tabs: mod?.tabs ?? [],
      };
    }
    return {
      title: t.agencySettings[activeAgencySetting],
      tabs: [],
    };
  }, [mode, activeSubModule, activeSubSetting, activeAgencyModule, activeAgencySetting, t]);

  const userInitials = (user.name || user.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const onboardingIncomplete = onboarding ? onboarding.completedAt === null : true;

  // Render active main content, preserving all existing Kore-Base views!
  const renderMainContent = () => {
    if (
      (mode === 'sub_account' || mode === 'sub_account_settings') &&
      !activeLocation?.id &&
      locations.length === 0
    ) {
      return (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <div className="w-5 h-5 rounded-full border-2 border-slate-300 border-t-blue-600 animate-spin" />
          <span>
            {locale === 'es'
              ? 'Cargando espacio de trabajo...'
              : locale === 'en'
                ? 'Loading workspace...'
                : 'Carregando espaço de trabalho...'}
          </span>
        </div>
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'launchpad' && activeLocation?.id) {
      return (
        <AskAiOnboardingView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          userInitials={userInitials}
          isSystemAdmin={isSystemAdmin}
          onWalletUpdated={setWallet}
          onOnboardingUpdated={setOnboarding}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'dashboard') {
      if (activeSubPath === '/dashboard/system') {
        return <DashboardView token={token} user={user} locale={locale} />;
      }
      if (activeLocation?.id) {
        return (
          <GhlDashboardView
            token={token}
            locationId={activeLocation.id}
            locale={locale}
            onNavigateSubPath={handleNavigateSubPath}
          />
        );
      }
    }

    if (mode === 'sub_account' && activeSubModule === 'contacts' && activeLocation?.id) {
      if (activeSubPath.startsWith('/contacts/detail/')) {
        const contactId = activeSubPath.replace('/contacts/detail/', '').split('/')[0];
        return (
          <ContactDetail360View
            token={token}
            locationId={activeLocation.id}
            contactId={contactId}
            locale={locale}
            onBack={() => handleNavigateSubPath('/contacts/smart_list/All')}
          />
        );
      }
      return (
        <ContactsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'opportunities' && activeLocation?.id) {
      return (
        <OpportunitiesModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'calendars' && activeLocation?.id) {
      return (
        <CalendarsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'conversations' && activeLocation?.id) {
      return (
        <ConversationsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'payments' && activeLocation?.id) {
      return (
        <PaymentsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'automation' && activeLocation?.id) {
      return (
        <AutomationModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'ai_studio' && activeLocation?.id) {
      return (
        <AiStudioView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'ai_agents' && activeLocation?.id) {
      return (
        <AiAgentsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'marketing' && activeLocation?.id) {
      return (
        <MarketingModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'sites' && activeLocation?.id) {
      return (
        <SitesModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'memberships' && activeLocation?.id) {
      return (
        <MembershipsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'media_storage' && activeLocation?.id) {
      return (
        <MediaStorageModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'reputation' && activeLocation?.id) {
      return (
        <ReputationModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'reporting' && activeLocation?.id) {
      return (
        <ReportingModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account' && activeSubModule === 'app_marketplace' && activeLocation?.id) {
      return (
        <MarketplaceModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          activeSubPath={activeSubPath}
          onNavigateSubPath={handleNavigateSubPath}
        />
      );
    }

    if (mode === 'sub_account_settings' && activeLocation?.id) {
      if (activeSubSetting === 'calendars') {
        return (
          <CalendarsModuleView
            token={token}
            locationId={activeLocation.id}
            locale={locale}
            activeSubPath={activeSubPath}
            onNavigateSubPath={handleNavigateSubPath}
            forceTab="settings"
          />
        );
      }
      if (activeSubSetting === 'opportunities_pipelines') {
        return (
          <OpportunitiesModuleView
            token={token}
            locationId={activeLocation.id}
            locale={locale}
            activeSubPath={activeSubPath}
            onNavigateSubPath={handleNavigateSubPath}
            forceTab="pipelines"
          />
        );
      }
      if (activeSubSetting === 'domains_redirects') {
        return (
          <SitesModuleView
            token={token}
            locationId={activeLocation.id}
            locale={locale}
            activeSubPath={activeSubPath}
            onNavigateSubPath={handleNavigateSubPath}
            forceTab="settings"
          />
        );
      }
      const item = SUB_ACCOUNT_SETTINGS_NAV.find((s) => s.key === activeSubSetting);
      if (item?.koreView === 'profile') {
        return (
          <ProfileView
            token={token}
            user={user}
            locale={locale}
            requireAdminMfaSetup={requireAdminMfaSetup}
            onUserUpdated={onUserUpdated}
            onLocaleChange={onLocaleChange}
            onTokenUpdated={onTokenUpdated}
          />
        );
      }
      if (item?.koreView === 'users' && isSystemAdmin) {
        return <UsersManagementView token={token} currentUser={user} locale={locale} />;
      }
      if (item?.koreView === 'workspace') {
        return <WorkspaceView token={token} user={user} locale={locale} />;
      }
      if (item?.koreView === 'settings' && isSystemAdmin) {
        return <SettingsView token={token} locale={locale} />;
      }
      if (item?.koreView === 'ai_engine') {
        if (isSystemAdmin) {
          return <AiEngineSettingsView token={token} locale={locale} />;
        }
        return (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2 max-w-lg mx-auto mt-10">
            <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">
              {locale === 'es'
                ? 'Acceso restringido al Administrador del Sistema'
                : locale === 'en'
                  ? 'System Administrator Access Required'
                  : 'Acesso restrito ao Administrador do Sistema'}
            </h2>
            <p className="text-xs text-slate-500">
              {locale === 'es'
                ? 'Solo los administradores de la plataforma pueden gestionar el Motor de IA (HubAgy y OpenRouter).'
                : locale === 'en'
                  ? 'Only platform administrators can manage the System AI Engine (HubAgy & OpenRouter).'
                  : 'Apenas administradores da plataforma podem gerenciar o Motor de IA (HubAgy e OpenRouter).'}
            </p>
          </div>
        );
      }
      return (
        <SubAccountSettingsModuleView
          token={token}
          locationId={activeLocation.id}
          locale={locale}
          settingKey={activeSubSetting}
          onOpenBrandBoards={() => handleNavigateSubPath('/marketing/brand-boards')}
        />
      );
    }

    if (mode === 'agency' && activeAgency?.id) {
      const firstName = (user.name || user.email || 'Admin').trim().split(/\s+/)[0];
      return (
        <AgencyViewModule
          token={token}
          agencyId={activeAgency.id}
          locale={locale}
          moduleKey={activeAgencyModule}
          userFirstName={firstName}
          userInitials={userInitials}
          isSystemAdmin={isSystemAdmin}
          onSwitchToLocation={handleSelectLocation}
          onNavigateModule={handleSelectAgencyModule}
          onNavigateSetting={handleSelectAgencySetting}
        />
      );
    }

    if (mode === 'agency_settings') {
      const item = AGENCY_SETTINGS_NAV.find((s) => s.key === activeAgencySetting);
      if (item?.koreView === 'profile') {
        return (
          <ProfileView
            token={token}
            user={user}
            locale={locale}
            requireAdminMfaSetup={requireAdminMfaSetup}
            onUserUpdated={onUserUpdated}
            onLocaleChange={onLocaleChange}
            onTokenUpdated={onTokenUpdated}
          />
        );
      }
      if (item?.koreView === 'users' && isSystemAdmin) {
        return <UsersManagementView token={token} currentUser={user} locale={locale} />;
      }
      if (item?.koreView === 'workspace') {
        return <WorkspaceView token={token} user={user} locale={locale} />;
      }
      if (item?.koreView === 'settings' && isSystemAdmin) {
        return <SettingsView token={token} locale={locale} />;
      }
      if (item?.koreView === 'ai_engine') {
        if (isSystemAdmin) {
          return <AiEngineSettingsView token={token} locale={locale} />;
        }
        return (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2 max-w-lg mx-auto mt-10">
            <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">
              {locale === 'es'
                ? 'Acceso restringido al Administrador del Sistema'
                : locale === 'en'
                  ? 'System Administrator Access Required'
                  : 'Acesso restrito ao Administrador do Sistema'}
            </h2>
            <p className="text-xs text-slate-500">
              {locale === 'es'
                ? 'Solo los administradores de la plataforma pueden gestionar el Motor de IA (HubAgy y OpenRouter).'
                : locale === 'en'
                  ? 'Only platform administrators can manage the System AI Engine (HubAgy & OpenRouter).'
                  : 'Apenas administradores da plataforma podem gerenciar o Motor de IA (HubAgy e OpenRouter).'}
            </p>
          </div>
        );
      }
      if (activeAgency?.id) {
        return (
          <AgencySettingsModuleView
            token={token}
            agencyId={activeAgency.id}
            locale={locale}
            settingKey={activeAgencySetting}
          />
        );
      }
    }

    const activeTabDef = headerMeta.tabs.find((tb) => tb.path === activeSubPath);
    const activeTabLabel = activeTabDef
      ? t.subNav[activeTabDef.labelKey] || activeTabDef.fallbackLabel
      : undefined;

    const fullPathDisplay =
      mode === 'agency' || mode === 'agency_settings'
        ? `/v2/agency${activeSubPath}`
        : `/v2/location/${activeLocation?.id || 'default'}${activeSubPath}`;

    return (
      <CrmModulePlaceholder
        locale={locale}
        title={headerMeta.title}
        activeTabLabel={activeTabLabel}
        activePath={fullPathDisplay}
        scopeLabel={
          mode === 'agency' || mode === 'agency_settings'
            ? activeAgency?.name || t.agencyView
            : activeLocation?.friendlyName || activeAgency?.name || t.brandName
        }
        onOpenSettings={
          mode === 'sub_account'
            ? () => handleSelectSubModule('settings')
            : mode === 'agency'
              ? () => {
                  setMode('agency_settings');
                  setActiveAgencySetting('company');
                  setActiveSubPath('/settings/company');
                  pushBrowserUrl('/v2/agency/settings/company');
                }
              : undefined
        }
        onOpenKoreDashboard={() => {
          const locId = activeLocation?.id || 'default';
          handleNavigateFullPath(`/v2/location/${locId}/dashboard/system`);
        }}
      />
    );
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-slate-50 text-slate-900">
      <GhlSidebar
        mode={mode}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        locale={locale}
        agencyName={activeAgency?.name || t.brandName}
        locations={locations}
        activeLocation={activeLocation}
        pinnedLocationIds={pinnedLocationIds}
        defaultLocationId={defaultLocationId}
        canAccessAgency={canAccessAgency}
        isSystemAdmin={isSystemAdmin}
        onboardingIncomplete={onboardingIncomplete}
        activeSubModule={activeSubModule}
        activeSubSetting={activeSubSetting}
        activeAgencyModule={activeAgencyModule}
        activeAgencySetting={activeAgencySetting}
        onToggleCollapse={handleToggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
        onSelectLocation={handleSelectLocation}
        onTogglePin={handleTogglePin}
        onSetDefaultHome={handleSetDefaultHome}
        onSwitchToAgency={handleSwitchToAgency}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenQuickActions={() => setQuickActionsOpen((prev) => !prev)}
        onSelectSubModule={handleSelectSubModule}
        onSelectSubSetting={handleSelectSubSetting}
        onSelectAgencyModule={handleSelectAgencyModule}
        onSelectAgencySetting={handleSelectAgencySetting}
        onGoBackFromSettings={handleGoBackFromSettings}
        onEnterAgencySettings={() => {
          setMode('agency_settings');
          setActiveAgencySetting('my_profile');
          setActiveSubPath('/settings/profile');
          setMobileOpen(false);
          pushBrowserUrl('/v2/agency/settings/profile');
        }}
      />

      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        {impersonationState && (
          <div className="px-4 py-1.5 bg-amber-500 text-slate-950 text-xs font-semibold flex items-center justify-between gap-2 shrink-0 z-40">
            <div className="flex items-center gap-2 truncate">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {t.profileMenu.impersonatingBanner} {user.email}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleExitImpersonation()}
              className="px-2.5 py-0.5 rounded bg-slate-950 text-white hover:bg-slate-800 text-[11px] font-semibold cursor-pointer shrink-0"
            >
              {t.profileMenu.switchBack}
            </button>
          </div>
        )}

        {shellError && (
          <div
            role="alert"
            className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2 shrink-0 z-30"
          >
            <span className="font-medium truncate">{shellError}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShellError(null);
                  setShellReloadTick((n) => n + 1);
                }}
                className="px-2.5 py-0.5 rounded bg-rose-600 text-white hover:bg-rose-700 text-[11px] font-semibold cursor-pointer"
              >
                {locale === 'pt-BR' ? 'Tentar novamente' : locale === 'es' ? 'Reintentar' : 'Retry'}
              </button>
              <button
                type="button"
                onClick={() => setShellError(null)}
                className="px-2 py-0.5 rounded border border-rose-300 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <GhlHeader
          locale={locale}
          title={headerMeta.title}
          tabs={headerMeta.tabs}
          activeSubPath={activeSubPath}
          walletBalanceFormatted={formatWalletPill(wallet)}
          unreadNotifications={unreadNotifications}
          userInitials={userInitials}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onSelectTabPath={handleNavigateSubPath}
          onOpenWallet={() => setActiveOverlay((p) => (p === 'wallet' ? null : 'wallet'))}
          onOpenDialer={() => setActiveOverlay((p) => (p === 'dialer' ? null : 'dialer'))}
          onOpenAskAi={() => setActiveOverlay((p) => (p === 'ask_ai' ? null : 'ask_ai'))}
          onOpenChangelog={() => setActiveOverlay((p) => (p === 'changelog' ? null : 'changelog'))}
          onOpenNotifications={() =>
            setActiveOverlay((p) => (p === 'notifications' ? null : 'notifications'))
          }
          onOpenProfileMenu={() => setActiveOverlay((p) => (p === 'profile' ? null : 'profile'))}
        />

        <main
          className={
            (mode === 'agency' &&
              (activeAgencyModule === 'launchpad' || activeAgencyModule === 'ask_ai_agency')) ||
            (mode === 'sub_account' && activeSubModule === 'launchpad') ||
            (mode === 'sub_account' &&
              activeSubModule === 'calendars' &&
              !activeSubPath.startsWith('/calendars/appointments') &&
              !activeSubPath.startsWith('/settings/calendars'))
              ? 'flex-1 overflow-y-auto bg-white'
              : 'flex-1 overflow-y-auto px-3 sm:px-4 py-4 sm:py-5'
          }
        >
          <div
            className={
              (mode === 'agency' &&
                (activeAgencyModule === 'launchpad' || activeAgencyModule === 'ask_ai_agency')) ||
              (mode === 'sub_account' && activeSubModule === 'launchpad') ||
              (mode === 'sub_account' &&
                activeSubModule === 'calendars' &&
                !activeSubPath.startsWith('/calendars/appointments') &&
                !activeSubPath.startsWith('/settings/calendars'))
                ? 'w-full min-h-full'
                : 'w-full'
            }
          >
            <ModuleErrorBoundary
              locale={locale}
              resetKey={`${mode}:${activeLocation?.id || ''}:${activeSubModule}:${activeSubSetting}:${activeAgencyModule}:${activeAgencySetting}:${activeSubPath}`}
            >
              <Suspense
                fallback={
                  <div className="py-16 text-center text-xs font-mono text-slate-500">
                    Loading workspace module...
                  </div>
                }
              >
                {renderMainContent()}
              </Suspense>
            </ModuleErrorBoundary>
          </div>
        </main>
      </div>

      <CommandPaletteModal
        open={searchOpen}
        token={token}
        locationId={activeLocation?.id || ''}
        locale={locale}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigateFullPath}
      />

      <QuickActionsPopover
        open={quickActionsOpen}
        locale={locale}
        locationName={activeLocation?.friendlyName || t.brandName}
        onClose={() => setQuickActionsOpen(false)}
      />

      <ShellDrawers
        activeOverlay={activeOverlay}
        locale={locale}
        token={token}
        user={user}
        locationId={activeLocation?.id || null}
        wallet={wallet}
        canImpersonate={canAccessAgency}
        notifications={notifications}
        changelog={changelog}
        onClose={() => setActiveOverlay(null)}
        onLocaleChange={onLocaleChange}
        onMarkAllRead={handleMarkAllRead}
        onOpenFullWallet={() => handleSelectSubSetting('billing')}
        onOpenFullAskAi={() => handleSelectSubModule('launchpad')}
        onOpenKoreProfile={() => handleSelectSubSetting('my_profile')}
        onOpenKoreDashboard={() => {
          const locId = activeLocation?.id || 'default';
          handleNavigateFullPath(`/v2/location/${locId}/dashboard/system`);
        }}
        onNavigateSubPath={handleNavigateSubPath}
        onImpersonated={(data) => {
          setImpersonationState({
            restoreToken: data.restoreToken,
            impersonatorName: data.impersonator.name,
          });
          onTokenUpdated(data.token);
          onUserUpdated(data.user);
        }}
        onSignOut={onSignOut}
      />
    </div>
  );
}
