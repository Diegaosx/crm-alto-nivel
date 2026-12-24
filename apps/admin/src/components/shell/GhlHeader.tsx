import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Megaphone,
  Menu,
  Phone,
  Settings,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  Locale,
  SubNavTabDef,
  getCrmShellTranslations,
} from '@kore-base/shared';

interface GhlHeaderProps {
  locale: Locale;
  title: string;
  tabs: SubNavTabDef[];
  activeSubPath: string;
  walletBalanceFormatted: string;
  unreadNotifications: number;
  userInitials: string;
  onOpenMobileMenu: () => void;
  onSelectTabPath: (subPath: string) => void;
  onOpenWallet: () => void;
  onOpenDialer: () => void;
  onOpenAskAi: () => void;
  onOpenChangelog: () => void;
  onOpenNotifications: () => void;
  onOpenProfileMenu: () => void;
}

function resolveActiveHeaderTabKey(tabs: SubNavTabDef[], activeSubPath: string): string | null {
  const clean = (activeSubPath || '').replace(/\/+$/, '') || '/';
  // 1. Exact match on tab path or dropdown item path
  for (const tab of tabs) {
    if (tab.path === clean || tab.dropdown?.some((d) => d.path === clean)) {
      return tab.key;
    }
  }
  // 2. Longest prefix match across all tab/dropdown paths
  let bestKey: string | null = null;
  let bestLen = -1;
  for (const tab of tabs) {
    const candidates = [tab.path, ...(tab.dropdown?.map((d) => d.path) ?? [])];
    for (const candidate of candidates) {
      if (clean.startsWith(`${candidate}/`) && candidate.length > bestLen) {
        bestLen = candidate.length;
        bestKey = tab.key;
      }
    }
  }
  return bestKey;
}

