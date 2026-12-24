import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMPOSER_CHANNELS,
  CONVERSATION_CHANNELS,
  ComposerChannel,
  ConversationBulkOperation,
  ConversationChannel,
  CrmConversationMessage,
  CrmConversationThread,
  CrmSnippet,
  CrmTriggerLink,
  INBOX_QUICK_TABS,
  INBOX_SCOPES,
  InboxQuickTab,
  InboxScope,
  Locale,
  SlaStatus,
  getCrmS06Translations,
} from '@kore-base/shared';
import {
  Archive,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Link2,
  Mail,
  MessageCircle,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface ConversationsInboxViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  snippets: CrmSnippet[];
  triggerLinks: CrmTriggerLink[];
  defaultReplyChannel: ComposerChannel;
  showSystemMessages: boolean;
  onNavigateSubPath: (subPath: string) => void;
}

type RightPanelTab =
  | 'contact'
  | 'appointments'
  | 'opportunities'
  | 'payments'
  | 'tasks'
  | 'notes'
  | 'documents';

const TEAM_ASSIGNEES = ['sales@crm.local', 'support@crm.local', 'manager@crm.local'];
const CUSTOM_VALUE_CHIPS = [
  '{{contact.first_name}}',
  '{{contact.name}}',
  '{{contact.email}}',
  '{{user.name}}',
  '{{location.name}}',
];

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return date.toLocaleDateString();
}

function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ChannelBadgeIcon({
  channel,
  className = 'w-3.5 h-3.5',
}: {
  channel: ConversationChannel;
  className?: string;
}) {
  switch (channel) {
    case 'email':
      return <Mail className={className} />;
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'live_chat':
      return <Globe className={className} />;
    case 'voice_call':
      return <PhoneCall className={className} />;
    case 'payment':
      return <DollarSign className={className} />;
    case 'review':
      return <Star className={className} />;
    case 'internal_comment':
      return <StickyNote className={className} />;
    default:
      return <MessageSquare className={className} />;
  }
}

