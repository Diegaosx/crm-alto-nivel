import React, { useState } from 'react';
import {
  Briefcase,
  CalendarCheck,
  CalendarClock,
  KeyRound,
  Star,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Locale,
  QUICK_ACTION_KEYS,
  QuickActionKey,
  getCrmShellTranslations,
} from '@kore-base/shared';

const ACTION_ICONS: Record<QuickActionKey, React.ComponentType<{ className?: string }>> = {
  add_contact: UserPlus,
  book_appointment: CalendarClock,
  book_service_appointment: CalendarCheck,
  book_rental_appointment: KeyRound,
  send_review_request: Star,
  create_opportunity: Briefcase,
};

interface QuickActionsPopoverProps {
  open: boolean;
  locale: Locale;
  locationName: string;
  onClose: () => void;
}

export function QuickActionsPopover({
  open,
  locale,
  locationName,
  onClose,
}: QuickActionsPopoverProps) {
  const t = getCrmShellTranslations(locale);
  const [selectedAction, setSelectedAction] = useState<QuickActionKey | null>(null);
  const [note, setNote] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  if (!open && !selectedAction) return null;

  const handleCloseModal = () => {
    setSelectedAction(null);
    setNote('');
    setSavedBanner(false);
  };

  return (
    <>
      {open && (
        <>
          <div className="fixed inset-0 z-[70]" onClick={onClose} aria-hidden="true" />
          <div
            className="fixed left-14 sm:left-60 top-24 z-[75] w-[340px] max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-2xl border border-slate-200 p-4"
            role="menu"
            aria-label={t.quickActions}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {t.quickActions}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.quickActionModal.close}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_ACTION_KEYS.map((key) => {
                const Icon = ACTION_ICONS[key];
                const card = t.quickActionCards[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedAction(key);
                      setSavedBanner(false);
                      onClose();
                    }}
                    className="group p-3 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center mb-2 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                      {card.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                      {card.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {selectedAction && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={handleCloseModal}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  {t.quickActionModal.scheduledTitle}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {t.quickActionCards[selectedAction].title}
                </h3>
                <p className="text-xs text-slate-500 mt-1">{locationName}</p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
              {t.quickActionModal.scheduledDesc}
            </p>

            <div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.quickActionCards[selectedAction].subtitle}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-emerald-600 outline-none"
              />
            </div>

            {savedBanner && (
              <div className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {t.quickActionModal.draftSaved}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                {t.quickActionModal.close}
              </button>
              <button
                type="button"
                onClick={() => setSavedBanner(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                {t.quickActionModal.saveDraft}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
