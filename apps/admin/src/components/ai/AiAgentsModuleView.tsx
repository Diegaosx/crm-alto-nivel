import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AI_AGENTS_TABS,
  AiAgentsTabKey,
  AiUsagePeriod,
  CONVERSATION_AI_CHANNELS,
  ContentAiSource,
  ConversationAiChannel,
  ConversationAiMode,
  CrmAgentLogEntry,
  CrmAgentTemplateDef,
  CrmAiUsageOverview,
  CrmContentAiItem,
  CrmConversationAiAgent,
  CrmConversationAiSession,
  CrmKnowledgeBase,
  CrmManagedAgent,
  CrmManagedAgentFolder,
  CrmVoiceAiAgent,
  Locale,
  MANAGED_AGENT_USE_CASES,
  ManagedAgentUseCaseId,
  getCrmS09Translations,
} from '@kore-base/shared';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  FolderPlus,
  MessageSquare,
  Mic,
  PhoneCall,
  PhoneOff,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../api';
import {
  AgentLogsTab,
  AgentTemplatesTab,
  AiUsageTab,
  ContentAiTab,
} from './AiAgentsTabsSecondary';

interface AiAgentsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const TAB_TO_PATH: Record<AiAgentsTabKey, string> = {
  managed_agents: '/ai-agents/agent-studio',
  voice_ai: '/ai-agents/voice-ai',
  conversation_ai: '/ai-agents/conversation-ai',
  knowledge_base: '/ai-agents/knowledge-base',
  agent_templates: '/ai-agents/agent-templates',
  content_ai: '/ai-agents/content-ai',
  agent_logs: '/ai-agents/agent-logs',
  ai_usage: '/ai-agents/ai-usage',
};

function resolveTab(subPath: string): AiAgentsTabKey {
  if (subPath.startsWith('/ai-agents/voice-ai')) return 'voice_ai';
  if (subPath.startsWith('/ai-agents/conversation-ai')) return 'conversation_ai';
  if (subPath.startsWith('/ai-agents/knowledge-base')) return 'knowledge_base';
  if (subPath.startsWith('/ai-agents/agent-templates')) return 'agent_templates';
  if (subPath.startsWith('/ai-agents/content-ai')) return 'content_ai';
  if (subPath.startsWith('/ai-agents/agent-logs')) return 'agent_logs';
  if (subPath.startsWith('/ai-agents/ai-usage')) return 'ai_usage';
  return 'managed_agents';
}

