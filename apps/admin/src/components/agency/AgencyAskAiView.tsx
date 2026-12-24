import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CrmAgencyAskAiThread,
  AgencySettingsKey,
  LLMProviderId,
  Locale,
  PublicAiEngineSummary,
} from '@kore-base/shared';
import {
  ArrowUp,
  Bell,
  Building2,
  ChevronDown,
  Clock,
  Folder,
  Hand,
  Home,
  LayoutGrid,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  Pencil,
  Plug,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface LocationOption {
  id: string;
  friendlyName: string;
  email?: string;
  niche?: string;
}

interface AgencyAskAiViewProps {
  token: string;
  agencyId: string;
  locale: Locale;
  userFirstName: string;
  userInitials: string;
  locations: LocationOption[];
  isSystemAdmin?: boolean;
  onNavigateSetting?: (setting: AgencySettingsKey) => void;
}

export const AgencyAskAiView: React.FC<AgencyAskAiViewProps> = ({
  token,
  agencyId,
  locale,
  userFirstName,
  userInitials,
  locations,
  isSystemAdmin = false,
  onNavigateSetting,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [recentsOpen, setRecentsOpen] = useState(true);

  const [threads, setThreads] = useState<CrmAgencyAskAiThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(null);
  const [askBeforeChanges, setAskBeforeChanges] = useState(true);
  const [safetyMenuOpen, setSafetyMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionedIds, setMentionedIds] = useState<string[]>([]);
  const [listening, setListening] = useState(false);

  const [aiEngine, setAiEngine] = useState<PublicAiEngineSummary | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<'auto' | LLMProviderId>('auto');
  const [hubagyModels, setHubagyModels] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [chatMode, setChatMode] = useState<'chat' | 'agent'>('chat');

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const apiBase = `/api/v1/agencies/${encodeURIComponent(agencyId)}/ask-ai`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const loadThreads = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/threads`, { headers });
    if (res.ok) {
      const data = (await res.json()) as { threads: CrmAgencyAskAiThread[] };
      setThreads(data.threads || []);
    }
  }, [apiBase, headers]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    let cancelled = false;
    void apiFetch('/api/v1/ai-engine/summary', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { engine?: PublicAiEngineSummary } | null) => {
        if (!cancelled && data?.engine) setAiEngine(data.engine);
      })
      .catch(() => undefined);
    void apiFetch('/api/v1/ai-engine/hubagy/models', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { defaultModel?: string; models?: Array<{ id: string; label: string }> } | null) => {
        if (!cancelled && data?.models && data.models.length > 0) {
          setHubagyModels(data.models);
          setSelectedModel((prev) => prev || data.defaultModel || data.models![0].id);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [threads, searchQuery]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return locations.filter(
      (l) => l.friendlyName.toLowerCase().includes(q) || l.id.toLowerCase().includes(q)
    );
  }, [locations, mentionQuery]);

  const handleNewChat = () => {
    setActiveThreadId(null);
    setPrompt('');
    setMentionedIds([]);
    setMentionQuery(null);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleRenameThread = async (threadId: string) => {
    const nextTitle = editingTitle.trim();
    setEditingThreadId(null);
    if (!nextTitle) return;
    const res = await apiFetch(`${apiBase}/threads/${encodeURIComponent(threadId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title: nextTitle }),
    });
    if (res.ok) {
      const data = (await res.json()) as { thread: CrmAgencyAskAiThread };
      setThreads((prev) => prev.map((t) => (t.id === threadId ? data.thread : t)));
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    const res = await apiFetch(`${apiBase}/threads/${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) setActiveThreadId(null);
    }
  };

  const handlePromptChange = (val: string) => {
    setPrompt(val);
    const match = /(?:^|\s)@([a-zA-Z0-9_-]*)$/.exec(val);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handlePickMention = (loc: LocationOption) => {
    const replaced = prompt.replace(/@([a-zA-Z0-9_-]*)$/, `@${loc.friendlyName} `);
    setPrompt(replaced);
    setMentionedIds((prev) => (prev.includes(loc.id) ? prev : [...prev, loc.id]));
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const handleVoiceToggle = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    if (listening) {
      setListening(false);
      return;
    }
    try {
      const rec = new SR();
      rec.lang = locale;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setPrompt((prev) => `${prev ? `${prev} ` : ''}${transcript}`);
        }
      };
      rec.onend = () => setListening(false);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSend = async (overrideMessage?: string) => {
    const message = (overrideMessage ?? prompt).trim();
    if (!message || sending) return;
    setSending(true);
    setPendingUserMessage(message);
    setPrompt('');
    setMentionQuery(null);
    setPlusMenuOpen(false);
    setSafetyMenuOpen(false);
    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 30);

    try {
      let targetThreadId = activeThreadId;
      if (!targetThreadId) {
        const createRes = await apiFetch(`${apiBase}/threads`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: message.slice(0, 48) }),
        });
        if (!createRes.ok) return;
        const created = (await createRes.json()) as { thread: CrmAgencyAskAiThread };
        targetThreadId = created.thread.id;
        setThreads((prev) => [created.thread, ...prev]);
        setActiveThreadId(targetThreadId);
      }

      const res = await apiFetch(
        `${apiBase}/threads/${encodeURIComponent(targetThreadId)}/messages`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            message,
            locale,
            askBeforeChanges,
            mentionedLocationIds: mentionedIds,
            provider: selectedProvider,
            ...(selectedModel ? { model: selectedModel } : {}),
            mode: chatMode,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { thread: CrmAgencyAskAiThread };
        setThreads((prev) =>
          [data.thread, ...prev.filter((t) => t.id !== data.thread.id)].sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
          )
        );
        setMentionedIds([]);
        window.setTimeout(() => {
          scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      }
    } finally {
      setPendingUserMessage(null);
      setSending(false);
    }
  };

  const quickPrompts = useMemo(
    () =>
      locale === 'pt-BR'
        ? [
            'Resuma o desempenho de todas as sub-contas',
            'Quais sub-contas ainda não conectaram domínio?',
            'Crie um plano de onboarding para novos clientes SaaS',
          ]
        : locale === 'es'
          ? [
              'Resume el rendimiento de todas las subcuentas',
              '¿Qué subcuentas aún no conectan dominio?',
              'Crea un plan de onboarding para nuevos clientes SaaS',
            ]
          : [
              'Summarize performance across all sub-accounts',
              'Which sub-accounts still need domain setup?',
              'Draft an onboarding checklist for new SaaS clients',
            ],
    [locale]
  );

  const greetingName = userFirstName || 'Diego';
  const activeMessages = activeThread?.messages ?? [];
  const hasMessages = activeMessages.length > 0 || Boolean(pendingUserMessage);

  return (
    <div className="h-full min-h-[calc(100dvh-50px)] w-full flex bg-white overflow-hidden">
      {/* 1. Left Mini Icon Rail (matches GHL v2 Ask AI Agency) */}
      <div className="w-[52px] shrink-0 border-r border-slate-200 bg-white flex flex-col items-center justify-between py-3">
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewChat}
            title="Ask AI"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-violet-600 hover:bg-violet-50 cursor-pointer mb-1"
          >
            <Sparkles className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            title={locale === 'pt-BR' ? 'Início' : locale === 'es' ? 'Inicio' : 'Home'}
            className="w-9 h-9 rounded-lg bg-slate-100 text-slate-900 flex items-center justify-center cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            title={locale === 'pt-BR' ? 'Conversas' : locale === 'es' ? 'Chats' : 'Chats'}
            className="w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <Folder className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlusMenuOpen((p) => !p)}
            title={locale === 'pt-BR' ? 'Modelos' : locale === 'es' ? 'Plantillas' : 'Templates'}
            className="w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(true);
              setRecentsOpen(true);
            }}
            title={locale === 'pt-BR' ? 'Recentes' : locale === 'es' ? 'Recientes' : 'History'}
            className="w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <Clock className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => isSystemAdmin && onNavigateSetting?.('ai_engine')}
            title="AI Engine"
            className="w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <Plug className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            title="Alerts"
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAskBeforeChanges((p) => !p)}
            title={askBeforeChanges ? 'Ask before changes: ON' : 'Ask before changes: OFF'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
              askBeforeChanges
                ? 'text-slate-700 hover:bg-slate-100'
                : 'text-amber-600 bg-amber-50'
            }`}
          >
            <Shield className="w-4 h-4" />
          </button>
          <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center">
            {userInitials}
          </div>
        </div>
      </div>

      {/* 2. Collapsible Chats Sidebar (matches GHL v2 #f8f9fb sidebar) */}
      {sidebarOpen && (
        <aside className="hidden sm:flex w-[250px] shrink-0 border-r border-slate-200 bg-[#f8f9fb] flex-col">
          <div className="px-4 py-3.5 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-slate-900">
              {locale === 'pt-BR' ? 'Conversas' : locale === 'es' ? 'Chats' : 'Chats'}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchOpen((p) => !p)}
                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                title={locale === 'pt-BR' ? 'Buscar conversas' : locale === 'es' ? 'Buscar chats' : 'Search chats'}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                title="Collapse sidebar"
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {searchOpen && (
            <div className="px-3 pb-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  locale === 'pt-BR'
                    ? 'Buscar conversas...'
                    : locale === 'es'
                      ? 'Buscar chats...'
                      : 'Search chats...'
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-slate-600" />
              <span>
                {locale === 'pt-BR'
                  ? 'Nova conversa'
                  : locale === 'es'
                    ? 'Nuevo chat'
                    : 'New chat'}
              </span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-4 flex flex-col">
            <button
              type="button"
              onClick={() => setRecentsOpen((p) => !p)}
              className="flex items-center gap-1 px-2 py-1 text-[12px] font-semibold text-slate-800 hover:text-slate-900 cursor-pointer"
            >
              <span>
                {locale === 'pt-BR' ? 'Recentes' : locale === 'es' ? 'Recientes' : 'Recents'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${recentsOpen ? '' : '-rotate-90'}`}
              />
            </button>

            {recentsOpen && filteredThreads.length === 0 && (
              <div className="mt-10 px-4 text-center space-y-2.5">
                <div className="w-10 h-10 mx-auto rounded-full bg-slate-200/80 flex items-center justify-center text-slate-600">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="text-[13px] font-semibold text-slate-900">
                  {locale === 'pt-BR'
                    ? 'Inicie sua primeira conversa IA'
                    : locale === 'es'
                      ? 'Inicia tu primer chat de IA'
                      : 'Start your first AI chat'}
                </div>
                <p className="text-[12px] leading-relaxed text-slate-500">
                  {locale === 'pt-BR'
                    ? 'Peça insights, crie conteúdo ou resolva problemas mais rápido com IA.'
                    : locale === 'es'
                      ? 'Pide insights, crea contenido o resuelve problemas más rápido con IA.'
                      : 'Ask for insights, create content, or solve problems faster with AI.'}
                </p>
              </div>
            )}

            {recentsOpen && filteredThreads.length > 0 && (
              <div className="mt-2 space-y-1">
                {filteredThreads.map((th) => {
                  const isActive = th.id === activeThreadId;
                  const isEditing = editingThreadId === th.id;
                  return (
                    <div
                      key={th.id}
                      className={`group flex items-center justify-between gap-1 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                        isActive
                          ? 'bg-white shadow-xs ring-1 ring-slate-200 text-slate-900 font-semibold'
                          : 'text-slate-700 hover:bg-slate-200/50'
                      }`}
                    >
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => void handleRenameThread(th.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleRenameThread(th.id);
                            if (e.key === 'Escape') setEditingThreadId(null);
                          }}
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-blue-500 bg-white text-xs focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveThreadId(th.id)}
                          className="flex-1 min-w-0 text-left truncate cursor-pointer"
                        >
                          {th.title}
                        </button>
                      )}
                      {!isEditing && (
                        <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingThreadId(th.id);
                              setEditingTitle(th.title);
                            }}
                            className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                            title="Rename"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteThread(th.id)}
                            className="p-1 rounded hover:bg-rose-100 text-slate-500 hover:text-rose-600 cursor-pointer"
                            title={locale === 'pt-BR' ? 'Excluir' : locale === 'es' ? 'Eliminar' : 'Delete'}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* 3. Main Chat Canvas */}
      <main className="flex-1 min-w-0 flex flex-col bg-white relative">
        {!sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="absolute left-3 top-3 p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer z-10"
            title={locale === 'pt-BR' ? 'Abrir barra lateral de conversas' : locale === 'es' ? 'Abrir barra lateral de chats' : 'Open chats sidebar'}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        {/* Messages Area (when active chat has messages) */}
        {hasMessages && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
            <div className="max-w-3xl mx-auto space-y-5">
              {activeMessages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#155eef] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                    {m.role === 'assistant' && m.provider && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                        <span className="font-mono uppercase">
                          {m.provider} · {m.model || 'default'}{' '}
                          {m.liveApiUsed ? '● LIVE' : '○ GUIDE'}
                        </span>
                        {m.requiresConfirmation && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSend(
                                locale === 'pt-BR'
                                  ? 'Confirmado, pode prosseguir com o plano acima.'
                                  : locale === 'es'
                                    ? 'Confirmado, puedes proceder con el plan.'
                                    : 'Confirmed, please proceed with the plan above.'
                              )
                            }
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            {locale === 'pt-BR'
                              ? 'Confirmar ação'
                              : locale === 'es'
                                ? 'Confirmar acción'
                                : 'Confirm action'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {pendingUserMessage && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap bg-[#155eef] text-white">
                    {pendingUserMessage}
                  </div>
                </div>
              )}
              {sending && (
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 w-fit text-xs text-slate-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#155eef]" />
                  <span>
                    {locale === 'pt-BR'
                      ? `Processando com ${selectedProvider === 'openrouter' ? 'OpenRouter' : selectedProvider === 'gemini' ? 'Gemini' : 'HubAgy'}...`
                      : locale === 'es'
                        ? `Procesando con ${selectedProvider === 'openrouter' ? 'OpenRouter' : selectedProvider === 'gemini' ? 'Gemini' : 'HubAgy'}...`
                        : `Processing with ${selectedProvider === 'openrouter' ? 'OpenRouter' : selectedProvider === 'gemini' ? 'Gemini' : 'HubAgy'}...`}
                  </span>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>
          </div>
        )}

        {/* Composer Container (Centered vertically when empty, docked bottom when chatting) */}
        <div
          className={`w-full px-4 sm:px-8 ${
            hasMessages
              ? 'py-4 border-t border-slate-100 bg-white'
              : 'flex-1 flex flex-col items-center justify-center'
          }`}
        >
          <div className="w-full max-w-[740px] space-y-5">
            {!hasMessages && (
              <h1 className="text-center text-[26px] sm:text-[30px] font-semibold tracking-tight text-slate-900">
                {locale === 'pt-BR'
                  ? `No que você está pensando, ${greetingName}?`
                  : locale === 'es'
                    ? `¿Qué tienes en mente, ${greetingName}?`
                    : `What's on your mind, ${greetingName}?`}
              </h1>
            )}

            {/* Mentioned Sub-Accounts Pills */}
            {mentionedIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-1">
                {mentionedIds.map((id) => {
                  const loc = locations.find((l) => l.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#155eef] text-[11px] font-semibold"
                    >
                      <Building2 className="w-3 h-3" />@{loc?.friendlyName || id}
                      <button
                        type="button"
                        onClick={() => setMentionedIds((p) => p.filter((x) => x !== id))}
                        className="hover:text-blue-900 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Elevated Composer Box (GHL v2 Exact Style) */}
            <div className="relative rounded-2xl border border-slate-200 bg-white shadow-[0_6px_28px_rgba(15,23,42,0.06)] focus-within:border-slate-300 transition-colors">
              {/* @ Sub-Account Autocomplete Dropdown */}
              {mentionQuery !== null && mentionMatches.length > 0 && (
                <div className="absolute left-3 bottom-full mb-2 w-72 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-30">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {locale === 'pt-BR'
                      ? 'Sub-contas'
                      : locale === 'es'
                        ? 'Subcuentas'
                        : 'Sub-accounts'}
                  </div>
                  {mentionMatches.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handlePickMention(loc)}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#155eef] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {loc.friendlyName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">
                          {loc.id}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={hasMessages ? 2 : 3}
                value={prompt}
                onChange={(e) => handlePromptChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  locale === 'pt-BR'
                    ? 'Pergunte qualquer coisa ou digite @ para mencionar uma sub-conta'
                    : locale === 'es'
                      ? 'Pregunta lo que quieras o escribe @ para mencionar una subcuenta'
                      : 'Ask anything, or type @ to bring in a sub-account'
                }
                className="w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />

              {/* Bottom Controls Row inside Composer */}
              <div className="px-3.5 pb-3 pt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 relative">
                  <button
                    type="button"
                    onClick={() => setPlusMenuOpen((p) => !p)}
                    className="w-7 h-7 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    title="Quick prompts"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  {plusMenuOpen && (
                    <div className="absolute left-0 bottom-full mb-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-30">
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {locale === 'pt-BR'
                          ? 'Sugestões rápidas'
                          : locale === 'es'
                            ? 'Sugerencias rápidas'
                            : 'Quick prompts'}
                      </div>
                      {quickPrompts.map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          onClick={() => void handleSend(qp)}
                          className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {qp}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Ask before changes dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setSafetyMenuOpen((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12.5px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Hand className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        {askBeforeChanges
                          ? locale === 'pt-BR'
                            ? 'Perguntar antes de alterar'
                            : locale === 'es'
                              ? 'Preguntar antes de cambiar'
                              : 'Ask before changes'
                          : locale === 'pt-BR'
                            ? 'Executar direto'
                            : locale === 'es'
                              ? 'Ejecutar directo'
                              : 'Run automatically'}
                      </span>
                      <ChevronDown className="w-3 h-3 text-slate-500" />
                    </button>
                    {safetyMenuOpen && (
                      <div className="absolute left-0 bottom-full mb-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-30">
                        <button
                          type="button"
                          onClick={() => {
                            setAskBeforeChanges(true);
                            setSafetyMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs cursor-pointer ${
                            askBeforeChanges
                              ? 'bg-blue-50 text-[#155eef] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {locale === 'pt-BR'
                            ? 'Perguntar antes de alterar (seguro)'
                            : locale === 'es'
                              ? 'Preguntar antes de cambiar (seguro)'
                              : 'Ask before changes (recommended)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAskBeforeChanges(false);
                            setSafetyMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs cursor-pointer ${
                            !askBeforeChanges
                              ? 'bg-blue-50 text-[#155eef] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {locale === 'pt-BR'
                            ? 'Executar automaticamente'
                            : locale === 'es'
                              ? 'Ejecutar automáticamente'
                              : 'Run automatically'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Subtle Provider, Live HubAgy Model & Mode Selector */}
                  {aiEngine && (
                    <select
                      aria-label="AI Engine"
                      value={selectedProvider}
                      onChange={(e) => setSelectedProvider(e.target.value as 'auto' | LLMProviderId)}
                      className="hidden sm:inline-block px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-slate-600 focus:outline-none cursor-pointer"
                    >
                      <option value="auto">
                        {aiEngine.activeProvider === 'hubagy'
                          ? 'HubAgy'
                          : aiEngine.activeProvider === 'openrouter'
                            ? 'OpenRouter'
                            : aiEngine.activeProvider}
                      </option>
                      {aiEngine.providers
                        .filter((p) => p.enabled)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                    </select>
                  )}

                  {(selectedProvider === 'hubagy' ||
                    (selectedProvider === 'auto' && aiEngine?.activeProvider === 'hubagy')) &&
                    hubagyModels.length > 0 && (
                      <>
                        <select
                          aria-label="HubAgy Model"
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          className="hidden md:inline-block max-w-[165px] px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-slate-600 focus:outline-none cursor-pointer"
                        >
                          {hubagyModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.id}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setChatMode((prev) => (prev === 'chat' ? 'agent' : 'chat'))}
                          title={
                            chatMode === 'agent'
                              ? 'HubAgy Agent Gateway (/v1/agent)'
                              : 'HubAgy Fast Chat (/v1/chat/completions)'
                          }
                          className={`hidden md:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                            chatMode === 'agent'
                              ? 'bg-violet-50 border-violet-300 text-violet-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {chatMode === 'agent' ? 'Agent' : 'Chat'}
                        </button>
                      </>
                    )}

                  {isSystemAdmin && onNavigateSetting && (
                    <button
                      type="button"
                      onClick={() => onNavigateSetting('ai_engine')}
                      title={locale === 'pt-BR' ? 'Gerenciar Motor de IA (HubAgy / OpenRouter)' : locale === 'es' ? 'Gestionar Motor IA (HubAgy / OpenRouter)' : 'Manage AI Engine (HubAgy / OpenRouter)'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-violet-700 hover:bg-violet-50 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      listening
                        ? 'bg-rose-100 text-rose-600'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title={locale === 'pt-BR' ? 'Entrada por voz' : locale === 'es' ? 'Entrada por voz' : 'Voice input'}
                  >
                    {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSend()}
                    aria-label={locale === 'pt-BR' ? 'Enviar' : locale === 'es' ? 'Enviar' : 'Send'}
                    className="w-9 h-9 rounded-full bg-[#0d6efd] hover:bg-[#0b5ed7] disabled:bg-slate-300 text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <p className="text-center text-[12px] text-slate-500">
              {locale === 'pt-BR'
                ? 'A Ask AI pode cometer erros. Verifique informações importantes.'
                : locale === 'es'
                  ? 'Ask AI puede cometer errores. Verifica la información importante.'
                  : 'Ask AI can make mistakes. Check important info.'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
