import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CrmOnboardingState,
  CrmWallet,
  LLMProviderId,
  Locale,
  ONBOARDING_CLIENT_VOLUMES,
  ONBOARDING_INDUSTRIES,
  ONBOARDING_TOOL_OPTIONS,
  ONBOARDING_TOTAL_ASSETS_COUNT,
  ONBOARDING_USAGE_MODELS,
  OnboardingAnswers,
  OnboardingAssetsManifest,
  OnboardingChatMessage,
  OnboardingClientVolumeKey,
  OnboardingIndustryKey,
  OnboardingQuickWinRecords,
  OnboardingUsageModelKey,
  OnboardingWalletChecklistItem,
  PublicAiEngineSummary,
  getCrmOnboardingTranslations,
} from '@kore-base/shared';
import {
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Gift,
  GitBranch,
  Layers,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PlayCircle,
  Search,
  Send,
  Settings,
  Sparkles,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { AssetsAddedModal } from './AssetsAddedModal';

interface AskAiOnboardingViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  userInitials: string;
  isSystemAdmin?: boolean;
  onWalletUpdated: (wallet: CrmWallet) => void;
  onOnboardingUpdated: (onboarding: CrmOnboardingState) => void;
  onNavigateSubPath: (subPath: string) => void;
}

interface BlueprintResponse {
  onboarding: CrmOnboardingState;
  wallet: CrmWallet;
  assetsManifest: OnboardingAssetsManifest | null;
  walletChecklist: OnboardingWalletChecklistItem[];
  createdRecords: OnboardingQuickWinRecords;
  chatHistory: OnboardingChatMessage[];
  locationDomain: string;
  userFirstName: string;
  userInitials: string;
  turboStaticConnected: boolean;
}

