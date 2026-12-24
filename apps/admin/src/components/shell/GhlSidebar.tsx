import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Home,
  Pin,
  Search,
  Settings,
  X,
  Zap,
} from 'lucide-react';
import {
  AGENCY_NAV_MODULES,
  AGENCY_SETTINGS_NAV,
  AgencySettingsKey,
  CrmAgencyModuleKey,
  CrmLocation,
  CrmModuleKey,
  Locale,
  SUB_ACCOUNT_NAV_MODULES,
  SUB_ACCOUNT_SETTINGS_NAV,
  ShellViewMode,
  SubAccountSettingsKey,
  getCrmShellTranslations,
} from '@kore-base/shared';
import { ShellIcon } from './shellIcons';

interface GhlSidebarProps {
  mode: ShellViewMode;
  collapsed: boolean;
  mobileOpen: boolean;
  locale: Locale;
  agencyName: string;
  locations: CrmLocation[];
  activeLocation: CrmLocation | null;
  pinnedLocationIds: string[];
  defaultLocationId: string | null;
  canAccessAgency: boolean;
  isSystemAdmin: boolean;
  onboardingIncomplete: boolean;
  activeSubModule: CrmModuleKey;
  activeSubSetting: SubAccountSettingsKey;
  activeAgencyModule: CrmAgencyModuleKey;
  activeAgencySetting: AgencySettingsKey;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectLocation: (locationId: string) => void;
  onTogglePin: (locationId: string, pinned: boolean) => void;
  onSetDefaultHome: (locationId: string) => void;
  onSwitchToAgency: () => void;
  onOpenSearch: () => void;
  onOpenQuickActions: () => void;
  onSelectSubModule: (key: CrmModuleKey) => void;
  onSelectSubSetting: (key: SubAccountSettingsKey) => void;
  onSelectAgencyModule: (key: CrmAgencyModuleKey) => void;
  onSelectAgencySetting: (key: AgencySettingsKey) => void;
  onGoBackFromSettings: () => void;
  onEnterAgencySettings: () => void;
}

