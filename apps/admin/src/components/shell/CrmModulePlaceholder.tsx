import React from 'react';
import { ArrowRight, Layers, Settings } from 'lucide-react';
import { Locale, getCrmShellTranslations } from '@kore-base/shared';

interface CrmModulePlaceholderProps {
  locale: Locale;
  title: string;
  activeTabLabel?: string;
  activePath: string;
  scopeLabel: string;
  onOpenSettings?: () => void;
  onOpenKoreDashboard?: () => void;
}

export function CrmModulePlaceholder({
  locale,
  title,
  activeTabLabel,
  activePath,
  scopeLabel,
  onOpenSettings,
  onOpenKoreDashboard,
}: CrmModulePlaceholderProps) {
  const t = getCrmShellTranslations(locale);

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-blue-700 mb-3">
          <Layers className="w-3.5 h-3.5" />
          <span>{t.placeholder.sprintLabel}</span>
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          {title}
          {activeTabLabel && activeTabLabel !== title ? (
            <span className="text-slate-400 font-medium"> / {activeTabLabel}</span>
          ) : null}
        </h1>

        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          {t.placeholder.statusBody}
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-[11px] text-slate-500 font-medium">
              {t.placeholder.activeRoute}
            </div>
            <div className="font-mono text-slate-800 mt-1 break-all">{activePath}</div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-[11px] text-slate-500 font-medium">
              {t.placeholder.locationLabel} / {t.placeholder.agencyLabel}
            </div>
            <div className="font-semibold text-slate-800 mt-1 truncate">{scopeLabel}</div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {onOpenKoreDashboard && (
            <button
              type="button"
              onClick={onOpenKoreDashboard}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1e2430] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <span>{t.placeholder.openSystemView}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t.placeholder.quickJumpSettings}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
