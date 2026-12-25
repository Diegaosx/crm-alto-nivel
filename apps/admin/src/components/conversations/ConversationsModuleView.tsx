import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COMPOSER_CHANNELS,
  ComposerChannel,
  CrmConversationsAnalytics,
  CrmConversationsSettings,
  CrmManualAction,
  CrmSnippet,
  CrmTriggerLink,
  Locale,
  ManualActionOutcome,
  getCrmS06Translations,
} from '@kore-base/shared';
import {
  BarChart3,
  Check,
  Copy,
  Edit2,
  Link2,
  MessageSquare,
  Phone,
  Play,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';
import { ConversationsInboxView } from './ConversationsInboxView';

interface ConversationsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

type ConvTab =
  | 'conversations'
  | 'manual_actions'
  | 'templates'
  | 'trigger-links'
  | 'analytics'
  | 'settings';

const VARIABLE_CHIPS = ['{{contact.first_name}}', '{{user.name}}', '{{location.name}}'];

export function ConversationsModuleView({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}: ConversationsModuleViewProps) {
  const t = getCrmS06Translations(locale);
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const activeTab: ConvTab = useMemo(() => {
    if (activeSubPath.startsWith('/conversations/manual_actions')) return 'manual_actions';
    if (activeSubPath.startsWith('/conversations/templates')) return 'templates';
    if (activeSubPath.startsWith('/conversations/trigger-links')) return 'trigger-links';
    if (activeSubPath.startsWith('/conversations/analytics')) return 'analytics';
    if (activeSubPath.startsWith('/conversations/settings')) return 'settings';
    return 'conversations';
  }, [activeSubPath]);

  const [manualActions, setManualActions] = useState<CrmManualAction[]>([]);
  const [snippets, setSnippets] = useState<CrmSnippet[]>([]);
  const [triggerLinks, setTriggerLinks] = useState<CrmTriggerLink[]>([]);
  const [analytics, setAnalytics] = useState<CrmConversationsAnalytics | null>(null);
  const [settings, setSettings] = useState<CrmConversationsSettings | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Manual Actions state
  const [maWorkflow, setMaWorkflow] = useState('all');
  const [maAssignee, setMaAssignee] = useState('all');
  const [maType, setMaType] = useState('all');
  const [dialerOpen, setDialerOpen] = useState(false);
  const [dialerIndex, setDialerIndex] = useState(0);
  const [dialerSeconds, setDialerSeconds] = useState(0);
  const [confirmDeleteMaId, setConfirmDeleteMaId] = useState<string | null>(null);

  // Snippets state
  const [snippetFolder, setSnippetFolder] = useState('all');
  const [snippetModalOpen, setSnippetModalOpen] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState<CrmSnippet | null>(null);
  const [snippetForm, setSnippetForm] = useState({
    name: '',
    folder: 'Sales',
    type: 'text' as 'text' | 'email',
    subject: '',
    body: '',
  });

  // Trigger Links state
  const [tlSubTab, setTlSubTab] = useState<'links' | 'analyze'>('links');
  const [tlModalOpen, setTlModalOpen] = useState(false);
  const [editingTl, setEditingTl] = useState<CrmTriggerLink | null>(null);
  const [tlForm, setTlForm] = useState({ name: '', targetUrl: '' });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadAuxData = useCallback(
    async (signal?: AbortSignal) => {
      const base = `/api/v1/locations/${encodeURIComponent(locationId)}`;
      const h = { Authorization: `Bearer ${token}` };
      try {
        const [maRes, snpRes, tlRes, setRes] = await Promise.all([
          apiFetch(`${base}/manual-actions`, { headers: h, signal }),
          apiFetch(`${base}/snippets`, { headers: h, signal }),
          apiFetch(`${base}/trigger-links`, { headers: h, signal }),
          apiFetch(`${base}/conversations/settings`, { headers: h, signal }),
        ]);
        if (signal?.aborted) return;
        if (!maRes.ok && !snpRes.ok && !tlRes.ok && !setRes.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar dados de conversas.'
              : locale === 'es'
                ? 'Error al cargar datos de conversaciones.'
                : 'Failed to load conversations data.'
          );
        }
        setLoadError(null);
        if (maRes.ok) {
          const d = (await maRes.json()) as { manualActions: CrmManualAction[] };
          setManualActions(d.manualActions || []);
        }
        if (snpRes.ok) {
          const d = (await snpRes.json()) as { snippets: CrmSnippet[] };
          setSnippets(d.snippets || []);
        }
        if (tlRes.ok) {
          const d = (await tlRes.json()) as { triggerLinks: CrmTriggerLink[] };
          setTriggerLinks(d.triggerLinks || []);
        }
        if (setRes.ok) {
          const d = (await setRes.json()) as { settings: CrmConversationsSettings };
          setSettings(d.settings || null);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar conversas.'
              : locale === 'es'
                ? 'Error de red al cargar conversaciones.'
                : 'Network error while loading conversations.'
          )
        );
      }
    },
    [locationId, token, locale]
  );

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await apiFetch(
          `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/analytics`,
          { headers: { Authorization: `Bearer ${token}` }, signal }
        );
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar analytics de conversas.'
              : locale === 'es'
                ? 'Error al cargar analíticas de conversaciones.'
                : 'Failed to load conversations analytics.'
          );
        }
        const d = (await res.json()) as { analytics: CrmConversationsAnalytics };
        if (signal?.aborted) return;
        setLoadError(null);
        setAnalytics(d.analytics);
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar analytics.'
              : locale === 'es'
                ? 'Error de red al cargar analíticas.'
                : 'Network error while loading analytics.'
          )
        );
      }
    },
    [locationId, token, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAuxData(controller.signal);
    return () => controller.abort();
  }, [loadAuxData]);

  useEffect(() => {
    if (activeTab !== 'analytics') return;
    const controller = new AbortController();
    void loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [activeTab, loadAnalytics]);

  // Live timer inside Power Dialer modal
  useEffect(() => {
    if (!dialerOpen) {
      setDialerSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setDialerSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [dialerOpen]);

  const workflows = useMemo(
    () => Array.from(new Set(manualActions.map((a) => a.workflowName))),
    [manualActions]
  );
  const assignees = useMemo(
    () => Array.from(new Set(manualActions.map((a) => a.assignedTo))),
    [manualActions]
  );
  const filteredManualActions = useMemo(
    () =>
      manualActions
        .filter((a) => (maWorkflow === 'all' ? true : a.workflowName === maWorkflow))
        .filter((a) => (maAssignee === 'all' ? true : a.assignedTo === maAssignee))
        .filter((a) => (maType === 'all' ? true : a.type === maType)),
    [manualActions, maWorkflow, maAssignee, maType]
  );
  const pendingQueue = useMemo(
    () => filteredManualActions.filter((a) => a.status === 'pending'),
    [filteredManualActions]
  );
  const activeDialerItem = pendingQueue[dialerIndex] ?? pendingQueue[0] ?? null;

  const handleDialerOutcome = async (outcome: ManualActionOutcome) => {
    if (!activeDialerItem) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/manual-actions/${encodeURIComponent(
        activeDialerItem.id
      )}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: outcome }),
      }
    );
    if (!res.ok) return;
    await loadAuxData();
    setDialerSeconds(0);
    setDialerIndex(0);
  };

  const handleDeleteManualAction = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/manual-actions/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeleteMaId(null);
      await loadAuxData();
    }
  };

  // Snippets CRUD
  const snippetFolders = useMemo(
    () => Array.from(new Set(snippets.map((s) => s.folder))),
    [snippets]
  );
  const filteredSnippets = useMemo(
    () => snippets.filter((s) => (snippetFolder === 'all' ? true : s.folder === snippetFolder)),
    [snippets, snippetFolder]
  );

  const handleSaveSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snippetForm.name.trim() || !snippetForm.body.trim()) return;
    const base = `/api/v1/locations/${encodeURIComponent(locationId)}/snippets`;
    const url = editingSnippet ? `${base}/${encodeURIComponent(editingSnippet.id)}` : base;
    const res = await apiFetch(url, {
      method: editingSnippet ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify(snippetForm),
    });
    if (!res.ok) return;
    setSnippetModalOpen(false);
    setEditingSnippet(null);
    await loadAuxData();
  };

  const handleDeleteSnippet = async (id: string) => {
    await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/snippets/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    await loadAuxData();
  };

  // Trigger Links CRUD
  const handleSaveTriggerLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tlForm.name.trim() || !tlForm.targetUrl.trim()) return;
    const base = `/api/v1/locations/${encodeURIComponent(locationId)}/trigger-links`;
    const url = editingTl ? `${base}/${encodeURIComponent(editingTl.id)}` : base;
    const res = await apiFetch(url, {
      method: editingTl ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify(tlForm),
    });
    if (!res.ok) return;
    setTlModalOpen(false);
    setEditingTl(null);
    await loadAuxData();
  };

  const handleDeleteTriggerLink = async (id: string) => {
    await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/trigger-links/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    await loadAuxData();
  };

  const handleCopyShortUrl = (tl: CrmTriggerLink) => {
    const full = `${window.location.origin}/api/public/t/${tl.shortCode}`;
    void navigator.clipboard?.writeText(full);
    setCopiedId(tl.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === tl.id ? null : cur)), 1800);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/conversations/settings`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          slaTargetMinutes: settings.slaTargetMinutes,
          slaAlertEnabled: settings.slaAlertEnabled,
          defaultReplyChannel: settings.defaultReplyChannel,
          soundNotifications: settings.soundNotifications,
          desktopNotifications: settings.desktopNotifications,
          showSystemMessages: settings.showSystemMessages,
          turboStaticChatEnabled: settings.turboStaticChatEnabled,
        }),
      }
    );
    if (!res.ok) return;
    const d = (await res.json()) as { settings: CrmConversationsSettings };
    setSettings(d.settings);
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2600);
  };

  const errorBanner = loadError ? (
    <div
      role="alert"
      className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3 mb-4"
    >
      <span className="font-medium">{loadError}</span>
      <button
        type="button"
        onClick={() => {
          void loadAuxData();
          if (activeTab === 'analytics') void loadAnalytics();
        }}
        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
      >
        {locale === 'pt-BR' ? 'Tentar novamente' : locale === 'es' ? 'Reintentar' : 'Retry'}
      </button>
    </div>
  ) : null;

  // TAB 1: OMNICHANNEL INBOX
  if (activeTab === 'conversations') {
    return (
      <>
        {errorBanner}
        <ConversationsInboxView
          token={token}
          locationId={locationId}
          locale={locale}
          snippets={snippets}
          triggerLinks={triggerLinks}
          defaultReplyChannel={settings?.defaultReplyChannel || 'sms'}
          showSystemMessages={settings?.showSystemMessages ?? true}
          onNavigateSubPath={onNavigateSubPath}
        />
      </>
    );
  }

  // TAB 2: MANUAL ACTIONS (POWER DIALER / SMS QUEUE)
  if (activeTab === 'manual_actions') {
    return (
      <div className="space-y-4">
        {errorBanner}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900">{t.tabs.manualActions}</h2>
            <p className="text-xs text-slate-600">{t.manualActions.description}</p>
          </div>
          <button
            type="button"
            disabled={pendingQueue.length === 0}
            onClick={() => {
              setDialerIndex(0);
              setDialerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {t.manualActions.letsStart} ({pendingQueue.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={maWorkflow}
            onChange={(e) => setMaWorkflow(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="all">{t.manualActions.allWorkflows}</option>
            {workflows.map((wf) => (
              <option key={wf} value={wf}>
                {wf}
              </option>
            ))}
          </select>
          <select
            value={maAssignee}
            onChange={(e) => setMaAssignee(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="all">{t.manualActions.allAssignees}</option>
            {assignees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            value={maType}
            onChange={(e) => setMaType(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="all">{t.manualActions.allTypes}</option>
            <option value="call">
              {locale === 'pt-BR' ? 'Ligação' : locale === 'es' ? 'Llamada' : 'Call'}
            </option>
            <option value="sms">SMS</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">{t.manualActions.workflowCol}</th>
                <th className="px-4 py-2.5">
                  {locale === 'pt-BR' ? 'Contato' : locale === 'es' ? 'Contacto' : 'Contact'}
                </th>
                <th className="px-4 py-2.5">{t.manualActions.assigneeCol}</th>
                <th className="px-4 py-2.5">{t.manualActions.typeCol}</th>
                <th className="px-4 py-2.5">{t.manualActions.statusCol}</th>
                <th className="px-4 py-2.5">{t.manualActions.dateAddedCol}</th>
                <th className="px-4 py-2.5 text-right">
                  {locale === 'pt-BR' ? 'Ações' : locale === 'es' ? 'Acciones' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredManualActions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    {t.manualActions.empty}
                  </td>
                </tr>
              ) : (
                filteredManualActions.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{item.workflowName}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{item.contactName}</div>
                      <div className="text-[11px] text-slate-500">{item.contactPhone}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.assignedTo}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium uppercase text-[10px]">
                        {item.type === 'call' ? (
                          <Phone className="w-2.5 h-2.5" />
                        ) : (
                          <MessageSquare className="w-2.5 h-2.5" />
                        )}
                        {item.type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          item.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {t.manualActions.outcomes[item.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(item.dateAdded).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {confirmDeleteMaId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteManualAction(item.id)}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {locale === 'pt-BR' ? 'Confirmar' : locale === 'es' ? 'Confirmar' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMaId(null)}
                            className="px-2 py-0.5 rounded border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMaId(item.id)}
                          title={locale === 'pt-BR' ? 'Excluir' : locale === 'es' ? 'Eliminar' : 'Delete'}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {dialerOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">{t.manualActions.dialerTitle}</h3>
                <button
                  type="button"
                  onClick={() => setDialerOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {!activeDialerItem ? (
                <div className="py-6 text-center space-y-2">
                  <Check className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">{t.manualActions.empty}</p>
                  <button
                    type="button"
                    onClick={() => setDialerOpen(false)}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs cursor-pointer"
                  >
                    {t.common.close}
                  </button>
                </div>
              ) : (
                <>
                  <div className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold">{activeDialerItem.contactName}</p>
                      <p className="text-xs text-slate-300">{activeDialerItem.contactPhone}</p>
                      <p className="text-[11px] text-emerald-400 mt-1 uppercase font-medium">
                        {activeDialerItem.type} · {activeDialerItem.workflowName}
                      </p>
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums">
                      {Math.floor(dialerSeconds / 60)}:
                      {String(dialerSeconds % 60).padStart(2, '0')}
                    </div>
                  </div>
                  {activeDialerItem.notes && (
                    <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700">
                      {activeDialerItem.notes}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {(['answered', 'no_answer', 'voicemail', 'busy'] as ManualActionOutcome[]).map(
                      (out) => (
                        <button
                          key={out}
                          type="button"
                          onClick={() => void handleDialerOutcome(out)}
                          className="py-2 px-3 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          {t.manualActions.outcomes[out]}
                        </button>
                      )
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setDialerIndex((i) => (i + 1) % Math.max(1, pendingQueue.length))}
                      className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      {t.manualActions.nextLead}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDialerOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.manualActions.endSession}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // TAB 3: SNIPPETS
  if (activeTab === 'templates') {
    return (
      <div className="space-y-4">
        {errorBanner}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <select
            value={snippetFolder}
            onChange={(e) => setSnippetFolder(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="all">{t.snippets.allFolders}</option>
            {snippetFolders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setEditingSnippet(null);
              setSnippetForm({ name: '', folder: 'Sales', type: 'text', subject: '', body: '' });
              setSnippetModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.snippets.createBtn.replace(/^\+\s*/, '')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredSnippets.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              {t.snippets.empty}
            </div>
          ) : (
            filteredSnippets.map((s) => (
              <div
                key={s.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{s.name}</h3>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold uppercase">
                      {s.type}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{s.folder}</p>
                  {s.subject && (
                    <p className="text-xs font-medium text-slate-700">{s.subject}</p>
                  )}
                  <p className="text-xs text-slate-600 whitespace-pre-wrap line-clamp-4">{s.body}</p>
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSnippet(s);
                      setSnippetForm({
                        name: s.name,
                        folder: s.folder,
                        type: s.type,
                        subject: s.subject,
                        body: s.body,
                      });
                      setSnippetModalOpen(true);
                    }}
                    className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSnippet(s.id)}
                    className="p-1.5 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {snippetModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleSaveSnippet(e)}
              className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingSnippet ? t.common.edit : t.snippets.createBtn}
                </h3>
                <button
                  type="button"
                  onClick={() => setSnippetModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={snippetForm.type}
                  onChange={(e) =>
                    setSnippetForm({
                      ...snippetForm,
                      type: e.target.value as 'text' | 'email',
                    })
                  }
                  className="text-xs border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="text">{t.snippets.textType}</option>
                  <option value="email">{t.snippets.emailType}</option>
                </select>
                <input
                  type="text"
                  placeholder={t.snippets.folderLabel}
                  value={snippetForm.folder}
                  onChange={(e) => setSnippetForm({ ...snippetForm, folder: e.target.value })}
                  className="text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <input
                type="text"
                required
                placeholder={t.snippets.nameLabel}
                value={snippetForm.name}
                onChange={(e) => setSnippetForm({ ...snippetForm, name: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              {snippetForm.type === 'email' && (
                <input
                  type="text"
                  placeholder={t.snippets.subjectLabel}
                  value={snippetForm.subject}
                  onChange={(e) => setSnippetForm({ ...snippetForm, subject: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              )}
              <div className="flex flex-wrap gap-1.5">
                {VARIABLE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() =>
                      setSnippetForm((p) => ({
                        ...p,
                        body: p.body ? `${p.body} ${chip}` : chip,
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-mono text-[10px] cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <textarea
                required
                rows={4}
                placeholder={t.snippets.bodyLabel}
                value={snippetForm.body}
                onChange={(e) => setSnippetForm({ ...snippetForm, body: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-3"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSnippetModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // TAB 4: TRIGGER LINKS (LINKS + ANALYZE)
  if (activeTab === 'trigger-links') {
    const maxClicks = Math.max(1, ...triggerLinks.map((tl) => tl.clickCount));
    return (
      <div className="space-y-4">
        {errorBanner}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setTlSubTab('links')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tlSubTab === 'links' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.triggerLinks.linksTab}
            </button>
            <button
              type="button"
              onClick={() => setTlSubTab('analyze')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tlSubTab === 'analyze' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.triggerLinks.analyzeTab}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingTl(null);
              setTlForm({ name: '', targetUrl: 'https://' });
              setTlModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            {t.triggerLinks.createBtn}
          </button>
        </div>

        {tlSubTab === 'links' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">{t.triggerLinks.nameCol}</th>
                  <th className="px-4 py-2.5">{t.triggerLinks.shortUrlCol}</th>
                  <th className="px-4 py-2.5">{t.triggerLinks.urlCol}</th>
                  <th className="px-4 py-2.5">{t.triggerLinks.clicksCol}</th>
                  <th className="px-4 py-2.5">{t.triggerLinks.uniqueCol}</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {triggerLinks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      {t.triggerLinks.empty}
                    </td>
                  </tr>
                ) : (
                  triggerLinks.map((tl) => (
                    <tr key={tl.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{tl.name}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-blue-700">
                        <div className="inline-flex items-center gap-1.5">
                          <span>/api/public/t/{tl.shortCode}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyShortUrl(tl)}
                            className="p-1 rounded hover:bg-blue-50 cursor-pointer"
                            title={t.triggerLinks.copy}
                          >
                            {copiedId === tl.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{tl.targetUrl}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{tl.clickCount}</td>
                      <td className="px-4 py-3 text-slate-600">{tl.uniqueContacts}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTl(tl);
                              setTlForm({ name: tl.name, targetUrl: tl.targetUrl });
                              setTlModalOpen(true);
                            }}
                            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTriggerLink(tl.id)}
                            className="p-1.5 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">{t.triggerLinks.analyzeTab}</h3>
            <svg viewBox="0 0 640 220" className="w-full h-56">
              {triggerLinks.map((tl, idx) => {
                const slotW = 600 / Math.max(1, triggerLinks.length);
                const x = 30 + idx * slotW + slotW * 0.2;
                const barW = Math.min(80, slotW * 0.6);
                const barH = Math.max(6, Math.round((tl.clickCount / maxClicks) * 150));
                return (
                  <g key={tl.id}>
                    <rect
                      x={x}
                      y={175 - barH}
                      width={barW}
                      height={barH}
                      rx={6}
                      fill="#2563eb"
                    />
                    <text
                      x={x + barW / 2}
                      y={169 - barH}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#1e293b"
                    >
                      {tl.clickCount}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={196}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748b"
                    >
                      {tl.name.slice(0, 16)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {tlModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleSaveTriggerLink(e)}
              className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingTl ? t.common.edit : t.triggerLinks.createBtn}
                </h3>
                <button
                  type="button"
                  onClick={() => setTlModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder={t.triggerLinks.nameCol}
                value={tlForm.name}
                onChange={(e) => setTlForm({ ...tlForm, name: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                type="url"
                required
                placeholder="https://example.com/offer"
                value={tlForm.targetUrl}
                onChange={(e) => setTlForm({ ...tlForm, targetUrl: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTlModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // TAB 5: ANALYTICS
  if (activeTab === 'analytics') {
    const maxVal = Math.max(
      1,
      ...(analytics?.byChannel.flatMap((c) => [c.inbound, c.outbound]) ?? [1])
    );
    return (
      <div className="space-y-4">
        {errorBanner}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: t.analytics.totalMessages, value: analytics?.totalMessages ?? 0 },
            {
              label: t.analytics.avgFirstResponse,
              value: `${analytics?.avgFirstResponseMinutes ?? 0}m`,
            },
            {
              label: t.analytics.avgResolution,
              value: `${analytics?.avgResolutionMinutes ?? 0}m`,
            },
            {
              label: t.analytics.slaCompliance,
              value: `${analytics?.slaCompliancePct ?? 100}%`,
            },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{kpi.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              {t.analytics.volumeByChannel}
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
                {t.analytics.inbound}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                {t.analytics.outbound}
              </span>
            </div>
          </div>

          <svg viewBox="0 0 680 220" className="w-full h-56">
            {(analytics?.byChannel ?? []).map((row, idx, arr) => {
              const slotW = 640 / Math.max(1, arr.length);
              const baseX = 20 + idx * slotW + slotW * 0.22;
              const bw = Math.min(28, slotW * 0.25);
              const hIn = Math.max(4, Math.round((row.inbound / maxVal) * 150));
              const hOut = Math.max(4, Math.round((row.outbound / maxVal) * 150));
              return (
                <g key={row.channel}>
                  <rect x={baseX} y={175 - hIn} width={bw} height={hIn} rx={4} fill="#2563eb" />
                  <rect
                    x={baseX + bw + 4}
                    y={175 - hOut}
                    width={bw}
                    height={hOut}
                    rx={4}
                    fill="#10b981"
                  />
                  <text
                    x={baseX + bw + 2}
                    y={196}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {t.inbox.channels[row.channel].slice(0, 10)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">{t.analytics.agentPerformance}</h3>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">{t.analytics.agentCol}</th>
                <th className="px-4 py-2.5">{t.analytics.threadsCol}</th>
                <th className="px-4 py-2.5">{t.analytics.sentCol}</th>
                <th className="px-4 py-2.5">{t.analytics.responseCol}</th>
                <th className="px-4 py-2.5">{t.analytics.slaCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(analytics?.byAgent ?? []).map((row) => (
                <tr key={row.agent}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{row.agent}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.threads}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.messagesSent}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.avgResponseMinutes}m</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">{row.slaPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // TAB 6: SETTINGS
  return (
    <form
      onSubmit={(e) => void handleSaveSettings(e)}
      className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5"
    >
      <div className="flex items-center gap-2">
        <Settings className="w-4 h-4 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">{t.settings.title}</h2>
      </div>

      {savedBanner && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
          {t.settings.savedMsg}
        </div>
      )}

      {settings && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">{t.settings.slaTargetMinutes}</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={settings.slaTargetMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    slaTargetMinutes: Math.max(1, Number(e.target.value) || 15),
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">{t.settings.defaultReplyChannel}</span>
              <select
                value={settings.defaultReplyChannel}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultReplyChannel: e.target.value as ComposerChannel,
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {COMPOSER_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {t.inbox.channels[ch]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            {(
              [
                { key: 'slaAlertEnabled', label: t.settings.slaAlertEnabled },
                { key: 'soundNotifications', label: t.settings.soundNotifications },
                { key: 'desktopNotifications', label: t.settings.desktopNotifications },
                { key: 'showSystemMessages', label: t.settings.showSystemMessages },
                { key: 'turboStaticChatEnabled', label: t.settings.turboStaticChatEnabled },
              ] as const
            ).map((opt) => (
              <label key={opt.key} className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-slate-700">{opt.label}</span>
                <input
                  type="checkbox"
                  checked={settings[opt.key]}
                  onChange={(e) => setSettings({ ...settings, [opt.key]: e.target.checked })}
                  className="rounded border-slate-300"
                />
              </label>
            ))}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {t.common.save}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