function channelPillClasses(channel: ConversationChannel): string {
  switch (channel) {
    case 'whatsapp':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'email':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'live_chat':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'voice_call':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'payment':
      return 'bg-teal-50 text-teal-700 border-teal-200';
    case 'review':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'internal_comment':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'ig_dm':
      return 'bg-pink-50 text-pink-700 border-pink-200';
    case 'fb_messenger':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function slaBadgeClasses(status: SlaStatus): string {
  if (status === 'breached') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (status === 'warning') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function initialsOf(name: string): string {
  return (name || 'C')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

export function ConversationsInboxView({
  token,
  locationId,
  locale,
  snippets,
  triggerLinks,
  defaultReplyChannel,
  showSystemMessages,
  onNavigateSubPath,
}: ConversationsInboxViewProps) {
  const t = getCrmS06Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [scope, setScope] = useState<InboxScope>('team_inbox');
  const [quickTab, setQuickTab] = useState<InboxQuickTab>('all');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [directionFilter, setDirectionFilter] = useState<string>('all');
  const [slaFilter, setSlaFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('');

  const [threads, setThreads] = useState<CrmConversationThread[]>([]);
  const [counts, setCounts] = useState({ unread: 0, all: 0, recent: 0, starred: 0 });
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [activeThread, setActiveThread] = useState<CrmConversationThread | null>(null);
  const [messages, setMessages] = useState<CrmConversationMessage[]>([]);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState<string>(TEAM_ASSIGNEES[0]);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const [composerChannel, setComposerChannel] = useState<ComposerChannel>(defaultReplyChannel);
  const [composerSubject, setComposerSubject] = useState('');
  const [composerBody, setComposerBody] = useState('');
  const [scheduleFor, setScheduleFor] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [openToolMenu, setOpenToolMenu] = useState<
    null | 'snippet' | 'trigger_link' | 'custom_value'
  >(null);
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);

  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightTab, setRightTab] = useState<RightPanelTab>('contact');

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState({
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    channel: 'sms' as ComposerChannel,
    subject: '',
    body: '',
  });
  const [toast, setToast] = useState<string | null>(null);

  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setComposerChannel(defaultReplyChannel);
  }, [defaultReplyChannel]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const fetchThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const qs = new URLSearchParams({ scope, quickTab });
      if (search.trim()) qs.set('search', search.trim());
      if (channelFilter !== 'all') qs.set('channel', channelFilter);
      if (directionFilter !== 'all') qs.set('direction', directionFilter);
      if (slaFilter !== 'all') qs.set('slaStatus', slaFilter);
      if (assigneeFilter !== 'all') qs.set('assignedTo', assigneeFilter);
      if (tagFilter.trim()) qs.set('tag', tagFilter.trim());

      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/conversations?${qs.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        threads: CrmConversationThread[];
        counts: { unread: number; all: number; recent: number; starred: number };
      };
      setThreads(data.threads || []);
      if (data.counts) setCounts(data.counts);
      setSelectedThreadId((prev) => {
        if (prev && data.threads.some((th) => th.id === prev)) return prev;
        return data.threads[0]?.id ?? null;
      });
    } finally {
      setLoadingThreads(false);
    }
  }, [
    locationId,
    token,
    scope,
    quickTab,
    search,
    channelFilter,
    directionFilter,
    slaFilter,
    assigneeFilter,
    tagFilter,
  ]);

  useEffect(() => {
    void fetchThreads();
  }, [fetchThreads]);

  const fetchThreadDetail = useCallback(
    async (threadId: string) => {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/${encodeURIComponent(
          threadId
        )}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        thread: CrmConversationThread;
        messages: CrmConversationMessage[];
      };
      setActiveThread(data.thread);
      setMessages(data.messages || []);
      window.setTimeout(() => {
        timelineEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
    },
    [locationId, token]
  );

  useEffect(() => {
    if (!selectedThreadId) {
      setActiveThread(null);
      setMessages([]);
      return;
    }
    void fetchThreadDetail(selectedThreadId);
  }, [selectedThreadId, fetchThreadDetail]);

  const visibleMessages = useMemo(() => {
    if (showSystemMessages) return messages;
    return messages.filter((m) => m.channel !== 'payment' && m.channel !== 'review');
  }, [messages, showSystemMessages]);

  const handleBulkAction = async (operation: ConversationBulkOperation) => {
    if (selectedBulkIds.length === 0) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/bulk`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          operation,
          threadIds: selectedBulkIds,
          assignedTo: operation === 'assign' ? bulkAssignee : undefined,
        }),
      }
    );
    if (!res.ok) return;
    setSelectedBulkIds([]);
    await fetchThreads();
    if (selectedThreadId) {
      if (operation === 'delete' && selectedBulkIds.includes(selectedThreadId)) {
        setSelectedThreadId(null);
      } else {
        await fetchThreadDetail(selectedThreadId);
      }
    }
  };

  const handleUpdateThread = async (patch: Record<string, unknown>) => {
    if (!activeThread) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/${encodeURIComponent(
        activeThread.id
      )}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(patch),
      }
    );
    if (!res.ok) return;
    const data = (await res.json()) as { thread: CrmConversationThread };
    setActiveThread(data.thread);
    await fetchThreads();
  };

  const handleDeleteActiveThread = async () => {
    if (!activeThread) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/${encodeURIComponent(
        activeThread.id
      )}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return;
    setSelectedThreadId(null);
    await fetchThreads();
  };

  const handleSendMessage = async () => {
    if (!activeThread || !composerBody.trim() || sending) return;
    setSending(true);
    try {
      const attachments = attachedFileName
        ? [{ name: attachedFileName, url: `#attachment-${encodeURIComponent(attachedFileName)}` }]
        : undefined;
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/${encodeURIComponent(
          activeThread.id
        )}/messages`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            channel: composerChannel,
            subject: composerChannel === 'email' ? composerSubject.trim() || undefined : undefined,
            body: composerBody.trim(),
            attachments,
            scheduledFor: scheduleFor ? new Date(scheduleFor).toISOString() : null,
          }),
        }
      );
      if (!res.ok) return;
      setComposerBody('');
      setComposerSubject('');
      setAttachedFileName(null);
      setScheduleFor('');
      setScheduleOpen(false);
      await fetchThreadDetail(activeThread.id);
      await fetchThreads();
    } finally {
      setSending(false);
    }
  };

  const handleAiSuggest = async () => {
    if (!activeThread || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/${encodeURIComponent(
          activeThread.id
        )}/ai-suggest`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ locale }),
        }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { suggestion: string };
      if (data.suggestion) setComposerBody(data.suggestion);
    } finally {
      setAiLoading(false);
    }
  };

  const handleComposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeForm.contactName.trim() || !composeForm.body.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/compose`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(composeForm),
      }
    );
    if (!res.ok) return;
    const data = (await res.json()) as { thread: CrmConversationThread };
    setComposeOpen(false);
    setComposeForm({
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      channel: 'sms',
      subject: '',
      body: '',
    });
    await fetchThreads();
    setSelectedThreadId(data.thread.id);
  };

  const insertIntoComposer = (snippetText: string, subjectText?: string) => {
    setComposerBody((prev) => (prev ? `${prev} ${snippetText}` : snippetText));
    if (subjectText && composerChannel === 'email' && !composerSubject) {
      setComposerSubject(subjectText);
    }
    setOpenToolMenu(null);
  };

  const allSelected = threads.length > 0 && selectedBulkIds.length === threads.length;

  return (
    <div className="relative bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex h-[calc(100dvh-116px)] min-h-[580px]">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {/* LEFT COLUMN: THREAD LIST (320px) */}
      <aside className="w-[320px] shrink-0 border-r border-slate-200 flex flex-col bg-white">
        <div className="p-3 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Inbox scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as InboxScope)}
              className="text-sm font-semibold text-slate-900 bg-transparent border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {INBOX_SCOPES.map((sc) => (
                <option key={sc} value={sc}>
                  {t.inbox.scopes[sc]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.inbox.composeBtn}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {INBOX_QUICK_TABS.map((qt) => (
              <button
                key={qt}
                type="button"
                onClick={() => setQuickTab(qt)}
                className={`text-[11px] font-medium py-1 px-2 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  quickTab === qt
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.inbox.quickTabs[qt]} ({counts[qt]})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 relative">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.inbox.searchPlaceholder}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setFilterOpen((p) => !p)}
              title={t.inbox.filtersBtn}
              className={`p-1.5 rounded-lg border cursor-pointer ${
                filterOpen ||
                channelFilter !== 'all' ||
                directionFilter !== 'all' ||
                slaFilter !== 'all' ||
                assigneeFilter !== 'all' ||
                tagFilter.trim() !== ''
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
            </button>

            {filterOpen && (
              <div className="absolute left-0 right-0 top-9 z-30 bg-white border border-slate-200 rounded-lg shadow-xl p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{t.inbox.filtersBtn}</span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  className="w-full border border-slate-200 rounded px-2 py-1"
                >
                  <option value="all">{t.common.all} Channels</option>
                  {CONVERSATION_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {t.inbox.channels[ch]}
                    </option>
                  ))}
                </select>
                <select
                  value={directionFilter}
                  onChange={(e) => setDirectionFilter(e.target.value)}
                  className="w-full border border-slate-200 rounded px-2 py-1"
                >
                  <option value="all">{t.common.all} Direction</option>
                  <option value="inbound">Inbound</option>
                  <option value="outbound">Outbound</option>
                  <option value="internal">Internal</option>
                </select>
                <select
                  value={slaFilter}
                  onChange={(e) => setSlaFilter(e.target.value)}
                  className="w-full border border-slate-200 rounded px-2 py-1"
                >
                  <option value="all">{t.common.all} SLA</option>
                  <option value="ok">{t.inbox.slaBadges.ok}</option>
                  <option value="warning">{t.inbox.slaBadges.warning}</option>
                  <option value="breached">{t.inbox.slaBadges.breached}</option>
                </select>
                <select
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="w-full border border-slate-200 rounded px-2 py-1"
                >
                  <option value="all">{t.common.all} Owners</option>
                  <option value="unassigned">{t.inbox.unassigned}</option>
                  {TEAM_ASSIGNEES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  placeholder={L('Tag...', 'Etiqueta...', 'Tag...')}
                  className="w-full border border-slate-200 rounded px-2 py-1"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(e) =>
                  setSelectedBulkIds(e.target.checked ? threads.map((th) => th.id) : [])
                }
                className="rounded border-slate-300"
              />
              <span>{t.inbox.selectAll}</span>
            </label>
            {selectedBulkIds.length > 0 && (
              <span className="font-semibold text-blue-700">{selectedBulkIds.length}</span>
            )}
          </div>

          {selectedBulkIds.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-2 space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {(
                  ['mark_read', 'mark_unread', 'star', 'unstar', 'delete'] as ConversationBulkOperation[]
                ).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => void handleBulkAction(op)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer border ${
                      op === 'delete'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t.inbox.bulk[op]}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <select
                  value={bulkAssignee}
                  onChange={(e) => setBulkAssignee(e.target.value)}
                  className="flex-1 text-[11px] border border-slate-200 rounded px-1.5 py-0.5 bg-white"
                >
                  {TEAM_ASSIGNEES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('assign')}
                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-600 text-white cursor-pointer"
                >
                  {t.inbox.bulk.assign}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingThreads && threads.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">{t.common.loading}</div>
          ) : threads.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <Check className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">{t.inbox.emptyTitle}</p>
              <p className="text-xs text-slate-500">{t.inbox.emptySubtitle}</p>
            </div>
          ) : (
            threads.map((th) => {
              const selected = th.id === selectedThreadId;
              const checked = selectedBulkIds.includes(th.id);
              return (
                <div
                  key={th.id}
                  onClick={() => setSelectedThreadId(th.id)}
                  className={`p-3 cursor-pointer transition-colors flex gap-2.5 ${
                    selected ? 'bg-blue-50/70 border-l-2 border-l-blue-600' : 'hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setSelectedBulkIds((prev) =>
                        e.target.checked ? [...prev, th.id] : prev.filter((id) => id !== th.id)
                      )
                    }
                    className="mt-1 rounded border-slate-300 shrink-0"
                  />
                  <div className="w-8 h-8 rounded-full bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {initialsOf(th.contactName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs truncate ${
                          th.unreadCount > 0 ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
                        }`}
                      >
                        {th.contactName}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {formatShortTime(th.lastMessageAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {th.lastMessagePreview}
                    </p>
                    <div className="flex items-center justify-between gap-1 mt-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium ${channelPillClasses(
                            th.lastChannel
                          )}`}
                        >
                          <ChannelBadgeIcon channel={th.lastChannel} className="w-2.5 h-2.5" />
                          {t.inbox.channels[th.lastChannel]}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${slaBadgeClasses(
                            th.slaStatus
                          )}`}
                        >
                          {t.inbox.slaBadges[th.slaStatus]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {th.starred && <Star className="w-3 h-3 text-amber-500 fill-amber-400" />}
                        {th.unreadCount > 0 && (
                          <span className="min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                            {th.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* CENTER COLUMN: TIMELINE & COMPOSER */}
      <section className="flex-1 min-w-0 flex flex-col bg-slate-50">
        {!activeThread ? (
          <div className="flex-1 flex items-center justify-center p-8 text-center">
            <div className="space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">{t.inbox.noThreadSelected}</p>
            </div>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initialsOf(activeThread.contactName)}
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigateSubPath(`/contacts/detail/${activeThread.contactId}`)}
                    className="text-sm font-semibold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer truncate max-w-full"
                  >
                    <span className="truncate">{activeThread.contactName}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </button>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 truncate">
                    <span>{activeThread.contactPhone || activeThread.contactEmail}</span>
                    <span
                      className={`px-1.5 py-0 rounded border text-[10px] font-medium ${slaBadgeClasses(
                        activeThread.slaStatus
                      )}`}
                    >
                      {t.inbox.slaBadges[activeThread.slaStatus]}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  aria-label={t.inbox.ownerLabel}
                  value={activeThread.assignedTo || ''}
                  onChange={(e) =>
                    void handleUpdateThread({ assignedTo: e.target.value || null })
                  }
                  className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-700"
                >
                  <option value="">{t.inbox.unassigned}</option>
                  {TEAM_ASSIGNEES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => showToast(`${t.inbox.callBtn}: ${activeThread.contactPhone || activeThread.contactName}`)}
                  title={t.inbox.callBtn}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateThread({ starred: !activeThread.starred })}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      activeThread.starred ? 'text-amber-500 fill-amber-400' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateThread({
                      unreadCount: activeThread.unreadCount > 0 ? 0 : 1,
                    })
                  }
                  title={
                    activeThread.unreadCount > 0
                      ? t.inbox.bulk.mark_read
                      : t.inbox.bulk.mark_unread
                  }
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateThread({ archived: true })}
                  title={t.inbox.archiveBtn}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteActiveThread()}
                  title={t.common.delete}
                  className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelOpen((p) => !p)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {rightPanelOpen ? (
                    <PanelRightClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </header>

            {/* Timeline */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {visibleMessages.map((msg) => {
                const isInternal = msg.channel === 'internal_comment' || msg.direction === 'internal';
                const isOutbound = msg.direction === 'outbound';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${
                      isInternal ? 'justify-center' : isOutbound ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[78%] rounded-xl px-3.5 py-2.5 border text-xs shadow-xs ${
                        isInternal
                          ? 'bg-amber-50 border-amber-300 text-amber-950 w-full max-w-[88%]'
                          : isOutbound
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between gap-3 mb-1 text-[10px] ${
                          isOutbound && !isInternal ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <ChannelBadgeIcon channel={msg.channel} className="w-3 h-3" />
                          {t.inbox.channels[msg.channel]} · {msg.authorName}
                        </span>
                        <span>
                          {new Date(msg.createdAt).toLocaleString()} · {msg.status}
                        </span>
                      </div>

                      {msg.subject && (
                        <p className="font-semibold mb-1">{msg.subject}</p>
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>

                      {msg.channel === 'voice_call' && (
                        <div className="mt-2 pt-2 border-t border-slate-200/50 space-y-1 text-[11px]">
                          <div className="font-medium">
                            Duration: {formatDuration(msg.durationSeconds)}
                          </div>
                          {msg.transcript && (
                            <p className="opacity-90 italic">Transcript: {msg.transcript}</p>
                          )}
                        </div>
                      )}

                      {msg.channel === 'payment' && typeof msg.paymentAmountCents === 'number' && (
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/20 font-semibold text-[11px]">
                          <CreditCard className="w-3 h-3" />$
                          {(msg.paymentAmountCents / 100).toFixed(2)}
                        </div>
                      )}

                      {msg.channel === 'review' && typeof msg.reviewRating === 'number' && (
                        <div className="mt-1.5 inline-flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: msg.reviewRating }).map((_, idx) => (
                            <Star key={idx} className="w-3 h-3 fill-amber-400" />
                          ))}
                        </div>
                      )}

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.attachments.map((att, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/10 text-[10px]"
                            >
                              <Paperclip className="w-2.5 h-2.5" />
                              {att.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.scheduledFor && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] opacity-90">
                          <Clock className="w-3 h-3" />
                          {new Date(msg.scheduledFor).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={timelineEndRef} />
            </div>

            {/* Bottom Multi-Channel Composer */}
            <div
              className={`border-t border-slate-200 p-3 shrink-0 space-y-2 ${
                composerChannel === 'internal_comment' ? 'bg-amber-50' : 'bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1 pb-0.5">
                {COMPOSER_CHANNELS.map((ch) => {
                  const active = composerChannel === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setComposerChannel(ch)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer shrink-0 border transition-colors ${
                        active
                          ? ch === 'internal_comment'
                            ? 'bg-amber-200 border-amber-400 text-amber-950'
                            : 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ChannelBadgeIcon channel={ch} className="w-3 h-3" />
                      {t.inbox.channels[ch]}
                    </button>
                  );
                })}
              </div>

              {composerChannel === 'email' && (
                <input
                  type="text"
                  value={composerSubject}
                  onChange={(e) => setComposerSubject(e.target.value)}
                  placeholder={
                    locale === 'pt-BR'
                      ? 'Assunto...'
                      : locale === 'es'
                        ? 'Asunto...'
                        : 'Subject...'
                  }
                  className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                />
              )}

              <textarea
                rows={3}
                value={composerBody}
                onChange={(e) => setComposerBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder={
                  composerChannel === 'internal_comment'
                    ? t.inbox.internalCommentPlaceholder
                    : t.inbox.composerPlaceholder
                }
                className={`w-full text-xs border rounded-lg p-2.5 resize-none focus:outline-none focus:ring-2 ${
                  composerChannel === 'internal_comment'
                    ? 'border-amber-300 bg-amber-50/70 focus:ring-amber-400'
                    : 'border-slate-200 bg-white focus:ring-blue-500'
                }`}
              />

              {attachedFileName && (
                <div className="inline-flex items-center gap-1.5 text-[11px] bg-slate-100 px-2 py-0.5 rounded">
                  <Paperclip className="w-3 h-3" />
                  <span>{attachedFileName}</span>
                  <button
                    type="button"
                    onClick={() => setAttachedFileName(null)}
                    className="cursor-pointer text-slate-500 hover:text-slate-800"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {scheduleOpen && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="datetime-local"
                    value={scheduleFor}
                    onChange={(e) => setScheduleFor(e.target.value)}
                    className="border border-slate-200 rounded px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleFor('');
                      setScheduleOpen(false);
                    }}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap relative">
                <div className="flex items-center gap-1 flex-wrap">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setAttachedFileName(f.name);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setOpenToolMenu((p) => (p === 'snippet' ? null : 'snippet'))}
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    {t.inbox.insertSnippet}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Paperclip className="w-3 h-3" />
                    {t.inbox.attachFile}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertIntoComposer('Payment link: /widget/payments/invoice-request')
                    }
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <DollarSign className="w-3 h-3" />
                    {t.inbox.requestPayment}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertIntoComposer('Booking link: /widget/booking/discovery-call')
                    }
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Calendar className="w-3 h-3" />
                    {t.inbox.calendarLink}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenToolMenu((p) => (p === 'trigger_link' ? null : 'trigger_link'))
                    }
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3 h-3" />
                    {t.inbox.insertTriggerLink}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenToolMenu((p) => (p === 'custom_value' ? null : 'custom_value'))
                    }
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t.inbox.customValues}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAiSuggest()}
                    disabled={aiLoading}
                    className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer inline-flex items-center gap-1 disabled:opacity-60"
                  >
                    <Sparkles className="w-3 h-3" />
                    {aiLoading ? t.common.loading : t.inbox.aiSuggestBtn}
                  </button>
                </div>

                {openToolMenu && (
                  <div className="absolute bottom-9 left-0 z-30 w-64 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl p-1.5 space-y-0.5 text-xs">
                    {openToolMenu === 'snippet' &&
                      snippets.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => insertIntoComposer(s.body, s.subject)}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <div className="font-medium text-slate-800">{s.name}</div>
                          <div className="text-[10px] text-slate-500 truncate">{s.body}</div>
                        </button>
                      ))}
                    {openToolMenu === 'trigger_link' &&
                      triggerLinks.map((tl) => (
                        <button
                          key={tl.id}
                          type="button"
                          onClick={() => insertIntoComposer(`/api/public/t/${tl.shortCode}`)}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <div className="font-medium text-slate-800">{tl.name}</div>
                          <div className="text-[10px] text-blue-600 truncate">
                            /api/public/t/{tl.shortCode}
                          </div>
                        </button>
                      ))}
                    {openToolMenu === 'custom_value' &&
                      CUSTOM_VALUE_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => insertIntoComposer(chip)}
                          className="w-full text-left px-2 py-1 rounded hover:bg-slate-100 font-mono text-[11px] cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScheduleOpen((p) => !p)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {t.inbox.scheduleBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendMessage()}
                    disabled={!composerBody.trim() || sending}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1 disabled:opacity-50 ${
                      composerChannel === 'internal_comment'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    {t.inbox.sendBtn}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* RIGHT COLUMN: COLLAPSIBLE CONTACT PANEL (340px) */}
      {rightPanelOpen && activeThread && (
        <aside className="w-[340px] shrink-0 border-l border-slate-200 bg-white flex">
          <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t.inbox.rightTabs[rightTab]}
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSubPath(`/contacts/detail/${activeThread.contactId}`)}
                className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
              >
                {t.inbox.viewFullContact}
              </button>
            </div>

            {rightTab === 'contact' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center">
                    {initialsOf(activeThread.contactName)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {activeThread.contactName}
                    </p>
                    <p className="text-slate-500 truncate">{activeThread.contactEmail || '-'}</p>
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{L('Telefone', 'Teléfono', 'Phone')}</span>
                    <span className="font-medium text-slate-800">
                      {activeThread.contactPhone || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{t.inbox.ownerLabel}</span>
                    <span className="font-medium text-slate-800 truncate">
                      {activeThread.assignedTo || t.inbox.unassigned}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 items-center">
                    <span className="text-slate-500">DND</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateThread({ dndEnabled: !activeThread.dndEnabled })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        activeThread.dndEnabled
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {activeThread.dndEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                  <p className="text-slate-500 font-medium">{L('Tags', 'Etiquetas', 'Tags')}</p>
                  <div className="flex flex-wrap gap-1">
                    {activeThread.tags.length > 0 ? (
                      activeThread.tags.map((tg) => (
                        <span
                          key={tg}
                          className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium"
                        >
                          {tg}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                  <p className="text-slate-500 font-medium">{L('Workflows Ativos', 'Workflows Activos', 'Active Workflows')}</p>
                  {activeThread.activeWorkflows.length > 0 ? (
                    activeThread.activeWorkflows.map((wf) => (
                      <div
                        key={wf}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                      >
                        {wf}
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </div>
              </div>
            )}

            {rightTab !== 'contact' && (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600 space-y-2">
                <p className="font-semibold text-slate-800">{t.inbox.rightTabs[rightTab]}</p>
                <p>
                  {rightTab === 'opportunities'
                    ? 'Open the contact 360 profile or Opportunities module to view linked pipeline deals.'
                    : rightTab === 'appointments'
                      ? 'Scheduled sessions synced with the Calendars module.'
                      : rightTab === 'payments'
                        ? 'Invoices, payment links and receipts for this contact.'
                        : rightTab === 'tasks'
                          ? 'Follow-up tasks assigned to the account owner.'
                          : rightTab === 'notes'
                            ? 'Team notes and internal mentions recorded in the timeline.'
                            : 'Contracts, proposals and attached documents.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateSubPath(
                      rightTab === 'appointments'
                        ? '/calendars/view'
                        : rightTab === 'opportunities'
                          ? '/opportunities/list'
                          : `/contacts/detail/${activeThread.contactId}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-blue-600 font-medium hover:underline cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  {t.inbox.viewFullContact}
                </button>
              </div>
            )}
          </div>

          {/* 7 Vertical Icon Tabs */}
          <div className="w-11 shrink-0 border-l border-slate-200 bg-slate-50 py-2 flex flex-col items-center gap-1.5">
            {(
              [
                { id: 'contact', icon: User },
                { id: 'appointments', icon: Calendar },
                { id: 'opportunities', icon: Users },
                { id: 'payments', icon: CreditCard },
                { id: 'tasks', icon: CheckSquare },
                { id: 'notes', icon: StickyNote },
                { id: 'documents', icon: FileText },
              ] as Array<{ id: RightPanelTab; icon: React.ComponentType<{ className?: string }> }>
            ).map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={t.inbox.rightTabs[id]}
                onClick={() => setRightTab(id)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                  rightTab === id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* COMPOSE NEW MESSAGE MODAL */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleComposeSubmit(e)}
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t.inbox.composeBtn}</h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder={L('Nome do Contato', 'Nombre del Contacto', 'Contact Name')}
              value={composeForm.contactName}
              onChange={(e) => setComposeForm({ ...composeForm, contactName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                placeholder={L('E-mail', 'Correo', 'Email')}
                value={composeForm.contactEmail}
                onChange={(e) => setComposeForm({ ...composeForm, contactEmail: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                type="text"
                placeholder={L('Telefone', 'Teléfono', 'Phone')}
                value={composeForm.contactPhone}
                onChange={(e) => setComposeForm({ ...composeForm, contactPhone: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <select
              value={composeForm.channel}
              onChange={(e) =>
                setComposeForm({ ...composeForm, channel: e.target.value as ComposerChannel })
              }
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            >
              {COMPOSER_CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {t.inbox.channels[ch]}
                </option>
              ))}
            </select>
            {composeForm.channel === 'email' && (
              <input
                type="text"
                placeholder="Subject"
                value={composeForm.subject}
                onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            )}
            <textarea
              required
              rows={4}
              placeholder={t.inbox.composerPlaceholder}
              value={composeForm.body}
              onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-3"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.inbox.sendBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