export const AiAgentsModuleView: React.FC<AiAgentsModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const [activeTab, setActiveTab] = useState<AiAgentsTabKey>(() => resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Tab 1: Managed Agents
  const [folders, setFolders] = useState<CrmManagedAgentFolder[]>([]);
  const [managedAgents, setManagedAgents] = useState<CrmManagedAgent[]>([]);
  const [folderName, setFolderName] = useState('');
  const [newManagedName, setNewManagedName] = useState('');
  const [newManagedUseCase, setNewManagedUseCase] = useState<ManagedAgentUseCaseId>(
    MANAGED_AGENT_USE_CASES[0].id
  );

  // Tab 2: Voice AI
  const [voiceAgents, setVoiceAgents] = useState<CrmVoiceAiAgent[]>([]);
  const [newVoiceName, setNewVoiceName] = useState('');
  const [activeCall, setActiveCall] = useState<{ agentName: string; summary: string } | null>(null);

  // Tab 3: Conversation AI
  const [convAgents, setConvAgents] = useState<CrmConversationAiAgent[]>([]);
  const [convSessions, setConvSessions] = useState<CrmConversationAiSession[]>([]);
  const [convKpis, setConvKpis] = useState({
    totalUniqueContacts: 0,
    totalActionsTriggered: 0,
    totalAppointmentsBooked: 0,
    timeSavedMinutes: 0,
    totalMessages: 0,
    avgMessagesPerContact: 0,
  });
  const [newConvName, setNewConvName] = useState('');
  const [newConvChannels, setNewConvChannels] = useState<ConversationAiChannel[]>([
    'sms',
    'whatsapp',
    'live_chat',
  ]);

  // Tab 4: Knowledge Base
  const [kbs, setKbs] = useState<CrmKnowledgeBase[]>([]);
  const [selectedKbId, setSelectedKbId] = useState<string | null>(null);
  const [kbSearchQuery, setKbSearchQuery] = useState('');
  const [kbSearchHits, setKbSearchHits] = useState<Array<{ title: string; snippet: string }>>([]);
  const [newKbName, setNewKbName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  // Tabs 5-8
  const [templates, setTemplates] = useState<CrmAgentTemplateDef[]>([]);
  const [contentItems, setContentItems] = useState<CrmContentAiItem[]>([]);
  const [totalWords, setTotalWords] = useState(0);
  const [wordsPerDay, setWordsPerDay] = useState(0);
  const [logs, setLogs] = useState<CrmAgentLogEntry[]>([]);
  const [usage, setUsage] = useState<CrmAiUsageOverview | null>(null);
  const [usagePeriod, setUsagePeriod] = useState<AiUsagePeriod>('30d');

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/ai-agents`;
  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    setActiveTab(resolveTab(activeSubPath));
  }, [activeSubPath]);

  const loadManaged = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/managed`, { headers });
    if (!res.ok) return;
    const data = (await res.json()) as {
      folders: CrmManagedAgentFolder[];
      agents: CrmManagedAgent[];
    };
    setFolders(data.folders || []);
    setManagedAgents(data.agents || []);
  }, [apiBase, headers]);

  const loadVoice = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/voice`, { headers });
    if (!res.ok) return;
    const data = (await res.json()) as { agents: CrmVoiceAiAgent[] };
    setVoiceAgents(data.agents || []);
  }, [apiBase, headers]);

  const loadConv = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/conversation`, { headers });
    if (!res.ok) return;
    const data = (await res.json()) as {
      agents: CrmConversationAiAgent[];
      sessions: CrmConversationAiSession[];
      kpis: typeof convKpis;
    };
    setConvAgents(data.agents || []);
    setConvSessions(data.sessions || []);
    if (data.kpis) setConvKpis(data.kpis);
  }, [apiBase, headers]);

  const loadKbs = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/knowledge-bases`, { headers });
    if (!res.ok) return;
    const data = (await res.json()) as { knowledgeBases: CrmKnowledgeBase[] };
    setKbs(data.knowledgeBases || []);
    setSelectedKbId((prev) => prev || data.knowledgeBases?.[0]?.id || null);
  }, [apiBase, headers]);

  const loadTemplates = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/templates`, { headers });
    if (!res.ok) return;
    const data = (await res.json()) as { templates: CrmAgentTemplateDef[] };
    setTemplates(data.templates || []);
  }, [apiBase, headers]);

  const loadContent = useCallback(
    async (kind: 'text' | 'image' = 'text', source: ContentAiSource = 'all') => {
      const qs = new URLSearchParams({ kind, source });
      const res = await apiFetch(`${apiBase}/content?${qs.toString()}`, { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: CrmContentAiItem[];
        totalWords: number;
        wordsPerDay: number;
      };
      setContentItems(data.items || []);
      setTotalWords(data.totalWords || 0);
      setWordsPerDay(data.wordsPerDay || 0);
    },
    [apiBase, headers]
  );

  const loadLogs = useCallback(
    async (product = 'all', search = '') => {
      const qs = new URLSearchParams({ product, search });
      const res = await apiFetch(`${apiBase}/logs?${qs.toString()}`, { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { logs: CrmAgentLogEntry[] };
      setLogs(data.logs || []);
    },
    [apiBase, headers]
  );

  const loadUsage = useCallback(
    async (period: AiUsagePeriod = usagePeriod) => {
      const res = await apiFetch(`${apiBase}/usage?period=${encodeURIComponent(period)}`, {
        headers,
      });
      if (!res.ok) return;
      const data = (await res.json()) as { usage: CrmAiUsageOverview };
      setUsage(data.usage || null);
    },
    [apiBase, headers, usagePeriod]
  );

  useEffect(() => {
    if (activeTab === 'managed_agents') void loadManaged();
    else if (activeTab === 'voice_ai') void loadVoice();
    else if (activeTab === 'conversation_ai') void loadConv();
    else if (activeTab === 'knowledge_base') void loadKbs();
    else if (activeTab === 'agent_templates') void loadTemplates();
    else if (activeTab === 'content_ai') void loadContent('text', 'all');
    else if (activeTab === 'agent_logs') void loadLogs('all', '');
    else if (activeTab === 'ai_usage') void loadUsage(usagePeriod);
  }, [
    activeTab,
    loadManaged,
    loadVoice,
    loadConv,
    loadKbs,
    loadTemplates,
    loadContent,
    loadLogs,
    loadUsage,
    usagePeriod,
  ]);

  const handleSelectTab = (tab: AiAgentsTabKey) => {
    setActiveTab(tab);
    onNavigateSubPath(TAB_TO_PATH[tab]);
  };

  const selectedKb = useMemo(
    () => kbs.find((kb) => kb.id === selectedKbId) ?? kbs[0] ?? null,
    [kbs, selectedKbId]
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold flex items-center gap-2 ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* 8 Exact Top Sub-Nav Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto">
        {AI_AGENTS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleSelectTab(tab)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
              activeTab === tab
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.tabs[tab]}
          </button>
        ))}
      </div>

      {/* TAB 1: MANAGED AGENTS */}
      {activeTab === 'managed_agents' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-600" />
                {t.managed.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{t.managed.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!folderName.trim()) return;
                  const res = await apiFetch(`${apiBase}/managed/folders`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name: folderName.trim() }),
                  });
                  if (res.ok) {
                    setFolderName('');
                    showToast('ok', 'Folder created');
                    void loadManaged();
                  }
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder={t.managed.newFolder}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs w-36"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch(`${apiBase}/managed`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                      name: newManagedName.trim() || undefined,
                      useCaseId: newManagedUseCase,
                    }),
                  });
                  if (res.ok) {
                    setNewManagedName('');
                    showToast('ok', 'Managed agent created');
                    void loadManaged();
                  }
                }}
                className="flex flex-wrap gap-1.5"
              >
                <input
                  type="text"
                  value={newManagedName}
                  onChange={(e) => setNewManagedName(e.target.value)}
                  placeholder="Agent name"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs w-36"
                />
                <select
                  value={newManagedUseCase}
                  onChange={(e) => setNewManagedUseCase(e.target.value as ManagedAgentUseCaseId)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {MANAGED_AGENT_USE_CASES.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.title}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.managed.createBtn}
                </button>
              </form>
            </div>
          </div>

          {folders.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {folders.map((f) => (
                <div
                  key={f.id}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  {f.name} ({f.agentCount})
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t.managed.useCasesTitle}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MANAGED_AGENT_USE_CASES.map((uc) => (
                <div
                  key={uc.id}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{uc.title}</div>
                    <p className="text-[11px] text-slate-500 mt-1">{uc.description}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      {uc.defaultTrigger}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/managed`, {
                          method: 'POST',
                          headers,
                          body: JSON.stringify({ useCaseId: uc.id }),
                        });
                        if (res.ok) {
                          showToast('ok', `Created ${uc.title}`);
                          void loadManaged();
                        }
                      }}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3 inline mr-0.5" />
                      Launch
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {managedAgents.map((agent) => (
              <div key={agent.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">{agent.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {agent.model} | {agent.triggerType} | {agent.autonomy} | runs: {agent.runCount}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/managed/${agent.id}/run`, {
                        method: 'POST',
                        headers,
                      });
                      if (res.ok) {
                        showToast('ok', 'Agent run logged');
                        void loadManaged();
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {t.managed.runNow}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/managed/${agent.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) void loadManaged();
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: VOICE AI */}
      {activeTab === 'voice_ai' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Mic className="w-5 h-5 text-blue-600" />
              {t.voice.title}
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newVoiceName.trim()) return;
                const res = await apiFetch(`${apiBase}/voice`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newVoiceName.trim(), language: locale }),
                });
                if (res.ok) {
                  setNewVoiceName('');
                  showToast('ok', 'Voice agent created');
                  void loadVoice();
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newVoiceName}
                onChange={(e) => setNewVoiceName(e.target.value)}
                placeholder="Voice agent name"
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                {t.voice.createBtn}
              </button>
            </form>
          </div>

          {activeCall && (
            <div className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-emerald-400">{t.voice.testCallActive}</div>
                <div className="text-sm font-semibold mt-0.5">{activeCall.agentName}</div>
                <div className="text-xs text-slate-300 mt-0.5">{activeCall.summary}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                {t.voice.endCallBtn}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {voiceAgents.map((agent) => (
              <div key={agent.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{agent.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {agent.direction} | {agent.voiceName} | {agent.language} | {agent.speed}x
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase">
                    {agent.status}
                  </span>
                </div>
                <div className="text-xs text-slate-600">{agent.initialMessage}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{agent.workingHours}</span>
                  <span>Test calls: {agent.testCallsCount}</span>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/voice/${agent.id}/test-call`, {
                        method: 'POST',
                        headers,
                      });
                      if (res.ok) {
                        const data = (await res.json()) as {
                          agent: CrmVoiceAiAgent;
                          callSummary: string;
                        };
                        setActiveCall({ agentName: data.agent.name, summary: data.callSummary });
                        void loadVoice();
                      }
                    }}
                    className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    {t.voice.testCallBtn}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/voice/${agent.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) void loadVoice();
                    }}
                    className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CONVERSATION AI */}
      {activeTab === 'conversation_ai' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-blue-600" />
                {t.conv.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{t.conv.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectTab('knowledge_base')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              {t.conv.manageKb}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: t.conv.kpiContacts, value: convKpis.totalUniqueContacts },
              { label: t.conv.kpiActions, value: convKpis.totalActionsTriggered },
              { label: t.conv.kpiAppointments, value: convKpis.totalAppointmentsBooked },
              { label: t.conv.kpiTimeSaved, value: `${convKpis.timeSavedMinutes}m` },
              { label: t.conv.kpiMessages, value: convKpis.totalMessages },
              { label: t.conv.kpiAvgMessages, value: convKpis.avgMessagesPerContact.toFixed(1) },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-semibold text-slate-500 truncate">{card.label}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{card.value}</div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newConvName.trim()) return;
              const res = await apiFetch(`${apiBase}/conversation`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newConvName.trim(), channels: newConvChannels }),
              });
              if (res.ok) {
                setNewConvName('');
                showToast('ok', 'Conversation agent created');
                void loadConv();
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newConvName}
                onChange={(e) => setNewConvName(e.target.value)}
                placeholder="New conversation agent name"
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                {t.conv.createBtn}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {CONVERSATION_AI_CHANNELS.map((ch) => {
                const checked = newConvChannels.includes(ch);
                return (
                  <label key={ch} className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewConvChannels((prev) =>
                          checked ? prev.filter((x) => x !== ch) : [...prev, ch]
                        )
                      }
                    />
                    <span>{ch}</span>
                  </label>
                );
              })}
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {convAgents.map((agent) => (
              <div key={agent.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">{agent.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Channels: {agent.channels.join(', ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(['off', 'suggestive', 'auto_pilot'] as ConversationAiMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/conversation/${agent.id}/mode`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ mode }),
                        });
                        if (res.ok) void loadConv();
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                        agent.mode === mode
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/conversation/${agent.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) void loadConv();
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-900">
              {t.conv.totalConversations} ({convSessions.length})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
                <tr>
                  <th className="px-4 py-2">Contact</th>
                  <th className="px-4 py-2">Agent</th>
                  <th className="px-4 py-2">Channel</th>
                  <th className="px-4 py-2">Messages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {convSessions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{s.contactName}</td>
                    <td className="px-4 py-2 text-slate-600">{s.agentName}</td>
                    <td className="px-4 py-2 font-mono text-[11px]">{s.channel}</td>
                    <td className="px-4 py-2">{s.messagesCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: KNOWLEDGE BASE */}
      {activeTab === 'knowledge_base' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  {t.kb.title}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{t.kb.subtitle}</p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newKbName.trim()) return;
                  const res = await apiFetch(`${apiBase}/knowledge-bases`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name: newKbName.trim() }),
                  });
                  if (res.ok) {
                    setNewKbName('');
                    showToast('ok', 'Knowledge Base created');
                    void loadKbs();
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newKbName}
                  onChange={(e) => setNewKbName(e.target.value)}
                  placeholder="KB name"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.kb.createBtn}
                </button>
              </form>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiFetch(`${apiBase}/knowledge-bases/search`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ query: kbSearchQuery }),
                });
                if (res.ok) {
                  const data = (await res.json()) as {
                    matches: Array<{ title: string; snippet: string }>;
                  };
                  setKbSearchHits(data.matches || []);
                }
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={kbSearchQuery}
                  onChange={(e) => setKbSearchQuery(e.target.value)}
                  placeholder={t.kb.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t.kb.searchBtn}
              </button>
            </form>

            {kbSearchHits.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 space-y-1.5">
                {kbSearchHits.map((hit, idx) => (
                  <div key={idx} className="text-xs">
                    <span className="font-bold text-blue-900">{hit.title}: </span>
                    <span className="text-blue-800">{hit.snippet}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {kbs.map((kb) => (
              <button
                key={kb.id}
                type="button"
                onClick={() => setSelectedKbId(kb.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  selectedKb?.id === kb.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {kb.name}
              </button>
            ))}
          </div>

          {selectedKb && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase text-slate-500">Web Sources</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newSourceUrl.trim()) return;
                    const res = await apiFetch(
                      `${apiBase}/knowledge-bases/${selectedKb.id}/sources`,
                      {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({
                          type: 'url',
                          title: newSourceUrl.trim(),
                          contentOrUrl: newSourceUrl.trim(),
                        }),
                      }
                    );
                    if (!res.ok) {
                      const err = (await res.json().catch(() => ({}))) as { error?: string };
                      showToast('error', err.error || 'Blocked URL');
                      return;
                    }
                    setNewSourceUrl('');
                    showToast('ok', 'Source indexed');
                    void loadKbs();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    placeholder="https://example.com/faq"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.kb.addSourceBtn}
                  </button>
                </form>
                <div className="space-y-2">
                  {selectedKb.sources.map((src) => (
                    <div key={src.id} className="p-2.5 rounded-lg bg-slate-50 text-xs">
                      <div className="font-semibold text-slate-900">{src.title}</div>
                      <div className="text-slate-500 truncate">{src.contentOrUrl}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase text-slate-500">
                  FAQs & {t.kb.gapsLabel}
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newFaqQ.trim() || !newFaqA.trim()) return;
                    const res = await apiFetch(`${apiBase}/knowledge-bases/${selectedKb.id}/faqs`, {
                      method: 'POST',
                      headers,
                      body: JSON.stringify({ question: newFaqQ.trim(), answer: newFaqA.trim() }),
                    });
                    if (res.ok) {
                      setNewFaqQ('');
                      setNewFaqA('');
                      showToast('ok', 'FAQ added');
                      void loadKbs();
                    }
                  }}
                  className="space-y-2"
                >
                  <input
                    type="text"
                    value={newFaqQ}
                    onChange={(e) => setNewFaqQ(e.target.value)}
                    placeholder="Question"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFaqA}
                      onChange={(e) => setNewFaqA(e.target.value)}
                      placeholder="Answer"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.kb.addFaqBtn}
                    </button>
                  </div>
                </form>

                {selectedKb.gaps.filter((g) => !g.resolved).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-amber-700">{t.kb.gapsLabel}</div>
                    {selectedKb.gaps
                      .filter((g) => !g.resolved)
                      .map((gap) => (
                        <div
                          key={gap.id}
                          className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <span>
                            {gap.question} ({gap.askedCount}x)
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch(
                                `${apiBase}/knowledge-bases/${selectedKb.id}/gaps/${gap.id}/resolve`,
                                {
                                  method: 'POST',
                                  headers,
                                  body: JSON.stringify({
                                    answer: `Official response for: ${gap.question}`,
                                  }),
                                }
                              );
                              if (res.ok) {
                                showToast('ok', 'Gap converted to FAQ');
                                void loadKbs();
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            {t.kb.convertGapBtn}
                          </button>
                        </div>
                      ))}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {selectedKb.faqs.map((faq) => (
                    <div key={faq.id} className="p-2.5 rounded-lg bg-slate-50 text-xs">
                      <div className="font-semibold text-slate-900">{faq.question}</div>
                      <div className="text-slate-600 mt-0.5">{faq.answer}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'agent_templates' && (
        <AgentTemplatesTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          templates={templates}
          onInstalled={() => {
            void loadVoice();
            void loadConv();
          }}
          showToast={showToast}
        />
      )}

      {activeTab === 'content_ai' && (
        <ContentAiTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          items={contentItems}
          totalWords={totalWords}
          wordsPerDay={wordsPerDay}
          onRefresh={(kind, source) => void loadContent(kind, source)}
          showToast={showToast}
        />
      )}

      {activeTab === 'agent_logs' && (
        <AgentLogsTab
          locale={locale}
          logs={logs}
          onFilterChange={(product, search) => void loadLogs(product, search)}
        />
      )}

      {activeTab === 'ai_usage' && (
        <AiUsageTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          usage={usage}
          period={usagePeriod}
          onPeriodChange={(p) => {
            setUsagePeriod(p);
            void loadUsage(p);
          }}
          onUpdated={setUsage}
          showToast={showToast}
        />
      )}
    </div>
  );
};