function formatUsd(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function AskAiOnboardingView({
  token,
  locationId,
  locale,
  userInitials,
  isSystemAdmin = false,
  onWalletUpdated,
  onOnboardingUpdated,
  onNavigateSubPath,
}: AskAiOnboardingViewProps) {
  const t = getCrmOnboardingTranslations(locale);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [onboarding, setOnboarding] = useState<CrmOnboardingState | null>(null);
  const [wallet, setWallet] = useState<CrmWallet | null>(null);
  const [manifest, setManifest] = useState<OnboardingAssetsManifest | null>(null);
  const [walletChecklist, setWalletChecklist] = useState<OnboardingWalletChecklistItem[]>([]);
  const [records, setRecords] = useState<OnboardingQuickWinRecords>({
    contacts: [],
    calendars: [],
    pipelines: [],
    skippedWins: [],
  });
  const [chatHistory, setChatHistory] = useState<OnboardingChatMessage[]>([]);
  const [locationDomain, setLocationDomain] = useState('');
  const [userFirstName, setUserFirstName] = useState('');
  const [initials, setInitials] = useState(userInitials);

  // Question state & retroactive edit ("Change")
  const [answers, setAnswers] = useState<OnboardingAnswers>({});
  const [editingStep, setEditingStep] = useState<1 | 2 | 3 | 4 | null>(null);
  const [toolSearch, setToolSearch] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>([]);

  // Animated provisioning state
  const [provisioning, setProvisioning] = useState(false);
  const [provisionStage, setProvisionStage] = useState<0 | 1 | 2 | 3>(0);
  const [provisionProgress, setProvisionProgress] = useState(0);
  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  // Quick wins inline forms
  const [manualContactOpen, setManualContactOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactError, setContactError] = useState('');
  const [calendarName, setCalendarName] = useState(t.quickWins.win2DefaultName);
  const [pipelineName, setPipelineName] = useState(t.quickWins.win3DefaultName);
  const [submittingWin, setSubmittingWin] = useState<string | null>(null);
  const [copiedCalendarId, setCopiedCalendarId] = useState<string | null>(null);
  const [bonusBannerVisible, setBonusBannerVisible] = useState(false);
  const [callDismissed, setCallDismissed] = useState(false);
  const [walletActionLoading, setWalletActionLoading] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  // Chat composer & AI Engine (HubAgy / OpenRouter)
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [aiEngine, setAiEngine] = useState<PublicAiEngineSummary | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<'auto' | LLMProviderId>('auto');

  const loadBlueprint = useCallback(async () => {
    if (!locationId) return;
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/blueprint?locale=${encodeURIComponent(locale)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as BlueprintResponse;
      setOnboarding(data.onboarding);
      setWallet(data.wallet);
      setManifest(data.assetsManifest);
      setWalletChecklist(data.walletChecklist);
      setRecords(data.createdRecords);
      setChatHistory(data.chatHistory || []);
      setLocationDomain(data.locationDomain || '');
      setUserFirstName(data.userFirstName || '');
      setInitials(data.userInitials || userInitials);
      const ans = (data.onboarding?.answers || {}) as OnboardingAnswers;
      setAnswers(ans);
      setSelectedTools(Array.isArray(ans.currentTools) ? ans.currentTools : []);
      onWalletUpdated(data.wallet);
      onOnboardingUpdated(data.onboarding);
    } finally {
      setLoading(false);
    }
  }, [token, locationId, locale, userInitials, onWalletUpdated, onOnboardingUpdated]);

  useEffect(() => {
    void loadBlueprint();
  }, [loadBlueprint]);

  useEffect(() => {
    let cancelled = false;
    void apiFetch('/api/v1/ai-engine/summary', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { engine?: PublicAiEngineSummary } | null) => {
        if (!cancelled && data?.engine) {
          setAiEngine(data.engine);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    setCalendarName(t.quickWins.win2DefaultName);
    setPipelineName(t.quickWins.win3DefaultName);
  }, [t.quickWins.win2DefaultName, t.quickWins.win3DefaultName]);

  const scrollToBottom = () => {
    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  };

  const saveAnswer = async (patch: Partial<OnboardingAnswers>, clearEdit = true) => {
    const next = { ...answers, ...patch };
    setAnswers(next);
    if (clearEdit) setEditingStep(null);

    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/answers?locale=${encodeURIComponent(locale)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(patch),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { onboarding: CrmOnboardingState };
      setOnboarding(data.onboarding);
      onOnboardingUpdated(data.onboarding);
    }
    scrollToBottom();
  };

  const runProvisioningFlow = async (industryOverride?: OnboardingIndustryKey) => {
    const targetIndustry = industryOverride || answers.industry || 'other';
    setProvisioning(true);
    setProvisionStage(1);
    setProvisionProgress(22);
    scrollToBottom();

    const apiPromise = apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/provision?locale=${encodeURIComponent(locale)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ industry: targetIndustry, locale }),
      }
    ).then(async (r) => (r.ok ? r.json() : null));

    await new Promise((r) => setTimeout(r, 420));
    setProvisionStage(2);
    setProvisionProgress(64);
    await new Promise((r) => setTimeout(r, 480));
    setProvisionStage(3);
    setProvisionProgress(92);

    const data = (await apiPromise) as {
      onboarding: CrmOnboardingState;
      wallet: CrmWallet;
      assetsManifest: OnboardingAssetsManifest;
      walletChecklist: OnboardingWalletChecklistItem[];
    } | null;

    if (data) {
      setOnboarding(data.onboarding);
      setWallet(data.wallet);
      setManifest(data.assetsManifest);
      setWalletChecklist(data.walletChecklist);
      onWalletUpdated(data.wallet);
      onOnboardingUpdated(data.onboarding);
    }

    setProvisionProgress(100);
    await new Promise((r) => setTimeout(r, 320));
    setProvisioning(false);
    scrollToBottom();
  };

  const handleConfirmTools = async (skip: boolean) => {
    if (skip) {
      setSelectedTools([]);
      await saveAnswer({ currentTools: [], toolsSkipped: true }, true);
    } else {
      await saveAnswer({ currentTools: selectedTools, toolsSkipped: false }, true);
    }
    if (!manifest) {
      await runProvisioningFlow();
    }
  };

  const handleQuickWin = async (
    type: 'contact' | 'calendar' | 'pipeline',
    action: 'complete' | 'skip',
    payload?: Record<string, unknown>
  ) => {
    setContactError('');
    setSubmittingWin(type);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/quick-win?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ type, action, payload, locale }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        if (type === 'contact') setContactError(data?.error || t.quickWins.win1ValidationError);
        return;
      }
      setOnboarding(data.onboarding);
      setWallet(data.wallet);
      setRecords(data.createdRecords);
      setWalletChecklist(data.walletChecklist);
      onWalletUpdated(data.wallet);
      onOnboardingUpdated(data.onboarding);
      if (type === 'contact' && action === 'complete') {
        setManualContactOpen(false);
        setContactName('');
        setContactEmail('');
        setContactPhone('');
      }
      if (data.unlockedBonusCents > 0) {
        setBonusBannerVisible(true);
      }
      scrollToBottom();
    } finally {
      setSubmittingWin(null);
    }
  };

  const handleWalletAction = async (action: 'join_call' | 'skip_trial') => {
    setWalletActionLoading(action);
    setWalletNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/wallet-action?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action }),
        }
      );
      if (!res.ok) return;
      const data = await res.json();
      setOnboarding(data.onboarding);
      setWallet(data.wallet);
      setWalletChecklist(data.walletChecklist);
      onWalletUpdated(data.wallet);
      onOnboardingUpdated(data.onboarding);
      if (data.unlockedBonusCents > 0) {
        setWalletNotice(
          action === 'join_call' ? t.quickWins.callBookedNote : t.rightRail.skipTrialNote
        );
      }
    } finally {
      setWalletActionLoading(null);
    }
  };

  const handleResetChat = async () => {
    setChatError(null);
    setChatHistory([]);
    try {
      await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/chat`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
    } catch {
      // keep cleared local view even if offline
    }
    scrollToBottom();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatSending) return;
    setChatSending(true);
    setChatError(null);
    setChatInput('');
    const optimisticMsg: OnboardingChatMessage = {
      id: `opt-${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };
    setChatHistory((prev) => [...prev, optimisticMsg]);
    scrollToBottom();
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/onboarding/chat?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: text,
            locale,
            provider: selectedProvider,
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        setChatHistory(data.chatHistory || []);
        scrollToBottom();
      } else {
        setChatHistory((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
        setChatError(
          locale === 'pt-BR'
            ? 'Não foi possível enviar sua mensagem agora. Tente novamente.'
            : locale === 'es'
              ? 'No se pudo enviar tu mensaje ahora. Inténtalo de nuevo.'
              : 'Could not send your message right now. Please try again.'
        );
      }
    } catch {
      setChatHistory((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      setChatError(
        locale === 'pt-BR'
          ? 'Falha de conexão ao conversar com o Ask AI.'
          : locale === 'es'
            ? 'Error de conexión al hablar con Ask AI.'
            : 'Connection error while talking to Ask AI.'
      );
    } finally {
      setChatSending(false);
    }
  };

  const handleCopyCalendarLink = async (calId: string, path: string) => {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedCalendarId(calId);
      window.setTimeout(() => setCopiedCalendarId(null), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return ONBOARDING_TOOL_OPTIONS.filter((tool) => tool.featured || selectedTools.includes(tool.id));
    return ONBOARDING_TOOL_OPTIONS.filter((tool) => tool.name.toLowerCase().includes(q));
  }, [toolSearch, selectedTools]);

  const primaryImportTool = useMemo(() => {
    const firstId = answers.currentTools?.[0];
    if (firstId) {
      return ONBOARDING_TOOL_OPTIONS.find((item) => item.id === firstId) || null;
    }
    return ONBOARDING_TOOL_OPTIONS.find((item) => item.id === 'hubspot') || null;
  }, [answers.currentTools]);

  const q1Done = Boolean(answers.usageModel);
  const q2Done = Boolean(answers.industry);
  const q3Done = Boolean(answers.clientVolume);
  const q4Done = Boolean(answers.toolsSkipped || (answers.currentTools && answers.currentTools.length > 0));
  const industryLabel = answers.industry
    ? t.questions.q2Options[answers.industry]
    : t.questions.q2Options.other;

  const contactDone = Boolean(onboarding?.quickWins.contactDone);
  const contactSkipped = records.skippedWins.includes('contact');
  const calendarDone = Boolean(onboarding?.quickWins.calendarDone);
  const calendarSkipped = records.skippedWins.includes('calendar');
  const pipelineDone = Boolean(onboarding?.quickWins.pipelineDone);
  const pipelineSkipped = records.skippedWins.includes('pipeline');
  const anyRealWinDone = contactDone || calendarDone || pipelineDone;
  const completedCount = (contactDone ? 1 : 0) + (calendarDone ? 1 : 0) + (pipelineDone ? 1 : 0);

  const checklistDoneCount = walletChecklist.filter((c) => c.completed).length;
  const checklistLeftCount = Math.max(0, walletChecklist.length - checklistDoneCount);
  const callBonusDone = walletChecklist.some((c) => c.key === 'onboarding_call_bonus' && c.completed);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
        <span>{t.provisioning.settingUpTitle}...</span>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-50px)] min-h-[560px] w-full bg-white overflow-hidden">
      {/* Left Internal Mini-Sidebar (48px collapsed / 220px expanded) */}
      <aside
        className={`hidden md:flex flex-col border-r border-slate-200 bg-slate-50/80 transition-all duration-200 shrink-0 ${
          sidebarOpen ? 'w-56' : 'w-12'
        }`}
      >
        <div className="p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((p) => !p)}
            title={sidebarOpen ? t.sidebar.closeSidebar : t.sidebar.openSidebar}
            className="h-8 px-2 rounded-lg hover:bg-slate-200/70 text-slate-600 flex items-center gap-2 cursor-pointer"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4 shrink-0" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            )}
            {sidebarOpen && (
              <span className="text-xs font-medium truncate">{t.sidebar.closeSidebar}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleResetChat()}
            title={t.sidebar.newChat}
            className="h-8 px-2 rounded-lg hover:bg-violet-50 text-violet-700 flex items-center gap-2 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            {sidebarOpen && (
              <span className="text-xs font-semibold truncate">{t.sidebar.newChat}</span>
            )}
          </button>
        </div>

        {sidebarOpen && (
          <div className="flex-1 overflow-y-auto px-3 py-2 border-t border-slate-200/80">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              {t.sidebar.historyTitle}
            </p>
            <div className="px-2.5 py-2 rounded-lg bg-violet-50 text-violet-800 text-xs font-medium border border-violet-100">
              {t.sidebar.currentSession}
            </div>
            {chatHistory.length === 0 && (
              <p className="text-[11px] text-slate-400 mt-3 px-1">{t.sidebar.emptyHistory}</p>
            )}
          </div>
        )}

        <div className="mt-auto p-2 border-t border-slate-200 flex items-center justify-center">
          <div
            className="w-7 h-7 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center shrink-0"
            title={userFirstName}
          >
            {initials}
          </div>
        </div>
      </aside>

      {/* Center Conversational Onboarding Stream */}
      <div className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-slate-50/40 to-white">
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Welcome Message */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-50 border border-violet-200 text-violet-700 text-[10px] font-bold tracking-wider uppercase">
                <Sparkles className="w-3 h-3" />
                <span>{t.welcome.badge}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {t.welcome.greetingTemplate.replace('{name}', userFirstName || 'User')}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t.welcome.subtitle.replace(
                  '{domain}',
                  locationDomain || t.welcome.domainFallback
                )}
              </p>
            </div>

            {/* Q1: Usage Model */}
            <section className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">1. {t.questions.q1Title}</p>
                {q1Done && editingStep !== 1 && (
                  <button
                    type="button"
                    onClick={() => setEditingStep(1)}
                    className="text-xs font-medium text-violet-600 hover:text-violet-800 underline cursor-pointer shrink-0"
                  >
                    {t.actions.change}
                  </button>
                )}
              </div>

              {q1Done && editingStep !== 1 ? (
                <div className="flex justify-end">
                  <div className="px-3.5 py-2 rounded-2xl rounded-tr-sm bg-violet-600 text-white text-sm font-medium shadow-xs">
                    {t.questions.q1Options[answers.usageModel!]}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ONBOARDING_USAGE_MODELS.map((key: OnboardingUsageModelKey) => {
                    const active = answers.usageModel === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => void saveAnswer({ usageModel: key })}
                        className={`px-4 py-3 rounded-xl border text-left text-sm font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-violet-600 bg-violet-50 text-violet-900 ring-1 ring-violet-600'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-violet-300 hover:bg-violet-50/40'
                        }`}
                      >
                        {t.questions.q1Options[key]}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Q2: Industry */}
            {(q1Done || q2Done) && (
              <section className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">2. {t.questions.q2Title}</p>
                    {(!q2Done || editingStep === 2) && (
                      <p className="text-xs text-slate-500 mt-1">{t.questions.q2Context}</p>
                    )}
                  </div>
                  {q2Done && editingStep !== 2 && (
                    <button
                      type="button"
                      onClick={() => setEditingStep(2)}
                      className="text-xs font-medium text-violet-600 hover:text-violet-800 underline cursor-pointer shrink-0"
                    >
                      {t.actions.change}
                    </button>
                  )}
                </div>

                {q2Done && editingStep !== 2 ? (
                  <div className="flex justify-end">
                    <div className="px-3.5 py-2 rounded-2xl rounded-tr-sm bg-violet-600 text-white text-sm font-medium shadow-xs">
                      {t.questions.q2Options[answers.industry!]}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {ONBOARDING_INDUSTRIES.map((key: OnboardingIndustryKey) => {
                      const active = answers.industry === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => void saveAnswer({ industry: key })}
                          className={`px-3.5 py-2 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-violet-600 bg-violet-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50/50'
                          }`}
                        >
                          {t.questions.q2Options[key]}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Q3: Client Volume */}
            {(q2Done || q3Done) && (
              <section className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">3. {t.questions.q3Title}</p>
                    {(!q3Done || editingStep === 3) && (
                      <p className="text-xs text-slate-500 mt-1">{t.questions.q3Context}</p>
                    )}
                  </div>
                  {q3Done && editingStep !== 3 && (
                    <button
                      type="button"
                      onClick={() => setEditingStep(3)}
                      className="text-xs font-medium text-violet-600 hover:text-violet-800 underline cursor-pointer shrink-0"
                    >
                      {t.actions.change}
                    </button>
                  )}
                </div>

                {q3Done && editingStep !== 3 ? (
                  <div className="flex justify-end">
                    <div className="px-3.5 py-2 rounded-2xl rounded-tr-sm bg-violet-600 text-white text-sm font-medium shadow-xs">
                      {t.questions.q3Options[answers.clientVolume!]}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ONBOARDING_CLIENT_VOLUMES.map((key: OnboardingClientVolumeKey) => {
                      const active = answers.clientVolume === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => void saveAnswer({ clientVolume: key })}
                          className={`px-3 py-2.5 rounded-xl border text-center text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-violet-600 bg-violet-50 text-violet-900 ring-1 ring-violet-600'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300'
                          }`}
                        >
                          {t.questions.q3Options[key]}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Q4: Current Tools */}
            {(q3Done || q4Done) && (
              <section className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">4. {t.questions.q4Title}</p>
                  {q4Done && editingStep !== 4 && (
                    <button
                      type="button"
                      onClick={() => setEditingStep(4)}
                      className="text-xs font-medium text-violet-600 hover:text-violet-800 underline cursor-pointer shrink-0"
                    >
                      {t.actions.change}
                    </button>
                  )}
                </div>

                {q4Done && editingStep !== 4 ? (
                  <div className="flex justify-end">
                    <div className="px-3.5 py-2 rounded-2xl rounded-tr-sm bg-violet-600 text-white text-sm font-medium shadow-xs">
                      {answers.toolsSkipped
                        ? t.questions.q4SkippedLabel
                        : (answers.currentTools || [])
                            .map((id) => ONBOARDING_TOOL_OPTIONS.find((item) => item.id === id)?.name || id)
                            .join(', ')}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                        placeholder={t.questions.q4SearchPlaceholder}
                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>

                    {filteredTools.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2 text-center">
                        {t.questions.q4NoResults}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {filteredTools.map((tool) => {
                          const selected = selectedTools.includes(tool.id);
                          return (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() =>
                                setSelectedTools((prev) =>
                                  prev.includes(tool.id)
                                    ? prev.filter((id) => id !== tool.id)
                                    : [...prev, tool.id]
                                )
                              }
                              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer transition-all ${
                                selected
                                  ? 'border-violet-600 bg-violet-50 text-violet-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className="w-5 h-5 rounded text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                                style={{ backgroundColor: tool.accentColor }}
                              >
                                {tool.shortCode}
                              </span>
                              <span className="truncate">{tool.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => void handleConfirmTools(true)}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {t.actions.skip}
                      </button>
                      <div className="flex items-center gap-3">
                        {selectedTools.length > 0 && (
                          <span className="text-[11px] font-medium text-violet-700">
                            {selectedTools.length} {t.questions.q4SelectedSuffix}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleConfirmTools(false)}
                          className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                        >
                          {t.questions.q4ConfirmBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Animated Provisioning Card */}
            {provisioning && (
              <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-5 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
                    <h2 className="text-sm font-bold text-slate-900">
                      {t.provisioning.settingUpTitle}
                    </h2>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-600 text-white text-[11px] font-bold">
                    {t.provisioning.assetsAddedBadgeTemplate.replace(
                      '{count}',
                      String(ONBOARDING_TOTAL_ASSETS_COUNT)
                    )}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-violet-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-600 to-indigo-500 transition-all duration-300"
                    style={{ width: `${provisionProgress}%` }}
                  />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        provisionStage >= 1 ? 'text-violet-600' : 'text-slate-300'
                      }`}
                    />
                    <span className="font-bold text-slate-800">{t.provisioning.stage1Label}</span>
                    <span className="text-slate-500">
                      — {t.provisioning.stage1DescTemplate.replace('{industry}', industryLabel)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        provisionStage >= 2 ? 'text-violet-600' : 'text-slate-300'
                      }`}
                    />
                    <span className="font-bold text-slate-800">
                      {t.provisioning.stage2LabelTemplate.replace(
                        '{industry}',
                        industryLabel.toUpperCase()
                      )}
                    </span>
                    <span className="text-slate-500">— {t.provisioning.stage2Desc}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        provisionStage >= 3 ? 'text-emerald-600' : 'text-slate-300'
                      }`}
                    />
                    <span className="font-bold text-slate-800">{t.provisioning.stage3Label}</span>
                    <span className="text-slate-500">— {t.provisioning.stage3Desc}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Compact Provisioned Banner */}
            {!provisioning && manifest && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {t.provisioning.compactTitleTemplate.replace(
                        '{count}',
                        String(manifest.totalCount)
                      )}
                    </p>
                    <p className="text-xs text-slate-600">{t.provisioning.compactSubtitle}</p>
                    <p className="text-[11px] text-violet-700 mt-0.5">
                      {manifest.turboStaticSynced
                        ? t.provisioning.turboStaticSyncedNote
                        : t.provisioning.turboStaticLocalNote}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAssetsModalOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-white border border-violet-300 hover:bg-violet-100 text-violet-800 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  {t.provisioning.seeWhatWeAdded}
                </button>
              </div>
            )}

            {/* Bonus Unlocked Celebration Card ($15) */}
            {bonusBannerVisible && (
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-emerald-900">
                    {t.quickWins.bonusUnlockedTitle}
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {t.quickWins.bonusUnlockedBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBonusBannerVisible(false)}
                  className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  aria-label={t.actions.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* The 3 Interactive Quick Wins */}
            {!provisioning && manifest && (
              <div className="space-y-4">
                {/* Win 1: Contact */}
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    contactDone
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <UserPlus
                        className={`w-4 h-4 ${
                          contactDone ? 'text-emerald-600' : 'text-violet-600'
                        }`}
                      />
                      <span className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                        {t.quickWins.stepLabelTemplate.replace('{step}', '1')}
                      </span>
                      {contactDone && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                          {t.quickWins.completeBadge}
                        </span>
                      )}
                      {!contactDone && contactSkipped && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                          {t.quickWins.skippedBadge}
                        </span>
                      )}
                    </div>
                    {!anyRealWinDone && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                        {t.quickWins.incentiveBadge}
                      </span>
                    )}
                  </div>

                  {contactDone ? (
                    <div>
                      <p className="text-sm font-semibold text-emerald-900">
                        {t.quickWins.win1CompleteTitleTemplate.replace(
                          '{name}',
                          records.contacts[0]?.name || 'Contact'
                        )}
                      </p>
                      <p className="text-xs text-emerald-700">{t.quickWins.win1CompleteMeta}</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900">
                          {t.quickWins.win1Title}
                        </p>
                        <button
                          type="button"
                          onClick={() => setVideoModalOpen(true)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>{t.quickWins.watchHowItWorks}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {primaryImportTool && (
                          <button
                            type="button"
                            disabled={submittingWin === 'contact'}
                            onClick={() =>
                              void handleQuickWin('contact', 'complete', {
                                importFromTool: primaryImportTool.id,
                              })
                            }
                            className="p-3 rounded-xl border border-slate-200 hover:border-violet-400 bg-slate-50/70 hover:bg-violet-50/50 text-left cursor-pointer transition-all"
                          >
                            <p className="text-xs font-bold text-slate-900">
                              {t.quickWins.win1ImportTitleTemplate.replace(
                                '{tool}',
                                primaryImportTool.name
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">
                              {t.quickWins.win1ImportSubtitle}
                            </p>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setManualContactOpen((p) => !p)}
                          className="p-3 rounded-xl border border-slate-200 hover:border-violet-400 bg-slate-50/70 hover:bg-violet-50/50 text-left cursor-pointer transition-all"
                        >
                          <p className="text-xs font-bold text-slate-900">
                            {t.quickWins.win1ManualTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {t.quickWins.win1ManualSubtitle}
                          </p>
                        </button>
                      </div>

                      {manualContactOpen && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={contactName}
                              onChange={(e) => setContactName(e.target.value)}
                              placeholder={t.quickWins.win1NameLabel}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
                            />
                            <input
                              type="email"
                              value={contactEmail}
                              onChange={(e) => setContactEmail(e.target.value)}
                              placeholder={t.quickWins.win1EmailLabel}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
                            />
                            <input
                              type="tel"
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              placeholder={t.quickWins.win1PhoneLabel}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
                            />
                          </div>
                          {contactError && (
                            <p className="text-[11px] font-medium text-rose-600">{contactError}</p>
                          )}
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setManualContactOpen(false)}
                              className="px-3 py-1.5 rounded-md text-xs text-slate-600 hover:bg-slate-200 cursor-pointer"
                            >
                              {t.actions.cancel}
                            </button>
                            <button
                              type="button"
                              disabled={submittingWin === 'contact'}
                              onClick={() =>
                                void handleQuickWin('contact', 'complete', {
                                  name: contactName,
                                  email: contactEmail,
                                  phone: contactPhone,
                                })
                              }
                              className="px-3.5 py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              {t.actions.submit}
                            </button>
                          </div>
                        </div>
                      )}

                      {!contactSkipped && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleQuickWin('contact', 'skip')}
                            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            {t.actions.skipForNow}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Win 2: Calendar */}
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    calendarDone
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar
                        className={`w-4 h-4 ${
                          calendarDone ? 'text-emerald-600' : 'text-violet-600'
                        }`}
                      />
                      <span className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                        {t.quickWins.stepLabelTemplate.replace('{step}', '2')}
                      </span>
                      {calendarDone && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                          {t.quickWins.completeBadge}
                        </span>
                      )}
                      {!calendarDone && calendarSkipped && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                          {t.quickWins.skippedBadge}
                        </span>
                      )}
                    </div>
                  </div>

                  {calendarDone && records.calendars[0] ? (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-emerald-900">
                        {records.calendars[0].name} — {t.quickWins.win2CompleteMeta}
                      </p>
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-emerald-200">
                        <span className="text-xs font-mono text-slate-700 truncate">
                          {records.calendars[0].bookingPath}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyCalendarLink(
                              records.calendars[0].id,
                              records.calendars[0].bookingPath
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                        >
                          {copiedCalendarId === records.calendars[0].id ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.actions.copied}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t.quickWins.win2ViewLink}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-emerald-700">{t.quickWins.win2PreviewHint}</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {t.quickWins.win2Title}
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={calendarName}
                          onChange={(e) => setCalendarName(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                        <button
                          type="button"
                          disabled={submittingWin === 'calendar'}
                          onClick={() =>
                            void handleQuickWin('calendar', 'complete', { name: calendarName })
                          }
                          className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer"
                        >
                          {t.actions.submit}
                        </button>
                      </div>
                      {!calendarSkipped && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleQuickWin('calendar', 'skip')}
                            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            {t.actions.skipForNow}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Win 3: Pipeline */}
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    pipelineDone
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <GitBranch
                      className={`w-4 h-4 ${
                        pipelineDone ? 'text-emerald-600' : 'text-violet-600'
                      }`}
                    />
                    <span className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                      {t.quickWins.stepLabelTemplate.replace('{step}', '3')}
                    </span>
                    {pipelineDone && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                        {t.quickWins.completeBadge}
                      </span>
                    )}
                    {!pipelineDone && pipelineSkipped && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                        {t.quickWins.skippedBadge}
                      </span>
                    )}
                  </div>

                  {pipelineDone && records.pipelines[0] ? (
                    <div>
                      <p className="text-sm font-semibold text-emerald-900">
                        {records.pipelines[0].name}
                      </p>
                      <p className="text-xs text-emerald-700">
                        {t.quickWins.win3CompleteMetaTemplate.replace(
                          '{count}',
                          String(records.pipelines[0].stages.length)
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {t.quickWins.win3Title}
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={pipelineName}
                          onChange={(e) => setPipelineName(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                        <button
                          type="button"
                          disabled={submittingWin === 'pipeline'}
                          onClick={() =>
                            void handleQuickWin('pipeline', 'complete', { name: pipelineName })
                          }
                          className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer"
                        >
                          {t.actions.submit}
                        </button>
                      </div>
                      {!pipelineSkipped && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleQuickWin('pipeline', 'skip')}
                            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            {t.actions.skipForNow}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Consolidated Summary Card (X OF 3 DONE) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                    {t.quickWins.summaryTitleTemplate.replace('{done}', String(completedCount))}
                  </p>
                  <div className="divide-y divide-slate-200 text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 flex items-center gap-2">
                        {contactDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                        {t.quickWins.summaryContactLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateSubPath('/contacts/smart_list/All')}
                        className="text-violet-700 font-semibold hover:underline cursor-pointer"
                      >
                        {t.quickWins.summaryContactAction}
                      </button>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 flex items-center gap-2">
                        {pipelineDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                        {t.quickWins.summaryPipelineLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateSubPath('/opportunities/list')}
                        className="text-violet-700 font-semibold hover:underline cursor-pointer"
                      >
                        {t.quickWins.summaryPipelineAction}
                      </button>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 flex items-center gap-2">
                        {calendarDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                        {t.quickWins.summaryCalendarLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateSubPath('/calendars/view')}
                        className="text-violet-700 font-semibold hover:underline cursor-pointer"
                      >
                        {t.quickWins.summaryCalendarAction}
                      </button>
                    </div>
                  </div>
                </div>

                {/* RECOMMENDED NEXT Card */}
                {!callDismissed && (
                  <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-violet-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-[10px] font-bold tracking-wider uppercase text-indigo-700">
                        {t.quickWins.recommendedNextEyebrow}
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        {t.quickWins.recommendedNextTitle}
                      </p>
                      <p className="text-xs text-slate-600">{t.quickWins.recommendedNextMeta}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCallDismissed(true)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        {t.quickWins.notNow}
                      </button>
                      <button
                        type="button"
                        disabled={callBonusDone || walletActionLoading === 'join_call'}
                        onClick={() => void handleWalletAction('join_call')}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {callBonusDone ? t.rightRail.callCardDone : t.quickWins.joinOnboardingCall}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Free-form Ask AI chat messages */}
            {chatHistory.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                {chatHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-violet-600 text-white rounded-tr-sm'
                          : 'bg-slate-100 text-slate-800 rounded-tl-sm border border-slate-200'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                      {msg.role === 'assistant' && msg.provider && (
                        <div className="mt-1.5 pt-1 border-t border-slate-200/70 flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                          <Bot className="w-3 h-3 text-violet-600 shrink-0" />
                          <span>
                            {msg.provider === 'hubagy'
                              ? 'HubAgy'
                              : msg.provider === 'openrouter'
                                ? 'OpenRouter'
                                : msg.provider.toUpperCase()}
                            {msg.model ? ` · ${msg.model}` : ''}
                          </span>
                          <span
                            className={`ml-auto px-1.5 py-0.2 rounded text-[9px] font-semibold ${
                              msg.liveApiUsed
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {msg.liveApiUsed
                              ? 'LIVE'
                              : locale === 'pt-BR'
                                ? 'GUIA LOCAL'
                                : locale === 'es'
                                  ? 'GUÍA LOCAL'
                                  : 'LOCAL GUIDE'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatSending && (
                  <div className="flex justify-start">
                    <div className="px-3.5 py-2 rounded-2xl rounded-tl-sm bg-slate-100 border border-slate-200 text-xs text-slate-600 inline-flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-600 shrink-0" />
                      <span>
                        {locale === 'pt-BR'
                          ? 'Processando com HubAgy...'
                          : locale === 'es'
                            ? 'Procesando con HubAgy...'
                            : 'Thinking with HubAgy...'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Bottom Ask Anything Composer */}
        <form
          onSubmit={(e) => void handleSendChat(e)}
          className="border-t border-slate-200 bg-white px-4 sm:px-8 py-3 shrink-0 space-y-2"
        >
          {/* AI Provider Selector Strip (HubAgy / OpenRouter) */}
          <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                <Bot className="w-3.5 h-3.5 text-violet-600" />
                {locale === 'pt-BR' ? 'Motor IA:' : locale === 'es' ? 'Motor IA:' : 'AI Engine:'}
              </span>
              {aiEngine?.allowUserProviderOverride !== false ? (
                <select
                  aria-label="AI Provider"
                  value={selectedProvider}
                  onChange={(e) =>
                    setSelectedProvider(e.target.value as 'auto' | LLMProviderId)
                  }
                  className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-medium focus:outline-none focus:border-violet-500 cursor-pointer"
                >
                  <option value="auto">
                    {locale === 'pt-BR'
                      ? `Padrão (${aiEngine?.activeProvider === 'hubagy' ? 'HubAgy' : aiEngine?.activeProvider === 'openrouter' ? 'OpenRouter' : (aiEngine?.activeProvider || 'HubAgy').toUpperCase()})`
                      : locale === 'es'
                        ? `Predeterminado (${aiEngine?.activeProvider === 'hubagy' ? 'HubAgy' : aiEngine?.activeProvider === 'openrouter' ? 'OpenRouter' : (aiEngine?.activeProvider || 'HubAgy').toUpperCase()})`
                        : `Default (${aiEngine?.activeProvider === 'hubagy' ? 'HubAgy' : aiEngine?.activeProvider === 'openrouter' ? 'OpenRouter' : (aiEngine?.activeProvider || 'HubAgy').toUpperCase()})`}
                  </option>
                  {(aiEngine?.providers || [
                    { id: 'hubagy' as const, label: 'HubAgy', enabled: true, configured: false, model: 'gemini-helium-low' },
                    { id: 'openrouter' as const, label: 'OpenRouter', enabled: true, configured: false, model: 'meta-llama/llama-3.3-70b-instruct' },
                  ])
                    .filter((p) => p.enabled)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} · {p.model} {p.configured ? '●' : '○'}
                      </option>
                    ))}
                </select>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 font-semibold">
                  {aiEngine?.activeProvider === 'hubagy'
                    ? 'HubAgy'
                    : aiEngine?.activeProvider === 'openrouter'
                      ? 'OpenRouter'
                      : aiEngine?.activeProvider.toUpperCase()}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium">
                {!q1Done
                  ? locale === 'pt-BR' ? 'Etapa: pergunta 1/4' : locale === 'es' ? 'Paso: pregunta 1/4' : 'Step: question 1/4'
                  : !q2Done
                    ? locale === 'pt-BR' ? 'Etapa: pergunta 2/4' : locale === 'es' ? 'Paso: pregunta 2/4' : 'Step: question 2/4'
                    : !q3Done
                      ? locale === 'pt-BR' ? 'Etapa: pergunta 3/4' : locale === 'es' ? 'Paso: pregunta 3/4' : 'Step: question 3/4'
                      : !q4Done
                        ? locale === 'pt-BR' ? 'Etapa: pergunta 4/4' : locale === 'es' ? 'Paso: pregunta 4/4' : 'Step: question 4/4'
                        : !manifest
                          ? locale === 'pt-BR' ? 'Pronto para provisionar 63 ativos' : locale === 'es' ? 'Listo para aprovisionar 63 activos' : 'Ready to provision 63 assets'
                          : locale === 'pt-BR' ? `Vitórias rápidas: ${completedCount}/3` : locale === 'es' ? `Victorias rápidas: ${completedCount}/3` : `Quick wins: ${completedCount}/3`}
              </span>
            </div>

            {isSystemAdmin && (
              <button
                type="button"
                onClick={() => onNavigateSubPath('/settings/ai-engine')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900 hover:underline cursor-pointer"
              >
                <Settings className="w-3 h-3" />
                <span>
                  {locale === 'pt-BR'
                    ? 'Gerenciar HubAgy / OpenRouter'
                    : locale === 'es'
                      ? 'Gestionar HubAgy / OpenRouter'
                      : 'Manage HubAgy / OpenRouter'}
                </span>
              </button>
            )}
          </div>

          {chatError && (
            <div className="max-w-2xl mx-auto px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium flex items-center justify-between gap-2">
              <span>{chatError}</span>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="text-rose-500 hover:text-rose-800 cursor-pointer"
                aria-label={t.actions.close}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="max-w-2xl mx-auto flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 focus-within:ring-2 focus-within:ring-violet-500 focus-within:bg-white">
            <Sparkles className="w-4 h-4 text-violet-600 shrink-0" />
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.actions.chatPlaceholder}
              className="flex-1 bg-transparent text-sm text-slate-800 focus:outline-none py-1"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || chatSending}
              aria-label={t.actions.send}
              className="p-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:bg-slate-300 text-white cursor-pointer transition-colors"
            >
              {chatSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Right Fixed Rewards Column */}
      <aside className="hidden lg:flex w-80 flex-col border-l border-slate-200 bg-slate-50/70 p-4 space-y-4 overflow-y-auto shrink-0">
        {/* Card 1: Onboarding call ($25) */}
        <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-indigo-700">
              <PhoneCall className="w-4 h-4" />
              <span className="text-xs font-bold">{t.rightRail.callCardTitle}</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
              {t.rightRail.callCardAmount}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{t.rightRail.callCardMeta}</p>
          <button
            type="button"
            disabled={callBonusDone || walletActionLoading === 'join_call'}
            onClick={() => void handleWalletAction('join_call')}
            className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-emerald-600 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            {callBonusDone ? t.rightRail.callCardDone : t.rightRail.callCardBtn}
          </button>
        </div>

        {/* Card 2: Wallet Credits Checklist */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-800">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-bold">{t.rightRail.walletCardTitle}</span>
            </div>
            <span className="text-base font-bold text-emerald-700">
              {formatUsd(wallet?.balanceCents ?? 200)}
            </span>
          </div>

          <p className="text-[10px] font-bold tracking-wider uppercase text-slate-500">
            {t.rightRail.checklistHeaderTemplate
              .replace('{done}', String(checklistDoneCount))
              .replace('{left}', String(checklistLeftCount))}
          </p>

          <ul className="space-y-2">
            {walletChecklist.map((step) => {
              const copy = t.rightRail.checklistSteps[step.key];
              const isActionable =
                !step.completed &&
                (step.key === 'onboarding_call_bonus' || step.key === 'trial_skip_bonus');
              const actionName =
                step.key === 'onboarding_call_bonus' ? 'join_call' : 'skip_trial';

              return (
                <li
                  key={step.key}
                  className={`rounded-lg border p-2.5 flex items-start justify-between gap-2 ${
                    step.completed
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {step.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{copy.title}</p>
                      <p className="text-[11px] text-slate-500">{copy.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-xs font-bold ${
                        step.completed ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {step.isStarter
                        ? formatUsd(step.amountCents)
                        : `+${formatUsd(step.amountCents)}`}
                    </span>
                    {isActionable && copy.actionLabel && (
                      <button
                        type="button"
                        disabled={walletActionLoading === actionName}
                        onClick={() => void handleWalletAction(actionName)}
                        className="text-[10px] font-semibold text-violet-700 hover:underline cursor-pointer"
                      >
                        {copy.actionLabel}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {walletNotice && (
            <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
              {walletNotice}
            </p>
          )}
        </div>
      </aside>

      {/* Assets Added Modal (17 categories / 63 assets) */}
      <AssetsAddedModal
        open={assetsModalOpen}
        locale={locale}
        manifest={manifest}
        onClose={() => setAssetsModalOpen(false)}
      />

      {/* Video Walkthrough Preview Modal */}
      {videoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setVideoModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{t.quickWins.videoModalTitle}</h3>
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label={t.actions.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video rounded-xl bg-gradient-to-br from-slate-900 to-violet-950 flex flex-col items-center justify-center text-white p-4 text-center gap-2">
              <PlayCircle className="w-10 h-10 text-violet-300" />
              <p className="text-xs text-slate-200">{t.quickWins.videoModalBody}</p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.actions.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
