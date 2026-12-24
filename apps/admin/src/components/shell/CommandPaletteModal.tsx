import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks,
  Compass,
  CornerDownLeft,
  Layers,
  Mic,
  MicOff,
  Search,
  X,
} from 'lucide-react';
import { Locale, getCrmShellTranslations } from '@kore-base/shared';
import { apiFetch } from '../../api';

interface SearchResultItem {
  id: string;
  category: 'navigation' | 'apps';
  title: string;
  subtitle: string;
  path: string;
  badge?: string;
}

interface CommandPaletteModalProps {
  open: boolean;
  token: string;
  locationId: string;
  locale: Locale;
  onClose: () => void;
  onNavigate: (fullPath: string) => void;
}

export function CommandPaletteModal({
  open,
  token,
  locationId,
  locale,
  onClose,
  onNavigate,
}: CommandPaletteModalProps) {
  const t = getCrmShellTranslations(locale);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'apps' | 'navigation'>('all');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const placeholders = t.commandPalette.placeholders;
  const activePlaceholder = placeholders[placeholderIndex % placeholders.length];

  useEffect(() => {
    if (!open) {
      setQuery('');
      setVoiceMessage(null);
      setListening(false);
      return;
    }
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const rotateTimer = window.setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 3200);
    return () => {
      window.clearTimeout(focusTimer);
      window.clearInterval(rotateTimer);
    };
  }, [open, placeholders.length]);

  useEffect(() => {
    if (!open || !locationId) return;
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      const qs = new URLSearchParams({
        q: query.trim(),
        scope,
        locale,
      }).toString();
      void apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/search?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (!res.ok) return { results: [] as SearchResultItem[] };
          return (await res.json()) as { results: SearchResultItem[] };
        })
        .then((data) => {
          if (cancelled) return;
          setResults(Array.isArray(data.results) ? data.results : []);
          setActiveIndex(0);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, scope, locationId, token, locale]);

  const handleVoiceToggle = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceMessage(t.commandPalette.voiceUnavailable);
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = locale;
      recognition.interimResults = false;
      setListening(true);
      setVoiceMessage(t.commandPalette.voiceListening);
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) setQuery(transcript);
      };
      recognition.onerror = () => {
        setListening(false);
        setVoiceMessage(null);
      };
      recognition.onend = () => {
        setListening(false);
        setVoiceMessage(null);
      };
      recognition.start();
    } catch {
      setListening(false);
      setVoiceMessage(t.commandPalette.voiceUnavailable);
    }
  };

  const scopeButtons = useMemo(
    () => [
      { id: 'all' as const, label: t.commandPalette.filterAll, icon: Layers },
      { id: 'apps' as const, label: t.commandPalette.filterApps, icon: Blocks },
      { id: 'navigation' as const, label: t.commandPalette.filterNavigation, icon: Compass },
    ],
    [t]
  );

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0
      );
      return;
    }
    if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      onNavigate(results[activeIndex].path);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.commandPalette.title}
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Search Pill Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={activePlaceholder}
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceToggle}
            title={
              listening
                ? t.commandPalette.voiceListening
                : locale === 'pt-BR'
                  ? 'Busca por voz'
                  : locale === 'es'
                    ? 'Búsqueda por voz'
                    : 'Voice search'
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              listening
                ? 'bg-red-50 text-red-600 ring-2 ring-red-200'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={
              locale === 'pt-BR' ? 'Fechar busca' : locale === 'es' ? 'Cerrar búsqueda' : 'Close search'
            }
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Pills (All / Apps / Navigation) */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {scopeButtons.map((btn) => {
              const Icon = btn.icon;
              const active = scope === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setScope(btn.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563eb] text-white border-[#2563eb]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
          {voiceMessage && (
            <span className="text-[11px] font-medium text-blue-700">{voiceMessage}</span>
          )}
        </div>

        {/* Results */}
        <div className="max-h-[48vh] overflow-y-auto py-2">
          {loading && results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400 font-mono">...</div>
          ) : results.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-500">
              {t.commandPalette.noResults}
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onNavigate(item.path);
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-blue-50 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{item.title}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-amber-100 text-amber-800">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {item.subtitle}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                      {item.category}
                    </span>
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-blue-600" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>{t.commandPalette.footerHint}</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200">
            Ctrl+K
          </span>
        </div>
      </div>
    </div>
  );
}
