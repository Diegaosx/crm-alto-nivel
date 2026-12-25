import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACTION_CATALOG,
  CatalogItemDef,
  CrmWorkflow,
  CrmWorkflowEnrollment,
  CrmWorkflowExecutionLog,
  CrmWorkflowNode,
  CrmWorkflowTrigger,
  Locale,
  TRIGGER_CATALOG,
  WORKFLOW_BUILDER_TABS,
  WorkflowBuilderTab,
  getCrmS08Translations,
} from '@kore-base/shared';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  GitBranch,
  History,
  Play,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';

interface WorkflowCanvasBuilderProps {
  token: string;
  locationId: string;
  locale: Locale;
  workflow: CrmWorkflow;
  initialTab?: WorkflowBuilderTab;
  onBack: () => void;
  onUpdated: (wf: CrmWorkflow) => void;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function makeLocalId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function hasClientGoToLoop(nodes: CrmWorkflowNode[]): boolean {
  const indexById = new Map<string, number>();
  nodes.forEach((n, idx) => indexById.set(n.id, idx));
  const visited = new Set<number>();
  const visiting = new Set<number>();

  const dfs = (idx: number): boolean => {
    if (idx < 0 || idx >= nodes.length) return false;
    if (visiting.has(idx)) return true;
    if (visited.has(idx)) return false;
    visiting.add(idx);
    const node = nodes[idx];
    if (node.type === 'go_to' && node.goToNodeId) {
      const target = indexById.get(node.goToNodeId);
      if (target !== undefined && dfs(target)) return true;
    } else if (idx + 1 < nodes.length) {
      if (dfs(idx + 1)) return true;
    }
    visiting.delete(idx);
    visited.add(idx);
    return false;
  };

  for (let i = 0; i < nodes.length; i += 1) {
    if (dfs(i)) return true;
  }
  return false;
}

export const WorkflowCanvasBuilder: React.FC<WorkflowCanvasBuilderProps> = ({
  token,
  locationId,
  locale,
  workflow,
  initialTab = 'builder',
  onBack,
  onUpdated,
}) => {
  const t = useMemo(() => getCrmS08Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [activeTab, setActiveTab] = useState<WorkflowBuilderTab>(initialTab);
  const [draft, setDraft] = useState<CrmWorkflow>(workflow);
  const [hmacSecretInput, setHmacSecretInput] = useState('');
  const [zoom, setZoom] = useState(100);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const [catalogModal, setCatalogModal] = useState<
    { kind: 'trigger' } | { kind: 'action'; insertAtIndex: number } | null
  >(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('all');

  const [enrollments, setEnrollments] = useState<CrmWorkflowEnrollment[]>([]);
  const [logs, setLogs] = useState<CrmWorkflowExecutionLog[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [testName, setTestName] = useState('Ana Silva');
  const [testEmail, setTestEmail] = useState('ana@example.com');

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/automation/workflows/${encodeURIComponent(draft.id)}`;
  const loopDetected = useMemo(() => hasClientGoToLoop(draft.nodes), [draft.nodes]);

  const showBanner = (kind: 'ok' | 'error', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  useEffect(() => {
    setDraft(workflow);
  }, [workflow]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadEnrollments = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await apiFetch(`${apiBase}/enrollments`, {
          headers: { Authorization: `Bearer ${token}` },
          signal,
        });
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar histórico de inscrições.'
              : locale === 'es'
                ? 'Error al cargar el historial de inscripciones.'
                : 'Failed to load enrollment history.'
          );
        }
        const data = (await res.json()) as { enrollments: CrmWorkflowEnrollment[] };
        if (signal?.aborted) return;
        setLoadError(null);
        setEnrollments(data.enrollments || []);
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar inscrições.'
              : locale === 'es'
                ? 'Error de red al cargar inscripciones.'
                : 'Network error while loading enrollments.'
          )
        );
      }
    },
    [apiBase, token, locale]
  );

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await apiFetch(`${apiBase}/logs`, {
          headers: { Authorization: `Bearer ${token}` },
          signal,
        });
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar logs de execução.'
              : locale === 'es'
                ? 'Error al cargar los registros de ejecución.'
                : 'Failed to load execution logs.'
          );
        }
        const data = (await res.json()) as { logs: CrmWorkflowExecutionLog[] };
        if (signal?.aborted) return;
        setLoadError(null);
        setLogs(data.logs || []);
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar logs de execução.'
              : locale === 'es'
                ? 'Error de red al cargar registros de ejecución.'
                : 'Network error while loading execution logs.'
          )
        );
      }
    },
    [apiBase, token, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (activeTab === 'enrollment_history') void loadEnrollments(controller.signal);
    if (activeTab === 'execution_logs') void loadLogs(controller.signal);
    return () => controller.abort();
  }, [activeTab, loadEnrollments, loadLogs]);

  const handleSave = async (overrideStatus?: 'draft' | 'published') => {
    if (loopDetected) {
      showBanner('error', t.builder.loopWarning);
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: draft.name,
        description: draft.description,
        folderId: draft.folderId,
        status: overrideStatus ?? draft.status,
        triggers: draft.triggers,
        nodes: draft.nodes,
        settings: draft.settings,
      };
      if (hmacSecretInput.trim()) {
        payload.inboundHmacSecret = hmacSecretInput.trim();
      }
      const res = await apiFetch(apiBase, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { workflow?: CrmWorkflow; error?: string };
      if (!res.ok || !data.workflow) {
        showBanner('error', data.error || 'Failed to save workflow');
        return;
      }
      setDraft(data.workflow);
      setHmacSecretInput('');
      onUpdated(data.workflow);
      showBanner('ok', t.builder.savedMsg);
    } catch {
      showBanner('error', 'Network error while saving workflow');
    } finally {
      setSaving(false);
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    try {
      const res = await apiFetch(`${apiBase}/test`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contactName: testName.trim() || 'Test Contact',
          contactEmail: testEmail.trim() || 'test@example.com',
        }),
      });
      if (!res.ok) {
        showBanner('error', 'Failed to run workflow test');
        return;
      }
      await Promise.all([loadEnrollments(), loadLogs()]);
      const wfRes = await apiFetch(apiBase, { headers: { Authorization: `Bearer ${token}` } });
      if (wfRes.ok) {
        const wfData = (await wfRes.json()) as { workflow: CrmWorkflow };
        setDraft(wfData.workflow);
        onUpdated(wfData.workflow);
      }
      setActiveTab('execution_logs');
      showBanner('ok', 'Test run completed.');
    } catch (err) {
      showBanner('error', getErrorMessage(err, 'Network error while running workflow test'));
    } finally {
      setTesting(false);
    }
  };

  const handleBuildWithAi = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiFetch(`${apiBase}/build-with-ai`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      const data = (await res.json()) as { workflow?: CrmWorkflow; error?: string };
      if (!res.ok || !data.workflow) {
        showBanner('error', data.error || 'AI generation failed');
        return;
      }
      setDraft(data.workflow);
      onUpdated(data.workflow);
      setAiModalOpen(false);
      setAiPrompt('');
      showBanner('ok', 'Workflow updated from AI prompt.');
    } catch (err) {
      showBanner('error', getErrorMessage(err, 'Network error during AI workflow generation'));
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddTrigger = (item: CatalogItemDef) => {
    const newTrigger: CrmWorkflowTrigger = {
      id: makeLocalId('trg'),
      type: item.type,
      label: item.label,
      category: item.category,
      filters: [],
      enabled: true,
    };
    setDraft((prev) => ({ ...prev, triggers: [...prev.triggers, newTrigger] }));
    setCatalogModal(null);
  };

  const handleInsertAction = (item: CatalogItemDef, insertAtIndex: number) => {
    const newNode: CrmWorkflowNode = {
      id: makeLocalId('nd'),
      type: item.type,
      label: item.label,
      category: item.category,
      enabled: true,
      config:
        item.type === 'custom_webhook'
          ? { url: 'https://example.com/webhook', method: 'POST' }
          : item.type === 'wait'
            ? { delayValue: 1, delayUnit: 'hours' }
            : {},
      branches:
        item.type === 'if_else'
          ? [
              { id: makeLocalId('br'), label: 'Condition Met', condition: 'tag == "vip"' },
              { id: makeLocalId('br'), label: 'Else', condition: '' },
            ]
          : item.type === 'split'
            ? [
                { id: makeLocalId('br'), label: 'Path A', weightPct: 50, conversions: 0 },
                { id: makeLocalId('br'), label: 'Path B', weightPct: 50, conversions: 0 },
              ]
            : undefined,
      goToNodeId: null,
    };
    setDraft((prev) => {
      const next = [...prev.nodes];
      next.splice(insertAtIndex, 0, newNode);
      return { ...prev, nodes: next };
    });
    setSelectedNodeId(newNode.id);
    setCatalogModal(null);
  };

  const selectedNode = useMemo(
    () => draft.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [draft.nodes, selectedNodeId]
  );

  const updateSelectedNode = (patch: Partial<CrmWorkflowNode>) => {
    if (!selectedNodeId) return;
    setDraft((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
    }));
  };

  const moveNode = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.nodes.length) return;
    setDraft((prev) => {
      const next = [...prev.nodes];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, nodes: next };
    });
  };

  const duplicateNode = (node: CrmWorkflowNode, idx: number) => {
    const copy: CrmWorkflowNode = {
      ...node,
      id: makeLocalId('nd'),
      label: `${node.label} (Copy)`,
      config: { ...node.config },
      branches: node.branches?.map((b) => ({ ...b, id: makeLocalId('br') })),
    };
    setDraft((prev) => {
      const next = [...prev.nodes];
      next.splice(idx + 1, 0, copy);
      return { ...prev, nodes: next };
    });
    setSelectedNodeId(copy.id);
  };

  const deleteNode = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== id),
    }));
    if (selectedNodeId === id) setSelectedNodeId(null);
  };

  const handleEnrollmentAction = async (enrollmentId: string, action: 'remove' | 'advance') => {
    const res = await apiFetch(`${apiBase}/enrollments/${encodeURIComponent(enrollmentId)}/${action}`, {
      method: 'POST',
      headers,
    });
    if (res.ok) {
      await Promise.all([loadEnrollments(), loadLogs()]);
    }
  };

  const handleRetryLog = async (logId: string) => {
    const res = await apiFetch(`${apiBase}/logs/${encodeURIComponent(logId)}/retry`, {
      method: 'POST',
      headers,
    });
    if (res.ok) {
      await loadLogs();
      showBanner('ok', 'Log retried successfully.');
    }
  };

  const catalogItems = catalogModal?.kind === 'trigger' ? TRIGGER_CATALOG : ACTION_CATALOG;
  const catalogCategories = useMemo(
    () => ['all', ...Array.from(new Set(catalogItems.map((c) => c.category)))],
    [catalogItems]
  );
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (catalogCategory !== 'all' && item.category !== catalogCategory) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [catalogItems, catalogCategory, catalogSearch]);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/public/wf/${draft.inboundWebhookToken}`
      : `/api/public/wf/${draft.inboundWebhookToken}`;

  const toggleDay = (day: string) => {
    setDraft((prev) => {
      const days = prev.settings.timeWindowDays.includes(day)
        ? prev.settings.timeWindowDays.filter((d) => d !== day)
        : [...prev.settings.timeWindowDays, day];
      return { ...prev, settings: { ...prev.settings, timeWindowDays: days } };
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-[720px]">
      {/* Builder Top Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.builder.backToList}
          </button>
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            className="px-2.5 py-1 rounded-md border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white bg-transparent text-sm font-semibold text-slate-900 min-w-[220px] outline-none"
          />
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200/70 text-[11px] font-mono text-slate-600">
            <History className="w-3 h-3" />
            {draft.versions[0]?.label || 'v1.0'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() =>
              void handleSave(draft.status === 'published' ? 'draft' : 'published')
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              draft.status === 'published'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {draft.status === 'published' ? t.builder.published : t.builder.draft}
          </button>

          <button
            type="button"
            onClick={() => void handleRunTest()}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            {t.builder.testBtn}
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || loopDetected}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {t.builder.saveBtn}
          </button>
        </div>
      </div>

      {/* 4 Builder Sub-Tabs */}
      <div className="px-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {WORKFLOW_BUILDER_TABS.map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tabKey
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.builderTabs[tabKey]}
            </button>
          ))}
        </div>
        {banner && (
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium ${
              banner.kind === 'ok'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {banner.kind === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            {banner.text}
          </div>
        )}
      </div>

      {loopDetected && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-medium text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {t.builder.loopWarning}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-medium text-rose-800 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'enrollment_history') void loadEnrollments();
              if (activeTab === 'execution_logs') void loadLogs();
            }}
            className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
          >
            {locale === 'pt-BR' ? 'Tentar novamente' : locale === 'es' ? 'Reintentar' : 'Retry'}
          </button>
        </div>
      )}

      {/* TAB 1: VISUAL CANVAS BUILDER */}
      {activeTab === 'builder' && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-[600px]">
          <div
            className="flex-1 relative overflow-auto p-6"
            style={{
              backgroundColor: '#f8fafc',
              backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            {/* Floating Canvas Toolbar */}
            <div className="sticky top-0 z-10 mb-6 flex flex-wrap items-center justify-between gap-2 bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-2 shadow-sm">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(60, z - 10))}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <span className="text-xs font-mono text-slate-700 w-12 text-center">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(140, z + 10))}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Fit
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t.builder.buildWithAi}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSearch('');
                    setCatalogCategory('all');
                    setCatalogModal({ kind: 'trigger' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  {t.builder.addTrigger}
                </button>
              </div>
            </div>

            {/* Scaled Canvas Container */}
            <div
              className="mx-auto max-w-2xl origin-top transition-transform pb-16"
              style={{ transform: `scale(${zoom / 100})` }}
            >
              {/* TRIGGERS SECTION */}
              <div className="mb-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 text-center">
                  {t.builder.triggersTitle}
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  {draft.triggers.map((trg) => (
                    <div
                      key={trg.id}
                      className={`w-64 rounded-xl border bg-white p-3 shadow-sm transition-opacity ${
                        trg.enabled ? 'border-blue-300' : 'border-slate-200 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase">
                            {trg.category}
                          </span>
                          <div className="text-xs font-semibold text-slate-900 mt-1 truncate">
                            {trg.label}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                triggers: prev.triggers.map((x) =>
                                  x.id === trg.id ? { ...x, enabled: !x.enabled } : x
                                ),
                              }))
                            }
                            className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                            title={t.builder.toggleNode}
                          >
                            <Power
                              className={`w-3.5 h-3.5 ${trg.enabled ? 'text-emerald-600' : 'text-slate-400'}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                triggers: prev.triggers.filter((x) => x.id !== trg.id),
                              }))
                            }
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={t.builder.removeNode}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {trg.type === 'inbound_webhook' && (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                          <span className="truncate font-mono">{draft.inboundWebhookToken}</span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(webhookUrl);
                              showBanner('ok', 'Webhook URL copied.');
                            }}
                            className="p-0.5 hover:text-blue-600 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogSearch('');
                      setCatalogCategory('all');
                      setCatalogModal({ kind: 'trigger' });
                    }}
                    className="w-56 min-h-[72px] rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-white/70 hover:bg-blue-50/40 text-xs font-semibold text-slate-600 hover:text-blue-700 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {t.builder.addTrigger.replace(/^\+\s*/, '')}
                  </button>
                </div>
              </div>

              {/* Vertical Connector to First Node */}
              <div className="flex flex-col items-center my-2">
                <div className="w-0.5 h-5 bg-slate-300" />
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSearch('');
                    setCatalogCategory('all');
                    setCatalogModal({ kind: 'action', insertAtIndex: 0 });
                  }}
                  className="w-6 h-6 rounded-full bg-white border border-slate-300 hover:border-blue-500 hover:bg-blue-50 text-slate-600 hover:text-blue-600 flex items-center justify-center shadow-sm cursor-pointer"
                  title={t.builder.addAction}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <div className="w-0.5 h-5 bg-slate-300" />
              </div>

              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3 text-center">
                {t.builder.actionsTitle}
              </div>

              {/* ACTION NODES */}
              {draft.nodes.map((node, idx) => {
                const isSelected = node.id === selectedNodeId;
                const isBranch = node.type === 'if_else' || node.type === 'split';
                const isWebhook = node.type === 'custom_webhook';
                const isGoTo = node.type === 'go_to';
                return (
                  <div key={node.id} className="flex flex-col items-center">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId(node.id);
                      }}
                      className={`w-full max-w-sm rounded-xl border bg-white p-3.5 shadow-sm transition-all cursor-pointer ${
                        isSelected
                          ? 'border-blue-500 ring-2 ring-blue-100'
                          : node.enabled
                            ? 'border-slate-200 hover:border-slate-300'
                            : 'border-slate-200 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase">
                              {isBranch && <GitBranch className="w-3 h-3" />}
                              {isWebhook && <Webhook className="w-3 h-3" />}
                              {node.category}
                            </span>
                            {isWebhook && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                                <ShieldCheck className="w-3 h-3" />
                                SSRF Guard
                              </span>
                            )}
                            {isGoTo && node.goToNodeId && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-mono">
                                -&gt; {draft.nodes.find((x) => x.id === node.goToNodeId)?.label || 'target'}
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-1">
                            {idx + 1}. {node.label}
                          </div>
                          {typeof node.config.url === 'string' && node.config.url && (
                            <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                              {node.config.url}
                            </div>
                          )}
                          {typeof node.config.message === 'string' && node.config.message && (
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {node.config.message}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveNode(idx, -1);
                            }}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveNode(idx, 1);
                            }}
                            disabled={idx === draft.nodes.length - 1}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateNode(node, idx);
                            }}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                            title={t.builder.duplicateNode}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteNode(node.id);
                            }}
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={t.builder.removeNode}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {node.branches && node.branches.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                          {node.branches.map((br) => (
                            <span
                              key={br.id}
                              className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-[10px] font-semibold text-indigo-700"
                            >
                              {br.label}
                              {typeof br.weightPct === 'number' ? ` (${br.weightPct}%)` : ''}
                              {typeof br.conversions === 'number' ? ` · ${br.conversions} conv` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Edge Insertion Button */}
                    <div className="flex flex-col items-center my-1.5">
                      <div className="w-0.5 h-4 bg-slate-300" />
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogSearch('');
                          setCatalogCategory('all');
                          setCatalogModal({ kind: 'action', insertAtIndex: idx + 1 });
                        }}
                        className="w-6 h-6 rounded-full bg-white border border-slate-300 hover:border-blue-500 hover:bg-blue-50 text-slate-600 hover:text-blue-600 flex items-center justify-center shadow-sm cursor-pointer"
                        title={t.builder.addAction}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <div className="w-0.5 h-4 bg-slate-300" />
                    </div>
                  </div>
                );
              })}

              {/* END NODE */}
              <div className="flex justify-center">
                <span className="px-4 py-1.5 rounded-full bg-slate-800 text-white text-[11px] font-semibold uppercase tracking-wider">
                  END
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT INSPECTOR DRAWER */}
          {selectedNode && (
            <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-4 flex flex-col gap-4 shrink-0">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t.builder.inspectorTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600">{t.common.name}</span>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => updateSelectedNode({ label: e.target.value })}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:border-blue-500 outline-none"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedNode.enabled}
                    onChange={(e) => updateSelectedNode({ enabled: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  {t.builder.toggleNode}
                </label>

                {selectedNode.type === 'custom_webhook' && (
                  <>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Webhook URL</span>
                      <input
                        type="url"
                        value={String(selectedNode.config.url || '')}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, url: e.target.value },
                          })
                        }
                        placeholder="https://api.example.com/hook"
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Method</span>
                      <select
                        value={String(selectedNode.config.method || 'POST')}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, method: e.target.value },
                          })
                        }
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="GET">GET</option>
                      </select>
                    </label>
                  </>
                )}

                {selectedNode.type === 'go_to' && (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Go To Node</span>
                    <select
                      value={selectedNode.goToNodeId || ''}
                      onChange={(e) =>
                        updateSelectedNode({ goToNodeId: e.target.value || null })
                      }
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="">{L('-- Selecionar destino --', '-- Seleccionar destino --', '-- Select target --')}</option>
                      {draft.nodes
                        .filter((n) => n.id !== selectedNode.id)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.label}
                          </option>
                        ))}
                    </select>
                  </label>
                )}

                {selectedNode.type === 'wait' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Delay</span>
                      <input
                        type="number"
                        min={1}
                        value={Number(selectedNode.config.delayValue || 1)}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              delayValue: Math.max(1, Number(e.target.value)),
                            },
                          })
                        }
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">Unit</span>
                      <select
                        value={String(selectedNode.config.delayUnit || 'hours')}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, delayUnit: e.target.value },
                          })
                        }
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="minutes">Minutes</option>
                        <option value="hours">Hours</option>
                        <option value="days">Days</option>
                      </select>
                    </label>
                  </div>
                )}

                {selectedNode.type !== 'custom_webhook' &&
                  selectedNode.type !== 'wait' &&
                  selectedNode.type !== 'go_to' && (
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Message / Prompt / Config Note
                      </span>
                      <textarea
                        rows={4}
                        value={String(
                          selectedNode.config.message ?? selectedNode.config.prompt ?? ''
                        )}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, message: e.target.value },
                          })
                        }
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs outline-none focus:border-blue-500"
                      />
                    </label>
                  )}

                {selectedNode.branches && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-600">Branches</div>
                    {selectedNode.branches.map((br, bIdx) => (
                      <div key={br.id} className="p-2 rounded border border-slate-200 space-y-1.5">
                        <input
                          type="text"
                          value={br.label}
                          onChange={(e) => {
                            const nextBranches = [...(selectedNode.branches || [])];
                            nextBranches[bIdx] = { ...br, label: e.target.value };
                            updateSelectedNode({ branches: nextBranches });
                          }}
                          className="w-full px-2 py-1 rounded border border-slate-200 text-xs"
                        />
                        {selectedNode.type === 'split' && (
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={br.weightPct ?? 50}
                            onChange={(e) => {
                              const nextBranches = [...(selectedNode.branches || [])];
                              nextBranches[bIdx] = {
                                ...br,
                                weightPct: Math.max(1, Math.min(100, Number(e.target.value))),
                              };
                              updateSelectedNode({ branches: nextBranches });
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-200 text-xs"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.builder.removeNode}
                </button>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* TAB 2: WORKFLOW SETTINGS */}
      {activeTab === 'settings' && (
        <div className="p-6 max-w-2xl space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.settings.allowReentry}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, allowReentry: e.target.checked },
                  }))
                }
              />
              {t.builder.settingsAllowReentry}
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.settings.stopOnResponse}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, stopOnResponse: e.target.checked },
                  }))
                }
              />
              {t.builder.settingsStopOnResponse}
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer sm:col-span-2">
              <input
                type="checkbox"
                checked={draft.settings.markConversationRead}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, markConversationRead: e.target.checked },
                  }))
                }
              />
              {t.builder.settingsMarkRead}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">{t.builder.settingsTimezone}</span>
              <select
                value={draft.settings.timezone}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      timezone: e.target.value === 'contact' ? 'contact' : 'account',
                    },
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="account">{L('Fuso da Conta', 'Zona horaria de la Cuenta', 'Account Timezone')}</option>
                <option value="contact">{L('Fuso do Contato', 'Zona horaria del Contacto', 'Contact Timezone')}</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">{t.builder.settingsFromName}</span>
              <input
                type="text"
                value={draft.settings.fromName}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, fromName: e.target.value },
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700">{t.builder.settingsFromEmail}</span>
              <input
                type="email"
                value={draft.settings.fromEmail}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, fromEmail: e.target.value },
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </label>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.settings.timeWindowEnabled}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, timeWindowEnabled: e.target.checked },
                  }))
                }
              />
              {t.builder.settingsTimeWindow}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((day) => {
                const active = draft.settings.timeWindowDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="time"
                value={draft.settings.timeWindowStart}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, timeWindowStart: e.target.value },
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="time"
                value={draft.settings.timeWindowEnd}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, timeWindowEnd: e.target.value },
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">{t.builder.inboundWebhookUrl}</span>
              {draft.hasInboundHmacSecret && (
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-mono text-emerald-700">
                  HMAC: {draft.maskedInboundHmacSecret}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-600"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(webhookUrl);
                  showBanner('ok', 'Webhook URL copied.');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="password"
              value={hmacSecretInput}
              onChange={(e) => setHmacSecretInput(e.target.value)}
              placeholder="Set/rotate HMAC-SHA256 secret (AES-256-GCM at rest)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {t.builder.saveBtn}
          </button>
        </div>
      )}

      {/* TAB 3: ENROLLMENT HISTORY */}
      {activeTab === 'enrollment_history' && (
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <input
              type="text"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              placeholder={t.common.name}
              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
            />
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="email@example.com"
              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
            />
            <button
              type="button"
              onClick={() => void handleRunTest()}
              disabled={testing}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              {t.builder.enrollContactBtn}
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-2.5">{L('Contato', 'Contacto', 'Contact')}</th>
                  <th className="px-4 py-2.5">{L('Etapa Atual', 'Paso Actual', 'Current Step')}</th>
                  <th className="px-4 py-2.5">{L('Status', 'Estado', 'Status')}</th>
                  <th className="px-4 py-2.5">{L('Inscrito em', 'Inscrito el', 'Enrolled')}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrollments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No enrollments yet.
                    </td>
                  </tr>
                ) : (
                  enrollments.map((enr) => (
                    <tr key={enr.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{enr.contactName}</div>
                        <div className="text-[11px] text-slate-500">{enr.contactEmail}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{enr.currentNodeLabel}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            enr.status === 'finished'
                              ? 'bg-emerald-50 text-emerald-700'
                              : enr.status === 'error'
                                ? 'bg-rose-50 text-rose-700'
                                : enr.status === 'removed'
                                  ? 'bg-slate-100 text-slate-500'
                                  : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {enr.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {enr.enrolledAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        {enr.status === 'active' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleEnrollmentAction(enr.id, 'advance')}
                              className="px-2 py-1 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                            >
                              {t.builder.advanceStep}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleEnrollmentAction(enr.id, 'remove')}
                              className="px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold cursor-pointer"
                            >
                              {t.builder.removeEnrollment}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXECUTION LOGS */}
      {activeTab === 'execution_logs' && (
        <div className="p-6">
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-2.5">{L('Nó', 'Nodo', 'Node')}</th>
                  <th className="px-4 py-2.5">{L('Contato', 'Contacto', 'Contact')}</th>
                  <th className="px-4 py-2.5">{L('Status', 'Estado', 'Status')}</th>
                  <th className="px-4 py-2.5">{L('Executado em', 'Ejecutado el', 'Executed')}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No execution logs yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <React.Fragment key={log.id}>
                      <tr
                        onClick={() =>
                          setExpandedLogId((prev) => (prev === log.id ? null : log.id))
                        }
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{log.nodeLabel}</div>
                          <div className="text-[10px] font-mono text-slate-500">{log.nodeType}</div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{log.contactName}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                              log.status === 'executed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : log.status === 'failed'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                          {log.executedAt.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {log.status === 'failed' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRetryLog(log.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {t.builder.retryLog}
                            </button>
                          )}
                        </td>
                      </tr>
                      {expandedLogId === log.id && (
                        <tr className="bg-slate-50">
                          <td colSpan={5} className="px-4 py-3 space-y-2 text-[11px] font-mono">
                            {log.errorMessage && (
                              <div className="p-2 rounded bg-rose-50 border border-rose-200 text-rose-700">
                                ERROR: {log.errorMessage}
                              </div>
                            )}
                            <div>
                              <span className="font-bold text-slate-600">INPUT: </span>
                              <span className="text-slate-800 break-all">{log.inputSummary}</span>
                            </div>
                            <div>
                              <span className="font-bold text-slate-600">OUTPUT: </span>
                              <span className="text-slate-800 break-all">{log.outputSummary}</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BUILD WITH AI MODAL */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                {t.builder.buildWithAi}
              </h3>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder={t.builder.aiPlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleBuildWithAi()}
                disabled={aiLoading || !aiPrompt.trim()}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
              >
                {t.builder.aiGenerate}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRIGGER / ACTION CATALOG MODAL */}
      {catalogModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {catalogModal.kind === 'trigger' ? t.builder.addTrigger : t.builder.addAction}
              </h3>
              <button
                type="button"
                onClick={() => setCatalogModal(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-3 border-b border-slate-100 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder={L('Buscar catálogo...', 'Buscar catálogo...', 'Search catalog...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {catalogCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                      catalogCategory === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredCatalog.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() =>
                    catalogModal.kind === 'trigger'
                      ? handleAddTrigger(item)
                      : handleInsertAction(item, catalogModal.insertAtIndex)
                  }
                  className="text-left p-3 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-semibold uppercase text-blue-600">
                    {item.category.replace(/_/g, ' ')}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-0.5">{item.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