export function GhlHeader({
  locale,
  title,
  tabs,
  activeSubPath,
  walletBalanceFormatted,
  unreadNotifications,
  userInitials,
  onOpenMobileMenu,
  onSelectTabPath,
  onOpenWallet,
  onOpenDialer,
  onOpenAskAi,
  onOpenChangelog,
  onOpenNotifications,
  onOpenProfileMenu,
}: GhlHeaderProps) {
  const t = getCrmShellTranslations(locale);
  const [openDropdown, setOpenDropdown] = useState<{ key: string; left: number } | null>(null);
  const activeTabKey = resolveActiveHeaderTabKey(tabs, activeSubPath);

  const openDropdownTab = openDropdown
    ? tabs.find((tab) => tab.key === openDropdown.key && tab.dropdown?.length)
    : undefined;

  return (
    <header className="h-[50px] shrink-0 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-3 z-30 relative">
      {/* Left: Mobile menu trigger + Active Module Title + Horizontal Top Sub-Nav */}
      <div className="flex items-center gap-3 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={
            locale === 'pt-BR' ? 'Abrir menu' : locale === 'es' ? 'Abrir menú' : 'Open menu'
          }
          className="lg:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap shrink-0 pr-1">
          {title}
        </h2>

        {tabs.length > 0 &&
          !(
            tabs.length === 1 &&
            !tabs[0].dropdown?.length &&
            !tabs[0].isSettingsGear &&
            (t.subNav[tabs[0].labelKey] || tabs[0].fallbackLabel).trim().toLowerCase() ===
              title.trim().toLowerCase()
          ) && (
          <nav
            className="flex items-center gap-1 h-[50px] shrink-0"
            aria-label="Module sub-navigation"
          >
            {tabs.map((tab) => {
              const label = t.subNav[tab.labelKey] || tab.fallbackLabel;
              const isActive = activeTabKey === tab.key;
              const hasDropdown = Boolean(tab.dropdown && tab.dropdown.length > 0);

              return (
                <div key={tab.key} className="relative h-full flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      if (hasDropdown) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const maxLeft = Math.max(12, window.innerWidth - 230);
                        setOpenDropdown((prev) =>
                          prev?.key === tab.key
                            ? null
                            : { key: tab.key, left: Math.min(rect.left, maxLeft) }
                        );
                      } else {
                        setOpenDropdown(null);
                        onSelectTabPath(tab.path);
                      }
                    }}
                    title={label}
                    className={`h-full px-2.5 inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#2563eb] border-[#2563eb] font-semibold'
                        : 'text-slate-600 border-transparent hover:text-slate-900'
                    }`}
                  >
                    {tab.isSettingsGear ? (
                      <Settings className="w-3.5 h-3.5" />
                    ) : (
                      <>
                        {tab.showSettingsIcon && <Settings className="w-3.5 h-3.5 opacity-80" />}
                        <span>{label}</span>
                      </>
                    )}
                    {tab.badge && (
                      <span className="px-1 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-100 text-emerald-700 leading-none">
                        {t.badges[tab.badge]}
                      </span>
                    )}
                    {hasDropdown && <ChevronDown className="w-3 h-3 opacity-70" />}
                  </button>
                </div>
              );
            })}
          </nav>
        )}
      </div>

      {openDropdown && openDropdownTab?.dropdown && (
        <>
          <div
            className="fixed inset-0 z-[55]"
            onClick={() => setOpenDropdown(null)}
            aria-hidden="true"
          />
          <div
            className="fixed top-[50px] z-[60] min-w-[210px] bg-white border border-slate-200 rounded-lg shadow-xl py-1"
            style={{ left: `${openDropdown.left}px` }}
          >
            {openDropdownTab.dropdown.map((d) => {
              const dLabel = t.subNav[d.labelKey] || d.fallbackLabel;
              const dActive = activeSubPath === d.path;
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    onSelectTabPath(d.path);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    dActive
                      ? 'bg-blue-50 text-[#2563eb] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {dLabel}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Right Global Controls — exact GHL v2 order (NO official GHL support chat) */}
      <div className="flex items-center gap-2.5 shrink-0 pl-1">
        {/* 1. Wallet Credits Pill */}
        <button
          type="button"
          onClick={onOpenWallet}
          title={t.header.walletTooltip}
          className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[#f3e8ff] hover:bg-purple-200/70 text-[#6d28d9] text-xs font-semibold tabular-nums transition-colors cursor-pointer shrink-0"
        >
          <Wallet className="w-3.5 h-3.5 shrink-0" />
          <span>{walletBalanceFormatted}</span>
        </button>

        {/* 2. Voice Calling / Web Dialer (#16a34a) */}
        <button
          type="button"
          onClick={onOpenDialer}
          title={t.header.dialerTooltip}
          aria-label={t.header.dialerTooltip}
          className="w-7 h-7 rounded-full bg-[#16a34a] hover:bg-emerald-500 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Phone className="w-3.5 h-3.5" />
        </button>

        {/* 3. Ask AI Assistant (#4c1d95 + red notification dot) */}
        <button
          type="button"
          onClick={onOpenAskAi}
          title={t.header.askAiTooltip}
          aria-label={t.header.askAiTooltip}
          className="relative w-7 h-7 rounded-full bg-[#4c1d95] hover:bg-purple-800 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white" />
        </button>

        {/* 4. View Changelog (#15803d + red notification dot) */}
        <button
          type="button"
          onClick={onOpenChangelog}
          title={t.header.changelogTooltip}
          aria-label={t.header.changelogTooltip}
          className="relative w-7 h-7 rounded-full bg-[#15803d] hover:bg-green-700 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white" />
        </button>

        {/* 5. Notifications (#ea580c) */}
        <button
          type="button"
          onClick={onOpenNotifications}
          title={t.header.notificationsTooltip}
          aria-label={t.header.notificationsTooltip}
          className="relative w-7 h-7 rounded-full bg-[#ea580c] hover:bg-orange-500 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Bell className="w-3.5 h-3.5" />
          {unreadNotifications > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </span>
          )}
        </button>

        {/* 6. Profile Menu Circular Avatar */}
        <button
          type="button"
          onClick={onOpenProfileMenu}
          title={t.header.profileTooltip}
          aria-label={t.header.profileTooltip}
          className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-slate-200 transition-colors cursor-pointer shrink-0"
        >
          {userInitials}
        </button>
      </div>
    </header>
  );
}
