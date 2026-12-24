import React, { useState } from 'react';
import {
  Locale,
  OnboardingAssetsManifest,
  getCrmOnboardingTranslations,
} from '@kore-base/shared';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';

interface AssetsAddedModalProps {
  open: boolean;
  locale: Locale;
  manifest: OnboardingAssetsManifest | null;
  onClose: () => void;
}

export function AssetsAddedModal({
  open,
  locale,
  manifest,
  onClose,
}: AssetsAddedModalProps) {
  const t = getCrmOnboardingTranslations(locale);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({
    email_templates: true,
    funnels_websites: true,
  });

  if (!open || !manifest) return null;

  const toggleCategory = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assets-added-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-r from-violet-700 via-purple-600 to-indigo-600 px-6 py-5 text-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="absolute right-4 top-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider uppercase text-purple-100">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.modal.eyebrow}</span>
          </div>
          <h2 id="assets-added-modal-title" className="mt-1.5 text-xl font-bold leading-snug">
            {t.modal.titleTemplate.replace('{count}', String(manifest.totalCount))}
          </h2>
          <p className="mt-1 text-xs text-purple-100">{t.modal.subtitle}</p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2 bg-slate-50/70">
          {manifest.categories.map((cat) => {
            const isExpanded = Boolean(expandedKeys[cat.key]);
            const label = t.assetCategories[cat.key] || cat.key;
            return (
              <div
                key={cat.key}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.key)}
                  aria-expanded={isExpanded}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-violet-50 text-violet-700 text-xs font-semibold flex items-center justify-center shrink-0">
                      {cat.order}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {label}
                        </span>
                        {cat.source === 'turbo_static' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t.modal.turboStaticBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {t.modal.destinationLabel}: {cat.destination}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {cat.count}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 border-t border-slate-100 bg-slate-50/40">
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2">
                      {cat.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center gap-2 text-xs text-slate-700 px-2 py-1 rounded-md bg-white border border-slate-100"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate">{item.name}</span>
                          {item.isExample && (
                            <span className="ml-auto px-1 py-0.5 rounded text-[9px] font-medium bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                              {t.modal.exampleBadge}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Layers className="w-4 h-4" />
            <span>{t.modal.starterCreditFooter}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold shadow-sm cursor-pointer transition-colors"
          >
            {t.modal.letsBuild}
          </button>
        </div>
      </div>
    </div>
  );
}
