import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  Delete,
  Globe,
  LogOut,
  Megaphone,
  Phone,
  PhoneOff,
  QrCode,
  Rss,
  Send,
  ShieldAlert,
  Sparkles,
  UserCircle,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import {
  CrmWallet,
  LLMProviderId,
  Locale,
  PublicAiEngineSummary,
  User,
  getCrmShellTranslations,
} from '@kore-base/shared';
import { apiFetch } from '../../api';

export type ShellActiveOverlay =
  | null
  | 'wallet'
  | 'dialer'
  | 'ask_ai'
  | 'changelog'
  | 'notifications'
  | 'profile';

export interface ShellNotification {
  id: string;
  category: 'system' | 'alert';
  title: string;
  body: string;
  createdAt: string;
  actionPath?: string;
  read: boolean;
}

export interface ShellChangelogEntry {
  id: string;
  tag: 'new' | 'improved';
  date: string;
  title: string;
  summary: string;
}

interface ShellDrawersProps {
  activeOverlay: ShellActiveOverlay;
  locale: Locale;
  token: string;
  user: User;
  locationId: string | null;
  wallet: CrmWallet | null;
  canImpersonate: boolean;
  notifications: ShellNotification[];
  changelog: ShellChangelogEntry[];
  onClose: () => void;
  onLocaleChange: (loc: Locale) => void;
  onMarkAllRead: () => void;
  onOpenFullWallet: () => void;
  onOpenFullAskAi: () => void;
  onOpenKoreProfile: () => void;
  onOpenKoreDashboard: () => void;
  onNavigateSubPath: (path: string) => void;
  onImpersonated: (data: {
    token: string;
    user: User;
    restoreToken: string;
    impersonator: { id: string; email: string; name: string };
  }) => void;
  onSignOut: () => void;
}

function formatMoney(cents: number, currency = 'USD'): string {
  const val = cents / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
    }).format(val);
  } catch {
    return `$${val.toFixed(2)}`;
  }
}