export function GhlSidebar({
  mode,
  collapsed,
  mobileOpen,
  locale,
  agencyName,
  locations,
  activeLocation,
  pinnedLocationIds,
  defaultLocationId,
  canAccessAgency,
  isSystemAdmin,
  onboardingIncomplete,
  activeSubModule,
  activeSubSetting,
  activeAgencyModule,
  activeAgencySetting,
  onToggleCollapse,
  onCloseMobile,
  onSelectLocation,
  onTogglePin,
  onSetDefaultHome,
  onSwitchToAgency,
  onOpenSearch,
  onOpenQuickActions,
  onSelectSubModule,
  onSelectSubSetting,
  onSelectAgencyModule,
  onSelectAgencySetting,
  onGoBackFromSettings,
  onEnterAgencySettings,
}: GhlSidebarProps) {
  const t = getCrmShellTranslations(locale);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [accountQuery, setAccountQuery] = useState('');

  const isAgencyMode = mode === 'agency' || mode === 'agency_settings';

  const sortedFilteredLocations = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    const list = locations.filter((loc) => {
      if (!q) return true;
      return (
        loc.friendlyName.toLowerCase().includes(q) ||
        loc.id.toLowerCase().includes(q) ||
        (loc.address?.city || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aHome = a.id === defaultLocationId ? 1 : 0;
      const bHome = b.id === defaultLocationId ? 1 : 0;
      if (aHome !== bHome) return bHome - aHome;
      const aPin = pinnedLocationIds.includes(a.id) ? 1 : 0;
      const bPin = pinnedLocationIds.includes(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return a.friendlyName.localeCompare(b.friendlyName);
    });
  }, [locations, accountQuery, defaultLocationId, pinnedLocationIds]);

  const topSubModules = useMemo(
    () => SUB_ACCOUNT_NAV_MODULES.filter((m) => m.group === 'top'),
    []
  );
  const coreSubModules = useMemo(
    () => SUB_ACCOUNT_NAV_MODULES.filter((m) => m.group === 'core'),
    []
  );

  const subSettingsGrouped = useMemo(() => {
    const visible = SUB_ACCOUNT_SETTINGS_NAV.filter((s) => !s.adminOnly || isSystemAdmin);
    const myBusiness = visible.filter((s) => s.group === 'my_business');
    const businessServices = visible.filter((s) => s.group === 'business_services');
    const otherSettings = visible.filter((s) => s.group === 'other_settings');
    return { myBusiness, businessServices, otherSettings };
  }, [isSystemAdmin]);

  const visibleAgencySettings = useMemo(
    () => AGENCY_SETTINGS_NAV.filter((s) => !s.adminOnly || isSystemAdmin),
    [isSystemAdmin]
  );

  const locationInitial = (activeLocation?.friendlyName || agencyName || 'C')
    .charAt(0)
    .toUpperCase();

  const formatLocationSubtitle = (loc: CrmLocation | null): string => {
    if (!loc) return agencyName;
    const cityState = [loc.address?.city, loc.address?.state].filter(Boolean).join(', ');
    if (cityState) return cityState;
    const country = loc.address?.country?.trim();
    if (country) return country;
    const cleanDomain = (loc.website || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/.*$/, '');
    if (cleanDomain) return cleanDomain;
    if (loc.niche?.trim()) return loc.niche.trim();
    if (loc.timezone?.trim()) return loc.timezone.replace(/_/g, ' ');
    return agencyName;
  };

  const renderSidebarInner = (isCompact: boolean) => (
    <div className="h-full flex flex-col bg-[#1e2430] text-slate-300 select-none relative">
      {/* Zone 1: White-label Logo */}
      <div className="h-[50px] px-3 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className={`flex items-center gap-2.5 min-w-0 ${isCompact ? 'justify-center w-full' : ''}`}>
          <div className="w-7 h-7 rounded-md bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
            CA
          </div>
          {!isCompact && (
            <span className="text-sm font-bold text-white tracking-tight truncate">
              {t.brandName}
            </span>
          )}
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={
              locale === 'pt-BR'
                ? 'Fechar barra lateral'
                : locale === 'es'
                  ? 'Cerrar barra lateral'
                  : 'Close sidebar'
            }
            className="lg:hidden p-1 text-slate-400 hover:text-white rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Zone 2: Location Switcher */}
      <div className="px-2.5 pt-2.5 shrink-0 relative">
        <button
          type="button"
          onClick={() => setSwitcherOpen((prev) => !prev)}
          title={isAgencyMode ? t.agencyView : activeLocation?.friendlyName || agencyName}
          className={`w-full flex items-center gap-2.5 rounded-lg bg-[#2a3142] hover:bg-[#323b50] border border-white/10 transition-colors cursor-pointer ${
            isCompact ? 'p-1.5 justify-center' : 'px-2.5 py-2'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
              isAgencyMode ? 'bg-indigo-500 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {isAgencyMode ? 'AG' : locationInitial}
          </div>
          {!isCompact && (
            <>
              <div className="flex-1 min-w-0 text-left">
                <div className={`font-semibold text-white ${isAgencyMode ? 'text-[11px] leading-tight line-clamp-2' : 'text-xs truncate'}`}>
                  {isAgencyMode ? t.clickHereToSwitch : activeLocation?.friendlyName || agencyName}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {isAgencyMode ? agencyName : formatLocationSubtitle(activeLocation)}
                </div>
              </div>
              <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </>
          )}
        </button>

        {/* Location Switcher Popover */}
        {switcherOpen && (
          <>
            <div
              className="fixed inset-0 z-[70]"
              onClick={() => setSwitcherOpen(false)}
              aria-hidden="true"
            />
            <div
              className="fixed left-14 lg:left-[232px] top-12 z-[80] w-[300px] max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
              style={{ left: mobileOpen ? '16px' : isCompact ? '64px' : '232px' }}
            >
              <div className="p-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={accountQuery}
                    onChange={(e) => setAccountQuery(e.target.value)}
                    placeholder={t.searchSubAccount}
                    className="flex-1 text-xs bg-transparent outline-none text-slate-900 placeholder:text-slate-400"
                    autoFocus
                  />
                </div>
              </div>

              {canAccessAgency && !isAgencyMode && (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToAgency();
                    setSwitcherOpen(false);
                  }}
                  className="w-full px-3 py-2.5 bg-blue-50 hover:bg-blue-100 border-b border-blue-100 flex items-center gap-2 text-xs font-semibold text-blue-700 transition-colors cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{t.switchToAgencyView}</span>
                </button>
              )}

              <div className="px-3 py-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase bg-slate-50 border-b border-slate-100">
                {t.allAccounts}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {sortedFilteredLocations.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-slate-500">
                    {t.noAccountsFound}
                  </div>
                ) : (
                  sortedFilteredLocations.map((loc) => {
                    const isActive = !isAgencyMode && activeLocation?.id === loc.id;
                    const isPinned = pinnedLocationIds.includes(loc.id);
                    const isDefault = defaultLocationId === loc.id;
                    return (
                      <div
                        key={loc.id}
                        className={`px-3 py-2 flex items-center gap-2 hover:bg-slate-50 transition-colors ${
                          isActive ? 'bg-blue-50/70' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLocation(loc.id);
                            setSwitcherOpen(false);
                          }}
                          className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-md bg-slate-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {loc.friendlyName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {loc.friendlyName}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {formatLocationSubtitle(loc)}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSetDefaultHome(loc.id)}
                            title={isDefault ? t.defaultHome : t.setDefaultHome}
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              isDefault
                                ? 'text-blue-600 bg-blue-50'
                                : 'text-slate-300 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Home className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePin(loc.id, !isPinned)}
                            title={isPinned ? t.unpinAccount : t.pinAccount}
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              isPinned
                                ? 'text-emerald-600 bg-emerald-50'
                                : 'text-slate-300 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Zone 3: Search (ctrlK) + Green Quick Actions Lightning Button */}
      <div className={`px-2.5 pt-2.5 pb-2 shrink-0 flex items-center gap-1.5 ${isCompact ? 'flex-col' : ''}`}>
        <button
          type="button"
          onClick={onOpenSearch}
          title={`${t.searchPlaceholder} (Ctrl+K)`}
          className={`flex items-center gap-2 rounded-lg bg-[#2a3142] hover:bg-[#343e54] text-slate-300 border border-white/10 transition-colors cursor-pointer ${
            isCompact ? 'w-8 h-8 justify-center' : 'flex-1 h-8 px-2.5 min-w-0'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {!isCompact && (
            <>
              <span className="flex-1 text-left text-xs text-slate-400 truncate">
                {t.searchPlaceholder}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
                ctrlK
              </span>
            </>
          )}
        </button>

        {!isAgencyMode && (
          <button
            type="button"
            onClick={onOpenQuickActions}
            title={t.quickActions}
            aria-label={t.quickActions}
            className="w-8 h-8 rounded-lg bg-[#16a34a] hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Zap className="w-4 h-4 fill-current" />
          </button>
        )}
      </div>

      {/* Zone 4: Scrollable Navigation Items */}
      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5" aria-label="CRM navigation">
        {mode === 'sub_account' && (
          <>
            {topSubModules.map((mod) => {
              const active = activeSubModule === mod.key;
              const label = t.subAccountModules[mod.key];
              const showOnboardingDot = mod.key === 'launchpad' && onboardingIncomplete;
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => onSelectSubModule(mod.key)}
                  title={label}
                  className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer relative ${
                    isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
                  } ${
                    active
                      ? 'bg-blue-600/20 text-white border border-blue-500/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <ShellIcon name={mod.iconName} className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="flex-1 text-left truncate">{label}</span>}
                  {showOnboardingDot && (
                    <span
                      className={`w-2 h-2 rounded-full bg-sky-400 shrink-0 ${
                        isCompact ? 'absolute top-1.5 right-2' : ''
                      }`}
                    />
                  )}
                </button>
              );
            })}

            <div className="my-2 border-t border-white/10" />

            {coreSubModules.map((mod) => {
              const active = activeSubModule === mod.key;
              const label = t.subAccountModules[mod.key];
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => onSelectSubModule(mod.key)}
                  title={label}
                  className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
                  } ${
                    active
                      ? 'bg-blue-600/20 text-white border border-blue-500/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <ShellIcon name={mod.iconName} className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="flex-1 text-left truncate">{label}</span>}
                  {!isCompact && mod.badge === 'beta' && (
                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
                      {t.badges.beta}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        )}

        {mode === 'sub_account_settings' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onGoBackFromSettings}
              className={`w-full flex items-center gap-2 rounded-md text-xs font-semibold text-slate-200 hover:bg-white/10 py-1.5 cursor-pointer ${
                isCompact ? 'justify-center px-0' : 'px-2.5'
              }`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {!isCompact && <span>{t.goBack}</span>}
            </button>

            {[
              { title: t.settingsGroups.my_business, items: subSettingsGrouped.myBusiness },
              { title: t.settingsGroups.business_services, items: subSettingsGrouped.businessServices },
              { title: t.settingsGroups.other_settings, items: subSettingsGrouped.otherSettings },
            ].map((group) => (
              <div key={group.title} className="space-y-0.5">
                {!isCompact && (
                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {group.title}
                  </div>
                )}
                {group.items.map((item) => {
                  const active = activeSubSetting === item.key;
                  const label = t.subAccountSettings[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelectSubSetting(item.key)}
                      title={label}
                      className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
                      } ${
                        active
                          ? 'bg-blue-600/20 text-white border border-blue-500/30'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                      }`}
                    >
                      <ShellIcon name={item.iconName} className="w-4 h-4 shrink-0" />
                      {!isCompact && <span className="flex-1 text-left truncate">{label}</span>}
                      {!isCompact && item.badge === 'new' && (
                        <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                          {t.badges.new}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {mode === 'agency' && (
          <div className="space-y-0.5">
            {AGENCY_NAV_MODULES.map((mod) => {
              const active = activeAgencyModule === mod.key;
              const label = t.agencyModules[mod.key];
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => onSelectAgencyModule(mod.key)}
                  title={label}
                  className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
                  } ${
                    active
                      ? 'bg-indigo-600/25 text-white border border-indigo-400/40'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <ShellIcon name={mod.iconName} className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="flex-1 text-left truncate">{label}</span>}
                  {!isCompact && mod.badge === 'new' && (
                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                      {t.badges.new}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {mode === 'agency_settings' && (
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={onGoBackFromSettings}
              className={`w-full flex items-center gap-2 rounded-md text-xs font-semibold text-slate-200 hover:bg-white/10 py-1.5 mb-2 cursor-pointer ${
                isCompact ? 'justify-center px-0' : 'px-2.5'
              }`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {!isCompact && <span>{t.goBack}</span>}
            </button>
            {!isCompact && (
              <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {t.settingsGroups.agency_core}
              </div>
            )}
            {visibleAgencySettings.map((item) => {
              const active = activeAgencySetting === item.key;
              const label = t.agencySettings[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectAgencySetting(item.key)}
                  title={label}
                  className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
                  } ${
                    active
                      ? 'bg-indigo-600/25 text-white border border-indigo-400/40'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <ShellIcon name={item.iconName} className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="flex-1 text-left truncate">{label}</span>}
                  {!isCompact && item.badge === 'new' && (
                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                      {t.badges.new}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Footer Settings Button (in Sub-Account & Agency modes) */}
      {(mode === 'sub_account' || mode === 'agency') && (
        <div className="p-2 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={
              mode === 'agency' ? onEnterAgencySettings : () => onSelectSubModule('settings')
            }
            title={t.subAccountModules.settings}
            className={`w-full flex items-center gap-2.5 rounded-md text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer ${
              isCompact ? 'justify-center px-0 py-2' : 'px-2.5 py-2'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!isCompact && <span>{t.subAccountModules.settings}</span>}
          </button>
        </div>
      )}

      {/* Floating Green Collapse Toggle Button (#10b981, 20px x 20px) — bottom-right edge matching GoHighLevel v2 */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? t.expandSidebar : t.collapseSidebar}
        title={collapsed ? t.expandSidebar : t.collapseSidebar}
        className="hidden lg:flex items-center justify-center w-5 h-5 rounded-full bg-[#10b981] hover:bg-emerald-400 text-white shadow-md absolute -right-2.5 bottom-3 z-40 transition-colors cursor-pointer"
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-dvh relative z-30 transition-[width] duration-200 ${
          collapsed ? 'w-[56px]' : 'w-[224px]'
        }`}
      >
        {renderSidebarInner(collapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[240px] max-w-[82vw] h-dvh shadow-2xl">
            {renderSidebarInner(false)}
          </aside>
        </div>
      )}
    </>
  );
}