export function ShellDrawers({
  activeOverlay,
  locale,
  token,
  user,
  locationId,
  wallet,
  canImpersonate,
  notifications,
  changelog,
  onClose,
  onLocaleChange,
  onMarkAllRead,
  onOpenFullWallet,
  onOpenFullAskAi,
  onOpenKoreProfile,
  onOpenKoreDashboard,
  onNavigateSubPath,
  onImpersonated,
  onSignOut,
}: ShellDrawersProps) {
  const t = getCrmShellTranslations(locale);

  // Dialer state
  const [dialerTab, setDialerTab] = useState<'keypad' | 'recent' | 'contacts'>('keypad');
  const [dialNumber, setDialNumber] = useState('');
  const [dialStatus, setDialStatus] = useState<'available' | 'busy'>('available');
  const [inCall, setInCall] = useState(false);

  // Ask AI state
  const [aiInput, setAiInput] = useState('');
  const [askBeforeChanges, setAskBeforeChanges] = useState(true);
  const [aiSending, setAiSending] = useState(false);
  const [aiEngine, setAiEngine] = useState<PublicAiEngineSummary | null>(null);
  const [aiProvider, setAiProvider] = useState<'auto' | LLMProviderId>('auto');
  const [aiMessages, setAiMessages] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; meta?: string }>
  >([]);

  // Notifications tab state
  const [notifTab, setNotifTab] = useState<'system' | 'alert'>('system');

  // QR Modal state
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  // Login As Modal state
  const [loginAsOpen, setLoginAsOpen] = useState(false);
  const [loginAsQuery, setLoginAsQuery] = useState('');
  const [impersonatableUsers, setImpersonatableUsers] = useState<
    Array<{ id: string; name: string; email: string; role: string; department: string }>
  >([]);
  const [impersonateError, setImpersonateError] = useState<string | null>(null);

  useEffect(() => {
    if (!qrOpen) return;
    let cancelled = false;
    setQrLoading(true);
    setQrDataUrl(null);
    void apiFetch('/api/v1/profile/mobile-qr', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { qrDataUrl: string };
      })
      .then((data) => {
        if (!cancelled && data?.qrDataUrl) setQrDataUrl(data.qrDataUrl);
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [qrOpen, token]);

  useEffect(() => {
    if (!loginAsOpen || !locationId) return;
    let cancelled = false;
    setImpersonateError(null);
    void apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/impersonatable-users`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) return { users: [] };
        return (await res.json()) as {
          users: Array<{ id: string; name: string; email: string; role: string; department: string }>;
        };
      })
      .then((data) => {
        if (!cancelled) setImpersonatableUsers(data.users ?? []);
      })
      .catch(() => {
        if (!cancelled) setImpersonatableUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [loginAsOpen, locationId, token]);

  useEffect(() => {
    if (activeOverlay !== 'ask_ai') return;
    let cancelled = false;
    void apiFetch('/api/v1/ai-engine/summary', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { engine?: PublicAiEngineSummary } | null) => {
        if (!cancelled && data?.engine) setAiEngine(data.engine);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeOverlay, token]);

  const handleSendAi = async (textOverride?: string) => {
    const text = (textOverride ?? aiInput).trim();
    if (!text || aiSending) return;
    setAiSending(true);
    setAiInput('');
    const historySnapshot = aiMessages.map((m) => ({
      role: m.role,
      content: m.text,
    }));
    setAiMessages((prev) => [...prev, { role: 'user', text }]);
    try {
      const res = await apiFetch('/api/v1/ask-ai/chat', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: text,
          locale,
          scope: 'sub_account',
          locationId,
          askBeforeChanges,
          provider: aiProvider,
          history: historySnapshot,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          reply: string;
          aiMeta?: { provider: string; model: string; liveApiUsed: boolean };
        };
        const metaLabel = data.aiMeta
          ? `${data.aiMeta.provider === 'hubagy' ? 'HubAgy' : data.aiMeta.provider === 'openrouter' ? 'OpenRouter' : data.aiMeta.provider.toUpperCase()} · ${data.aiMeta.model}`
          : undefined;
        setAiMessages((prev) => [...prev, { role: 'assistant', text: data.reply, meta: metaLabel }]);
      } else {
        setAiMessages((prev) => [...prev, { role: 'assistant', text: t.askAiDrawer.cannedReply }]);
      }
    } catch {
      setAiMessages((prev) => [...prev, { role: 'assistant', text: t.askAiDrawer.cannedReply }]);
    } finally {
      setAiSending(false);
    }
  };

  const handleImpersonate = async (targetUserId: string) => {
    setImpersonateError(null);
    try {
      const res = await apiFetch('/api/v1/auth/impersonate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId, locationId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImpersonateError(data?.error || 'Failed to switch user');
        return;
      }
      setLoginAsOpen(false);
      onClose();
      onImpersonated(data);
    } catch {
      setImpersonateError('Network error while switching user');
    }
  };

  const filteredNotifs = notifications.filter((n) => n.category === notifTab);
  const filteredUsers = impersonatableUsers.filter((u) => {
    const q = loginAsQuery.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const userInitials = (user.name || user.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  return (
    <>
      {activeOverlay && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/20"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* 1. WALLET CREDITS RIGHT DRAWER (380px) */}
      {activeOverlay === 'wallet' && (
        <aside className="fixed top-0 right-0 z-[75] h-dvh w-[380px] max-w-[94vw] bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-2 bg-[#f3e8ff]/40">
            <div>
              <div className="flex items-center gap-2 text-[#6d28d9] font-bold text-sm">
                <Wallet className="w-4 h-4" />
                <span>{t.walletDrawer.title}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">{t.walletDrawer.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            <div className="p-4 rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#4c1d95] text-white space-y-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-purple-200">
                <span>{t.walletDrawer.progressLabel}</span>
                <span className="font-mono">2/4</span>
              </div>
              <div className="text-3xl font-bold tabular-nums">
                {formatMoney(wallet?.balanceCents ?? 200, wallet?.currency)}
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div className="h-full w-1/2 bg-emerald-400 rounded-full" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-purple-100">
                <span>
                  {t.walletDrawer.aiLimitLabel}:{' '}
                  {formatMoney(wallet?.aiSpendingLimitCents ?? 15000, wallet?.currency)}
                </span>
                <span>
                  {wallet?.autoRechargeEnabled
                    ? t.walletDrawer.autoRechargeOn
                    : t.walletDrawer.autoRechargeOff}
                </span>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                {t.walletDrawer.spendHeading}
              </div>
              <div className="space-y-2">
                {t.walletDrawer.items.map((item) => (
                  <div
                    key={item.title}
                    className="p-3 rounded-lg border border-slate-200 hover:border-purple-300 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-xs text-purple-700 font-medium">{t.walletDrawer.moreWays}</div>
          </div>

          <div className="p-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullWallet();
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-[#6d28d9] hover:bg-purple-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{t.walletDrawer.openFullWallet}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      )}

      {/* 2. WEB DIALER POPOVER */}
      {activeOverlay === 'dialer' && (
        <div className="fixed top-[54px] right-4 z-[75] w-[300px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-4 py-3 bg-[#1e2430] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.dialer.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDialStatus((s) => (s === 'available' ? 'busy' : 'available'))
                }
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                  dialStatus === 'available'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {dialStatus === 'available' ? t.dialer.available : t.dialer.busy}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="px-3 pt-2 border-b border-slate-200 flex items-center gap-1">
            {(['keypad', 'recent', 'contacts'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDialerTab(tab)}
                className={`flex-1 py-2 text-[11px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  dialerTab === tab
                    ? 'border-[#16a34a] text-[#16a34a]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab === 'keypad'
                  ? t.dialer.keypad
                  : tab === 'recent'
                    ? t.dialer.recentCalls
                    : t.dialer.contacts}
              </button>
            ))}
          </div>

          <div className="p-4">
            {dialerTab === 'keypad' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-[11px] text-slate-500">
                  <span>{t.dialer.fromLabel}</span>
                  <span className="font-mono text-slate-800">+1 (555) 010-2000</span>
                </div>

                <div className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg bg-slate-50">
                  <input
                    type="tel"
                    value={dialNumber}
                    onChange={(e) => setDialNumber(e.target.value)}
                    placeholder="+55 11 99999-0000"
                    className="flex-1 bg-transparent text-sm font-mono text-slate-900 outline-none"
                  />
                  {dialNumber && (
                    <button
                      type="button"
                      onClick={() => setDialNumber((n) => n.slice(0, -1))}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <Delete className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {inCall && (
                  <div className="text-center text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5">
                    {t.dialer.calling}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDialNumber((n) => `${n}${d}`)}
                      className="h-9 rounded-lg border border-slate-200 hover:bg-slate-100 text-sm font-semibold text-slate-800 cursor-pointer"
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setInCall((v) => !v)}
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    inCall ? 'bg-red-600 hover:bg-red-700' : 'bg-[#16a34a] hover:bg-emerald-600'
                  }`}
                >
                  {inCall ? <PhoneOff className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                  <span>{inCall ? t.dialer.hangupBtn : t.dialer.callBtn}</span>
                </button>
              </div>
            )}

            {dialerTab === 'recent' && (
              <div className="py-10 text-center text-xs text-slate-500">{t.dialer.noRecent}</div>
            )}

            {dialerTab === 'contacts' && (
              <div className="py-10 text-center text-xs text-slate-500">{t.dialer.noContacts}</div>
            )}
          </div>
        </div>
      )}

      {/* 3. ASK AI ASSISTANT RIGHT DRAWER */}
      {activeOverlay === 'ask_ai' && (
        <aside className="fixed top-0 right-0 z-[75] h-dvh w-[380px] max-w-[94vw] bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          <div className="px-5 py-4 bg-[#4c1d95] text-white flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="w-4 h-4" />
                <span>{t.askAiDrawer.title}</span>
              </div>
              <p className="text-xs text-purple-200 mt-1">{t.askAiDrawer.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-purple-200 hover:text-white rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {aiMessages.length === 0 && (
              <div className="space-y-2 pt-4">
                {[t.askAiDrawer.samplePrompt1, t.askAiDrawer.samplePrompt2].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSendAi(p)}
                    className="w-full p-3 text-left text-xs font-medium text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
            {aiMessages.map((msg, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white ml-8'
                    : 'bg-purple-50 text-slate-800 border border-purple-100 mr-6'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>
                {msg.meta && (
                  <div className="mt-1.5 pt-1 border-t border-purple-200/70 text-[10px] font-mono text-purple-700">
                    {msg.meta}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-slate-200 space-y-2.5">
            {aiEngine?.allowUserProviderOverride !== false && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>Motor IA:</span>
                <select
                  aria-label="Ask AI Drawer Provider"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value as 'auto' | LLMProviderId)}
                  className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700"
                >
                  <option value="auto">Auto ({aiEngine?.activeProvider || 'hubagy'})</option>
                  {(aiEngine?.providers || [])
                    .filter((p) => p.enabled)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.model})
                      </option>
                    ))}
                </select>
              </div>
            )}
            <label className="flex items-center justify-between text-[11px] text-slate-600 cursor-pointer">
              <span>{t.askAiDrawer.askBeforeChanges}</span>
              <input
                type="checkbox"
                checked={askBeforeChanges}
                onChange={(e) => setAskBeforeChanges(e.target.checked)}
                className="accent-[#4c1d95]"
              />
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={aiInput}
                disabled={aiSending}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendAi();
                }}
                placeholder={t.askAiDrawer.placeholder}
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#4c1d95]"
              />
              <button
                type="button"
                disabled={aiSending || !aiInput.trim()}
                onClick={() => void handleSendAi()}
                aria-label={t.askAiDrawer.send}
                className="w-8 h-8 rounded-lg bg-[#4c1d95] hover:bg-purple-800 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullAskAi();
              }}
              className="w-full py-1.5 text-[11px] font-semibold text-[#4c1d95] hover:bg-purple-50 rounded-md cursor-pointer"
            >
              {t.askAiDrawer.openFullWorkspace}
            </button>
          </div>
        </aside>
      )}

      {/* 4. CHANGELOG POPOVER */}
      {activeOverlay === 'changelog' && (
        <div className="fixed top-[54px] right-4 z-[75] w-[350px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-4 py-3 bg-[#15803d] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Megaphone className="w-3.5 h-3.5" />
              <span>{t.changelog.title}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-green-100 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {changelog.map((item) => (
              <div key={item.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                      item.tag === 'new'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {item.tag === 'new' ? t.changelog.newBadge : t.changelog.improvedBadge}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{item.date}</span>
                </div>
                <div className="text-xs font-bold text-slate-900">{item.title}</div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{item.summary}</p>
              </div>
            ))}
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Rss className="w-3 h-3" />
              {t.changelog.rssLabel}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="font-semibold text-[#15803d] hover:underline cursor-pointer"
            >
              {t.changelog.seeAll}
            </button>
          </div>
        </div>
      )}

      {/* 5. NOTIFICATIONS RIGHT DRAWER (400px) */}
      {activeOverlay === 'notifications' && (
        <aside className="fixed top-0 right-0 z-[75] h-dvh w-[400px] max-w-[94vw] bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Bell className="w-4 h-4 text-[#ea580c]" />
              <span>{t.notifications.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t.notifications.markAllRead}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-5 border-b border-slate-200 flex items-center gap-4">
            {(['system', 'alert'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setNotifTab(tab)}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  notifTab === tab
                    ? 'border-[#ea580c] text-[#ea580c]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab === 'system' ? t.notifications.tabSystem : t.notifications.tabAlert}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredNotifs.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500">
                {t.notifications.empty}
              </div>
            ) : (
              filteredNotifs.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (n.actionPath) {
                      onNavigateSubPath(n.actionPath);
                      onClose();
                    }
                  }}
                  className={`w-full p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer ${
                    !n.read ? 'bg-orange-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-[#ea580c] shrink-0 mt-1" />}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.body}</p>
                  <div className="text-[10px] font-mono text-slate-400 mt-1.5">
                    {new Date(n.createdAt).toLocaleString(locale)}
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>
      )}

      {/* 6. PROFILE MENU DROPDOWN (320px) */}
      {activeOverlay === 'profile' && (
        <div className="fixed top-[54px] right-3 z-[75] w-[320px] max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#1e2430] text-white text-sm font-bold flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 truncate">{user.name}</div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              title={t.profileMenu.mobileQr}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0"
            >
              <QrCode className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 border-b border-slate-200 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 px-1">
              <Globe className="w-3.5 h-3.5" />
              <span>{t.profileMenu.language}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['pt-BR', 'es', 'en'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onLocaleChange(loc)}
                  className={`py-1.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                    locale === loc
                      ? 'bg-[#1e2430] text-white border-[#1e2430]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {loc === 'pt-BR' ? 'PT-BR' : loc.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="py-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenKoreProfile();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
            >
              <UserCircle className="w-4 h-4 text-slate-500" />
              <span>{t.profileMenu.koreProfile}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenKoreDashboard();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-slate-500" />
              <span>{t.profileMenu.koreDashboard}</span>
            </button>

            {canImpersonate && (
              <button
                type="button"
                onClick={() => setLoginAsOpen(true)}
                className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
              >
                <UserCog className="w-4 h-4 text-slate-500" />
                <span>{t.profileMenu.loginAs}</span>
              </button>
            )}
          </div>

          <div className="p-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.profileMenu.signOut}</span>
            </button>
          </div>
        </div>
      )}

      {/* MOBILE QR CODE MODAL */}
      {qrOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setQrOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-sm bg-white rounded-xl shadow-2xl border border-slate-200 p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.profileMenu.qrModalTitle}</h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{t.profileMenu.qrModalDesc}</p>
            <div className="flex items-center justify-center min-h-[220px]">
              {qrLoading || !qrDataUrl ? (
                <div className="text-xs font-mono text-slate-500">{t.profileMenu.qrLoading}</div>
              ) : (
                <img
                  src={qrDataUrl}
                  alt={t.profileMenu.qrModalTitle}
                  className="w-52 h-52 rounded-lg border border-slate-200"
                />
              )}
            </div>
            <div className="text-[11px] text-slate-500">{t.profileMenu.qrExpires}</div>
          </div>
        </div>
      )}

      {/* LOGIN AS (IMPERSONATION) MODAL */}
      {loginAsOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setLoginAsOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t.profileMenu.loginAsTitle}</h3>
                <p className="text-xs text-slate-500 mt-1">{t.profileMenu.loginAsDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setLoginAsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={loginAsQuery}
              onChange={(e) => setLoginAsQuery(e.target.value)}
              placeholder={t.profileMenu.loginAsSearch}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-600"
            />

            {impersonateError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {impersonateError}
              </div>
            )}

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {filteredUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {t.profileMenu.loginAsEmpty}
                </div>
              ) : (
                filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{u.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleImpersonate(u.id)}
                      className="px-3 py-1 rounded-md text-[11px] font-semibold bg-[#1e2430] hover:bg-slate-800 text-white cursor-pointer shrink-0"
                    >
                      {t.profileMenu.loginAsAction}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
