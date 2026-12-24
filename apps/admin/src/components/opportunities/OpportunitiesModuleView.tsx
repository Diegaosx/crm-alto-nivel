import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmOpportunity,
  CrmOpportunityBulkAction,
  CrmOpportunityForecast,
  CrmPipeline,
  CrmPipelineStage,
  Locale,
  OPPORTUNITY_CARD_FIELDS,
  OPPORTUNITY_DROP_ZONES,
  OPPORTUNITY_STATUSES,
  OpportunityBulkOperation,
  OpportunityCardFieldKey,
  OpportunityDropZone,
  OpportunityStatus,
  getCrmS05Translations,
} from '@kore-base/shared';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns,
  Copy,
  Download,
  Kanban,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface OpportunitiesModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
  forceTab?: 'list' | 'forecast' | 'pipelines' | 'bulk_actions';
}

type ViewTab = 'list' | 'forecast' | 'pipelines' | 'bulk_actions';
type ModalTab = 'details' | 'appointments' | 'tasks' | 'notes' | 'payments' | 'associations';

function formatMoney(cents: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format((cents || 0) / 100);
  } catch {
    return `$${Math.round((cents || 0) / 100).toLocaleString()}`;
  }
}

export function OpportunitiesModuleView({
  token,
  locationId,
  locale,
  activeSubPath,
  forceTab,
}: OpportunitiesModuleViewProps) {
  const t = getCrmS05Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;

  const activeTab: ViewTab = useMemo(() => {
    if (forceTab) return forceTab;
    if (activeSubPath.startsWith('/opportunities/forecast')) return 'forecast';
    if (
      activeSubPath.startsWith('/opportunities/pipeline') ||
      activeSubPath === '/crm-settings'
    ) {
      return 'pipelines';
    }
    if (activeSubPath.startsWith('/opportunities/bulk-actions')) return 'bulk_actions';
    return 'list';
  }, [activeSubPath, forceTab]);

  const [pipelines, setPipelines] = useState<CrmPipeline[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>('');
  const [opportunities, setOpportunities] = useState<CrmOpportunity[]>([]);
  const [forecast, setForecast] = useState<CrmOpportunityForecast | null>(null);
  const [bulkActions, setBulkActions] = useState<CrmOpportunityBulkAction[]>([]);
  const [confirmDeletePipelineId, setConfirmDeletePipelineId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [statusFilter, setStatusFilter] = useState<OpportunityStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated_desc' | 'value_desc' | 'value_asc' | 'title_asc'>(
    'updated_desc'
  );
  const [quotaDollars, setQuotaDollars] = useState<number>(35000);

  const [fieldsPopoverOpen, setFieldsPopoverOpen] = useState(false);
  const [visibleFields, setVisibleFields] = useState<OpportunityCardFieldKey[]>([
    'value',
    'businessName',
    'source',
    'tags',
    'assignedTo',
  ]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggingOppId, setDraggingOppId] = useState<string | null>(null);
  const [hoverStageId, setHoverStageId] = useState<string | null>(null);
  const [hoverDropZone, setHoverDropZone] = useState<OpportunityDropZone | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editOpp, setEditOpp] = useState<CrmOpportunity | null>(null);
  const [editModalTab, setEditModalTab] = useState<ModalTab>('details');

  const [pipelineModalOpen, setPipelineModalOpen] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState<CrmPipeline | null>(null);
  const [pipelineNameInput, setPipelineNameInput] = useState('');
  const [pipelineStagesDraft, setPipelineStagesDraft] = useState<CrmPipelineStage[]>([]);

  const [newOppForm, setNewOppForm] = useState({
    title: '',
    contactName: '',
    businessName: '',
    source: 'Inbound Web',
    valueDollars: '5000',
    stageId: '',
    assignedTo: 'sales@crm.local',
    tags: '',
  });

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const loadPipelines = useCallback(async () => {
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/pipelines`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [] as CrmPipeline[];
    const data = (await res.json()) as { pipelines: CrmPipeline[] };
    const list = data.pipelines ?? [];
    setPipelines(list);
    setSelectedPipelineId((prev) =>
      prev && list.some((p) => p.id === prev) ? prev : list[0]?.id || ''
    );
    return list;
  }, [locationId, token]);

  const loadOpportunities = useCallback(
    async (pipelineId?: string) => {
      const qs = new URLSearchParams();
      if (pipelineId) qs.set('pipelineId', pipelineId);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (sortBy) qs.set('sort', sortBy);
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities?${qs.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { opportunities: CrmOpportunity[] };
      setOpportunities(data.opportunities ?? []);
    },
    [locationId, token, statusFilter, search, sortBy]
  );

  const loadForecast = useCallback(
    async (pipelineId?: string) => {
      const qs = new URLSearchParams();
      if (pipelineId) qs.set('pipelineId', pipelineId);
      qs.set('quotaCents', String(Math.max(100, Math.round(quotaDollars * 100))));
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/forecast?${qs.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { forecast: CrmOpportunityForecast };
      setForecast(data.forecast);
    },
    [locationId, token, quotaDollars]
  );

  const loadBulkActions = useCallback(async () => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/bulk-actions`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return;
    const data = (await res.json()) as { bulkActions: CrmOpportunityBulkAction[] };
    setBulkActions(data.bulkActions ?? []);
  }, [locationId, token]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadPipelines().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadPipelines]);

  useEffect(() => {
    if (!selectedPipelineId) return;
    if (activeTab === 'list') void loadOpportunities(selectedPipelineId);
    if (activeTab === 'forecast') void loadForecast(selectedPipelineId);
    if (activeTab === 'bulk_actions') void loadBulkActions();
  }, [activeTab, selectedPipelineId, loadOpportunities, loadForecast, loadBulkActions]);

  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) ?? pipelines[0] ?? null,
    [pipelines, selectedPipelineId]
  );

  const orderedStages = useMemo(
    () => [...(activePipeline?.stages ?? [])].sort((a, b) => a.order - b.order),
    [activePipeline]
  );

  const handleToggleField = (field: OpportunityCardFieldKey) => {
    setVisibleFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleExportCsv = async () => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities-export`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'opportunities.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMoveOpportunity = async (
    oppId: string,
    payload: { stageId?: string; status?: OpportunityStatus }
  ) => {
    setOpportunities((prev) =>
      prev.map((o) =>
        o.id === oppId
          ? {
              ...o,
              stageId: payload.stageId ?? o.stageId,
              status: payload.status ?? o.status,
            }
          : o
      )
    );
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/${encodeURIComponent(oppId)}/move`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      void loadOpportunities(selectedPipelineId);
    }
  };

  const handleDropZone = async (zone: OpportunityDropZone, oppId: string) => {
    setDraggingOppId(null);
    setHoverDropZone(null);
    if (zone === 'delete') {
      await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/${encodeURIComponent(oppId)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      setOpportunities((prev) => prev.filter((o) => o.id !== oppId));
      return;
    }
    await handleMoveOpportunity(oppId, { status: zone });
  };

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePipeline || !newOppForm.title.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          pipelineId: activePipeline.id,
          stageId: newOppForm.stageId || orderedStages[0]?.id,
          title: newOppForm.title.trim(),
          contactName: newOppForm.contactName.trim(),
          businessName: newOppForm.businessName.trim(),
          source: newOppForm.source.trim(),
          valueCents: Math.round((Number(newOppForm.valueDollars) || 0) * 100),
          assignedTo: newOppForm.assignedTo.trim(),
          tags: newOppForm.tags
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      }
    );
    if (res.ok) {
      setAddModalOpen(false);
      setNewOppForm({
        title: '',
        contactName: '',
        businessName: '',
        source: 'Inbound Web',
        valueDollars: '5000',
        stageId: orderedStages[0]?.id || '',
        assignedTo: 'sales@crm.local',
        tags: '',
      });
      void loadOpportunities(selectedPipelineId);
    }
  };

  const handleSaveEditOpportunity = async () => {
    if (!editOpp) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/${encodeURIComponent(editOpp.id)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify(editOpp),
      }
    );
    if (res.ok) {
      setEditOpp(null);
      void loadOpportunities(selectedPipelineId);
    }
  };

  const handleBulkAction = async (operation: OpportunityBulkOperation) => {
    if (selectedIds.length === 0) return;
    let payload: Record<string, unknown> = {};
    if (operation === 'change_stage' && orderedStages[0]) {
      const targetStage = window.prompt(
        `Stage ID (${orderedStages.map((s) => `${s.id}:${s.name}`).join(', ')})`,
        orderedStages[0].id
      );
      if (!targetStage) return;
      payload = { stageId: targetStage.trim() };
    } else if (operation === 'change_status') {
      const status = window.prompt('Status (open, won, lost, abandoned)', 'won');
      if (!status) return;
      payload = { status: status.trim() };
    } else if (operation === 'assign_owner') {
      const owner = window.prompt('Owner email', 'sales@crm.local');
      if (!owner) return;
      payload = { assignedTo: owner.trim() };
    } else if (operation === 'add_tag') {
      const tag = window.prompt('Tag', 'priority');
      if (!tag) return;
      payload = { tag: tag.trim() };
    }
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/bulk`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          operation,
          opportunityIds: selectedIds,
          payload,
        }),
      }
    );
    if (res.ok) {
      setSelectedIds([]);
      void loadOpportunities(selectedPipelineId);
      void loadBulkActions();
    }
  };

  const openCreatePipelineModal = () => {
    setEditingPipeline(null);
    setPipelineNameInput('');
    setPipelineStagesDraft([
      {
        id: `stg-${Date.now()}-1`,
        name: 'New Lead',
        order: 0,
        winProbabilityPct: 15,
        visibleInFunnel: true,
        visibleInPie: true,
      },
      {
        id: `stg-${Date.now()}-2`,
        name: 'Qualified',
        order: 1,
        winProbabilityPct: 45,
        visibleInFunnel: true,
        visibleInPie: true,
      },
      {
        id: `stg-${Date.now()}-3`,
        name: 'Closed Won',
        order: 2,
        winProbabilityPct: 100,
        visibleInFunnel: true,
        visibleInPie: true,
      },
    ]);
    setPipelineModalOpen(true);
  };

  const openEditPipelineModal = (pipeline: CrmPipeline) => {
    setEditingPipeline(pipeline);
    setPipelineNameInput(pipeline.name);
    setPipelineStagesDraft([...pipeline.stages].sort((a, b) => a.order - b.order));
    setPipelineModalOpen(true);
  };

  const handleSavePipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    const stages = pipelineStagesDraft.map((s, idx) => ({ ...s, order: idx }));
    const body = JSON.stringify({ name: pipelineNameInput.trim(), stages });
    const url = editingPipeline
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/pipelines/${encodeURIComponent(editingPipeline.id)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/pipelines`;
    const res = await apiFetch(url, {
      method: editingPipeline ? 'PATCH' : 'POST',
      headers,
      body,
    });
    if (res.ok) {
      setPipelineModalOpen(false);
      await loadPipelines();
    }
  };

  const handleClonePipeline = async (pipelineId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/pipelines/${encodeURIComponent(pipelineId)}/clone`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeletePipelineId(null);
      await loadPipelines();
    }
  };

  const handleDeletePipeline = async (pipelineId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/pipelines/${encodeURIComponent(pipelineId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeletePipelineId(null);
      await loadPipelines();
    }
  };

  const moveStageDraft = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= pipelineStagesDraft.length) return;
    setPipelineStagesDraft((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const toggleAllRows = () => {
    if (selectedIds.length === opportunities.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(opportunities.map((o) => o.id));
    }
  };

  const maxChartVal = useMemo(() => {
    if (!forecast || forecast.byStage.length === 0) return 100;
    return Math.max(
      100,
      ...forecast.byStage.map((r) => Math.max(r.weightedValueCents, r.wonValueCents, r.totalValueCents))
    );
  }, [forecast]);

  return (
    <div className="space-y-4">
      {(activeTab === 'list' || activeTab === 'forecast') && pipelines.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <select
            value={selectedPipelineId}
            onChange={(e) => setSelectedPipelineId(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {pipelines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {activeTab === 'list' && (
            <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700">
              {t.opportunities.countTemplate.replace('{count}', String(opportunities.length))}
            </span>
          )}
        </div>
      )}

      {/* TAB 1: OPPORTUNITIES (KANBAN + LIST) */}
      {activeTab === 'list' && (
        <div className="space-y-3">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'kanban'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  {t.opportunities.kanbanBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer border-l border-slate-300 ${
                    viewMode === 'list'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  {t.opportunities.listBtn}
                </button>
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as OpportunityStatus | 'all')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="all">{t.opportunities.statusLabels.all}</option>
                {OPPORTUNITY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t.opportunities.statusLabels[st]}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'updated_desc' | 'value_desc' | 'value_asc' | 'title_asc'
                  )
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="updated_desc">{L('Recentes', 'Recientes', 'Recent')}</option>
                <option value="value_desc">{L('Valor: Maior - Menor', 'Valor: Mayor - Menor', 'Value: High - Low')}</option>
                <option value="value_asc">{L('Valor: Menor - Maior', 'Valor: Menor - Mayor', 'Value: Low - High')}</option>
                <option value="title_asc">{L('Título A - Z', 'Título A - Z', 'Title A - Z')}</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.opportunities.searchPlaceholder}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setFieldsPopoverOpen((p) => !p)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Columns className="w-3.5 h-3.5" />
                {t.opportunities.manageFields}
              </button>
              {fieldsPopoverOpen && (
                <div className="absolute right-0 top-9 z-30 w-52 bg-white border border-slate-200 rounded-lg shadow-lg p-2 space-y-1">
                  {OPPORTUNITY_CARD_FIELDS.map((field) => {
                    const checked = visibleFields.includes(field);
                    return (
                      <button
                        key={field}
                        type="button"
                        onClick={() => handleToggleField(field)}
                        className="w-full flex items-center justify-between px-2 py-1.5 rounded text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <span>{t.opportunities.cardFields[field]}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.opportunities.exportBtn}
              </button>

              <button
                type="button"
                onClick={() => {
                  setNewOppForm((prev) => ({
                    ...prev,
                    stageId: prev.stageId || orderedStages[0]?.id || '',
                  }));
                  setAddModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                {t.opportunities.addBtn}
              </button>
            </div>
          </div>

          {/* Bulk action bar (list mode or selections) */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white rounded-xl px-4 py-2.5 text-xs">
              <span className="font-semibold">{selectedIds.length} selected</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    'change_stage',
                    'change_status',
                    'assign_owner',
                    'add_tag',
                    'delete_opportunities',
                  ] as OpportunityBulkOperation[]
                ).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => void handleBulkAction(op)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      op === 'delete_opportunities'
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-slate-700 hover:bg-slate-600 text-white'
                    }`}
                  >
                    {t.opportunities.bulkActions[op]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500">{t.common.loading}</div>
          ) : viewMode === 'kanban' ? (
            <div className="overflow-x-auto pb-4">
              <div className="flex gap-3 min-w-max items-start">
                {orderedStages.map((stage) => {
                  const colOpps = opportunities.filter((o) => o.stageId === stage.id);
                  const colSumCents = colOpps.reduce((acc, o) => acc + (o.valueCents || 0), 0);
                  const isOver = hoverStageId === stage.id;
                  return (
                    <div
                      key={stage.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setHoverStageId(stage.id);
                      }}
                      onDragLeave={() => setHoverStageId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const oppId = e.dataTransfer.getData('text/plain') || draggingOppId;
                        setHoverStageId(null);
                        setDraggingOppId(null);
                        if (oppId) void handleMoveOpportunity(oppId, { stageId: stage.id });
                      }}
                      className={`w-72 shrink-0 rounded-xl border transition-colors ${
                        isOver
                          ? 'bg-blue-50/70 border-blue-400'
                          : 'bg-slate-100/80 border-slate-200'
                      }`}
                    >
                      <div className="px-3 py-2.5 border-b border-slate-200 bg-white rounded-t-xl">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {stage.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600">
                            {colOpps.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800">
                            {formatMoney(colSumCents)}
                          </span>
                          <span>{stage.winProbabilityPct}%</span>
                        </div>
                      </div>

                      <div className="p-2.5 space-y-2.5 min-h-[220px]">
                        {colOpps.length === 0 ? (
                          <div className="border border-dashed border-slate-300 rounded-lg py-8 px-3 text-center text-[11px] text-slate-400">
                            {t.opportunities.emptyColumn}
                          </div>
                        ) : (
                          colOpps.map((opp) => (
                            <div
                              key={opp.id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData('text/plain', opp.id);
                                setDraggingOppId(opp.id);
                              }}
                              onDragEnd={() => {
                                setDraggingOppId(null);
                                setHoverStageId(null);
                                setHoverDropZone(null);
                              }}
                              onClick={() => {
                                setEditOpp(opp);
                                setEditModalTab('details');
                              }}
                              className="bg-white rounded-lg border border-slate-200 p-3 shadow-xs hover:border-blue-400 cursor-grab active:cursor-grabbing space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-xs font-semibold text-slate-900 leading-snug">
                                  {opp.title}
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                                    opp.status === 'won'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : opp.status === 'lost'
                                        ? 'bg-rose-100 text-rose-700'
                                        : opp.status === 'abandoned'
                                          ? 'bg-amber-100 text-amber-700'
                                          : 'bg-blue-100 text-blue-700'
                                  }`}
                                >
                                  {opp.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600">{opp.contactName}</div>
                              {visibleFields.includes('businessName') && opp.businessName && (
                                <div className="text-[11px] text-slate-500">{opp.businessName}</div>
                              )}
                              {visibleFields.includes('value') && (
                                <div className="text-xs font-bold text-slate-900">
                                  {formatMoney(opp.valueCents, opp.currency)}
                                </div>
                              )}
                              {visibleFields.includes('source') && opp.source && (
                                <div className="text-[10px] text-slate-500">
                                  Source: {opp.source}
                                </div>
                              )}
                              {visibleFields.includes('tags') && opp.tags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {opp.tags.slice(0, 3).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-slate-600"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {visibleFields.includes('assignedTo') && (
                                <div className="text-[10px] text-slate-400 pt-0.5 truncate">
                                  {opp.assignedTo}
                                </div>
                              )}
                              {visibleFields.includes('createdAt') && (
                                <div className="text-[10px] text-slate-400">
                                  {new Date(opp.createdAt).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={opportunities.length > 0 && selectedIds.length === opportunities.length}
                        onChange={toggleAllRows}
                      />
                    </th>
                    <th className="px-3 py-2.5 font-semibold">{L('Oportunidade', 'Oportunidad', 'Opportunity')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Contato', 'Contacto', 'Contact')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Etapa', 'Etapa', 'Stage')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Status', 'Estado', 'Status')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Valor', 'Valor', 'Value')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Responsável', 'Responsable', 'Owner')}</th>
                    <th className="px-3 py-2.5 font-semibold">{L('Origem', 'Fuente', 'Source')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {opportunities.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        {t.opportunities.emptyTable}
                      </td>
                    </tr>
                  ) : (
                    opportunities.map((opp) => {
                      const stageName =
                        orderedStages.find((s) => s.id === opp.stageId)?.name || opp.stageId;
                      return (
                        <tr key={opp.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(opp.id)}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(opp.id)
                                    ? prev.filter((id) => id !== opp.id)
                                    : [...prev, opp.id]
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditOpp(opp);
                                setEditModalTab('details');
                              }}
                              className="font-semibold text-blue-700 hover:underline cursor-pointer text-left"
                            >
                              {opp.title}
                            </button>
                            {opp.businessName && (
                              <div className="text-[11px] text-slate-400">{opp.businessName}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{opp.contactName}</td>
                          <td className="px-3 py-2.5 text-slate-700">{stageName}</td>
                          <td className="px-3 py-2.5 uppercase text-[10px] font-semibold">
                            {opp.status}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {formatMoney(opp.valueCents, opp.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{opp.assignedTo}</td>
                          <td className="px-3 py-2.5 text-slate-600">{opp.source}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Bottom Drag Drop Zones: Lost, Abandoned, Won, Delete */}
          {draggingOppId && (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 grid grid-cols-4 gap-3 bg-white/95 backdrop-blur border border-slate-300 shadow-2xl rounded-xl p-3 w-[min(640px,92vw)]">
              {OPPORTUNITY_DROP_ZONES.map((zone) => {
                const isOver = hoverDropZone === zone;
                const tone =
                  zone === 'won'
                    ? isOver
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : zone === 'lost'
                      ? isOver
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-rose-50 text-rose-700 border-rose-300'
                      : zone === 'abandoned'
                        ? isOver
                          ? 'bg-amber-500 text-white border-amber-600'
                          : 'bg-amber-50 text-amber-700 border-amber-300'
                        : isOver
                          ? 'bg-slate-900 text-white border-slate-950'
                          : 'bg-slate-100 text-slate-700 border-slate-300';
                return (
                  <div
                    key={zone}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setHoverDropZone(zone);
                    }}
                    onDragLeave={() => setHoverDropZone(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      const oppId = e.dataTransfer.getData('text/plain') || draggingOppId;
                      if (oppId) void handleDropZone(zone, oppId);
                    }}
                    className={`rounded-lg border-2 border-dashed py-3 text-center text-xs font-bold uppercase tracking-wide transition-colors ${tone}`}
                  >
                    {t.opportunities.dropZones[zone]}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FORECAST */}
      {activeTab === 'forecast' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-900">{t.opportunities.forecast.title}</h3>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-600">{t.opportunities.forecast.quotaLabel} ($)</label>
              <input
                type="number"
                min={100}
                step={1000}
                value={quotaDollars}
                onChange={(e) => setQuotaDollars(Number(e.target.value) || 1000)}
                className="w-28 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium"
              />
            </div>
          </div>

          {forecast && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">
                    {t.opportunities.forecast.openPipeline}
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1">
                    {formatMoney(forecast.openValueCents)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {forecast.openCount} deals
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">
                    {t.opportunities.forecast.weightedValue}
                  </div>
                  <div className="text-xl font-bold text-blue-700 mt-1">
                    {formatMoney(forecast.weightedValueCents)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">
                    {t.opportunities.forecast.wonRevenue}
                  </div>
                  <div className="text-xl font-bold text-emerald-700 mt-1">
                    {formatMoney(forecast.wonValueCents)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>{t.opportunities.forecast.quotaAttainment}</span>
                    <span className="font-bold text-slate-900">{forecast.quotaAttainmentPct}%</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden mt-3">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all"
                      style={{ width: `${Math.min(100, forecast.quotaAttainmentPct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1.5">
                    {formatMoney(forecast.wonValueCents)} / {formatMoney(forecast.quotaCents)}
                  </div>
                </div>
              </div>

              {/* SVG Bar Chart: Weighted vs Won */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {t.opportunities.forecast.byStage}
                  </h4>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" />
                      {t.opportunities.forecast.weightedCol}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                      {t.opportunities.forecast.wonCol}
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <svg width="100%" viewBox="0 0 720 200" className="min-w-[520px]">
                    {forecast.byStage.map((row, idx) => {
                      const colW = 720 / Math.max(1, forecast.byStage.length);
                      const xBase = idx * colW + colW * 0.2;
                      const barW = Math.min(28, colW * 0.25);
                      const hWeighted = Math.round((row.weightedValueCents / maxChartVal) * 140);
                      const hWon = Math.round((row.wonValueCents / maxChartVal) * 140);
                      return (
                        <g key={row.key}>
                          <rect
                            x={xBase}
                            y={160 - hWeighted}
                            width={barW}
                            height={Math.max(2, hWeighted)}
                            fill="#3b82f6"
                            rx={3}
                          />
                          <rect
                            x={xBase + barW + 4}
                            y={160 - hWon}
                            width={barW}
                            height={Math.max(2, hWon)}
                            fill="#10b981"
                            rx={3}
                          />
                          <text
                            x={xBase + barW}
                            y={180}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#475569"
                          >
                            {row.label.slice(0, 14)}
                          </text>
                        </g>
                      );
                    })}
                    <line x1="0" y1="160" x2="720" y2="160" stroke="#cbd5e1" strokeWidth="1" />
                  </svg>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
                    {t.opportunities.forecast.byStage}
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">{t.opportunities.forecast.stageCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.dealsCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.probCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.weightedCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.wonCol}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {forecast.byStage.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3 py-2 font-medium text-slate-800">{row.label}</td>
                          <td className="px-3 py-2 text-slate-600">{row.count}</td>
                          <td className="px-3 py-2 text-slate-600">{row.winProbabilityPct}%</td>
                          <td className="px-3 py-2 font-semibold text-blue-700">
                            {formatMoney(row.weightedValueCents)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-emerald-700">
                            {formatMoney(row.wonValueCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
                    {t.opportunities.forecast.byOwner}
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">{t.opportunities.forecast.ownerCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.dealsCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.totalCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.weightedCol}</th>
                        <th className="px-3 py-2">{t.opportunities.forecast.wonCol}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {forecast.byOwner.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3 py-2 font-medium text-slate-800">{row.label}</td>
                          <td className="px-3 py-2 text-slate-600">{row.count}</td>
                          <td className="px-3 py-2 text-slate-700">
                            {formatMoney(row.totalValueCents)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-blue-700">
                            {formatMoney(row.weightedValueCents)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-emerald-700">
                            {formatMoney(row.wonValueCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: PIPELINES */}
      {activeTab === 'pipelines' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {t.opportunities.tabs.pipelines}
            </h3>
            <button
              type="button"
              onClick={openCreatePipelineModal}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {t.opportunities.pipelines.createBtn}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 w-10">#</th>
                  <th className="px-4 py-2.5">{t.opportunities.pipelines.nameCol}</th>
                  <th className="px-4 py-2.5">{t.opportunities.pipelines.stagesCol}</th>
                  <th className="px-4 py-2.5">{t.opportunities.pipelines.updatedCol}</th>
                  <th className="px-4 py-2.5 text-right">
                    {t.opportunities.pipelines.actionsCol}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pipelines.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {p.name}
                      {p.isDefault && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px]">
                          {locale === 'pt-BR' ? 'Padrão' : locale === 'es' ? 'Predeterminado' : 'Default'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{p.stages.length}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {new Date(p.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditPipelineModal(p)}
                          className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 text-[11px] font-medium cursor-pointer"
                        >
                          {t.common.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleClonePipeline(p.id)}
                          className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          {t.opportunities.pipelines.clone}
                        </button>
                        {!p.isDefault && (
                          confirmDeletePipelineId === p.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeletePipeline(p.id)}
                                className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {locale === 'pt-BR' ? 'Confirmar' : locale === 'es' ? 'Confirmar' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePipelineId(null)}
                                className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePipelineId(p.id)}
                              title={locale === 'pt-BR' ? 'Excluir pipeline' : locale === 'es' ? 'Eliminar pipeline' : 'Delete pipeline'}
                              className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: BULK ACTIONS HISTORY */}
      {activeTab === 'bulk_actions' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.actionLabel}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.operation}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.status}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.user}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.created}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.completed}</th>
                <th className="px-4 py-2.5">{t.opportunities.bulkTable.statistics}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bulkActions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    {t.opportunities.bulkTable.empty}
                  </td>
                </tr>
              ) : (
                bulkActions.map((ba) => (
                  <tr key={ba.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{ba.actionLabel}</td>
                    <td className="px-4 py-2.5 text-slate-600">{ba.operation}</td>
                    <td className="px-4 py-2.5 uppercase text-[10px] font-semibold text-emerald-700">
                      {ba.status}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{ba.userEmail}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {new Date(ba.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {ba.completedAt ? new Date(ba.completedAt).toLocaleString() : '-'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {ba.stats.success}/{ba.stats.total} ok
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ADD OPPORTUNITY MODAL */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleCreateOpportunity(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">{t.opportunities.addBtn}</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">{L('Título da Oportunidade', 'Título de la Oportunidad', 'Opportunity Title')}</label>
                <input
                  type="text"
                  value={newOppForm.title}
                  onChange={(e) => setNewOppForm({ ...newOppForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{L('Nome do Contato', 'Nombre del Contacto', 'Contact Name')}</label>
                  <input
                    type="text"
                    value={newOppForm.contactName}
                    onChange={(e) => setNewOppForm({ ...newOppForm, contactName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{L('Nome da Empresa', 'Nombre de la Empresa', 'Business Name')}</label>
                  <input
                    type="text"
                    value={newOppForm.businessName}
                    onChange={(e) => setNewOppForm({ ...newOppForm, businessName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{L('Etapa', 'Etapa', 'Stage')}</label>
                  <select
                    value={newOppForm.stageId}
                    onChange={(e) => setNewOppForm({ ...newOppForm, stageId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {orderedStages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{L('Valor ($)', 'Valor ($)', 'Value ($)')}</label>
                  <input
                    type="number"
                    min={0}
                    value={newOppForm.valueDollars}
                    onChange={(e) => setNewOppForm({ ...newOppForm, valueDollars: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{L('Origem', 'Fuente', 'Source')}</label>
                  <input
                    type="text"
                    value={newOppForm.source}
                    onChange={(e) => setNewOppForm({ ...newOppForm, source: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {L('E-mail do Responsável', 'Correo del Responsable', 'Owner Email')}
                  </label>
                  <input
                    type="text"
                    value={newOppForm.assignedTo}
                    onChange={(e) => setNewOppForm({ ...newOppForm, assignedTo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {L('Tags (separadas por vírgula)', 'Etiquetas (separadas por coma)', 'Tags (comma separated)')}
                </label>
                <input
                  type="text"
                  value={newOppForm.tags}
                  onChange={(e) => setNewOppForm({ ...newOppForm, tags: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.common.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6-TAB EDIT OPPORTUNITY MODAL */}
      {editOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">{editOpp.title}</h3>
                <p className="text-[11px] text-slate-500">
                  {formatMoney(editOpp.valueCents, editOpp.currency)} · {editOpp.contactName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditOpp(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1 px-4 pt-2 border-b border-slate-200 overflow-x-auto">
              {(
                [
                  'details',
                  'appointments',
                  'tasks',
                  'notes',
                  'payments',
                  'associations',
                ] as ModalTab[]
              ).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setEditModalTab(mt)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer ${
                    editModalTab === mt
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.opportunities.modalTabs[mt]}
                </button>
              ))}
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto text-xs space-y-3">
              {editModalTab === 'details' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {L('Título', 'Título', 'Title')}
                      </label>
                      <input
                        type="text"
                        value={editOpp.title}
                        onChange={(e) => setEditOpp({ ...editOpp, title: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">{L('Valor ($)', 'Valor ($)', 'Value ($)')}</label>
                      <input
                        type="number"
                        value={Math.round(editOpp.valueCents / 100)}
                        onChange={(e) =>
                          setEditOpp({
                            ...editOpp,
                            valueCents: Math.round((Number(e.target.value) || 0) * 100),
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">{L('Etapa', 'Etapa', 'Stage')}</label>
                      <select
                        value={editOpp.stageId}
                        onChange={(e) => setEditOpp({ ...editOpp, stageId: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        {orderedStages.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Status</label>
                      <select
                        value={editOpp.status}
                        onChange={(e) =>
                          setEditOpp({ ...editOpp, status: e.target.value as OpportunityStatus })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        {OPPORTUNITY_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {t.opportunities.statusLabels[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {L('Responsável', 'Responsable', 'Owner')}
                      </label>
                      <input
                        type="text"
                        value={editOpp.assignedTo}
                        onChange={(e) => setEditOpp({ ...editOpp, assignedTo: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">{L('Origem', 'Fuente', 'Source')}</label>
                      <input
                        type="text"
                        value={editOpp.source}
                        onChange={(e) => setEditOpp({ ...editOpp, source: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                </>
              )}
              {editModalTab === 'notes' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t.opportunities.modalTabs.notes}
                  </label>
                  <textarea
                    rows={6}
                    value={editOpp.notes}
                    onChange={(e) => setEditOpp({ ...editOpp, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              )}
              {editModalTab === 'appointments' && (
                <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
                  Linked appointments for {editOpp.contactName || editOpp.title} appear here.
                </div>
              )}
              {editModalTab === 'tasks' && (
                <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
                  {editOpp.tasksCount} linked tasks.
                </div>
              )}
              {editModalTab === 'payments' && (
                <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
                  Invoices and payment status linked to this deal (expected{' '}
                  {formatMoney(editOpp.valueCents, editOpp.currency)}).
                </div>
              )}
              {editModalTab === 'associations' && (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <strong>{L('Contato:', 'Contacto:', 'Contact:')}</strong> {editOpp.contactName || '-'}
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <strong>{L('Empresa:', 'Empresa:', 'Company:')}</strong> {editOpp.businessName || '-'}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(
                    `/api/v1/locations/${encodeURIComponent(locationId)}/opportunities/${encodeURIComponent(editOpp.id)}`,
                    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
                  );
                  setEditOpp(null);
                  void loadOpportunities(selectedPipelineId);
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium cursor-pointer"
              >
                {t.common.delete}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpp(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEditOpportunity()}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT PIPELINE MODAL */}
      {pipelineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleSavePipeline(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPipeline ? editingPipeline.name : t.opportunities.pipelines.createBtn}
              </h3>
              <button
                type="button"
                onClick={() => setPipelineModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t.opportunities.pipelines.nameCol}
                </label>
                <input
                  type="text"
                  value={pipelineNameInput}
                  onChange={(e) => setPipelineNameInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    {t.opportunities.pipelines.stagesCol}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPipelineStagesDraft((prev) => [
                        ...prev,
                        {
                          id: `stg-${Date.now()}`,
                          name: 'New Stage',
                          order: prev.length,
                          winProbabilityPct: 50,
                          visibleInFunnel: true,
                          visibleInPie: true,
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {t.opportunities.pipelines.addStage.replace(/^\+\s*/, '')}
                  </button>
                </div>

                {pipelineStagesDraft.map((stage, idx) => (
                  <div
                    key={stage.id}
                    className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <input
                      type="text"
                      value={stage.name}
                      onChange={(e) =>
                        setPipelineStagesDraft((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                        )
                      }
                      className="col-span-4 px-2 py-1 rounded border border-slate-300 bg-white"
                      placeholder={t.opportunities.pipelines.stageName}
                    />
                    <div className="col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={stage.winProbabilityPct}
                        onChange={(e) =>
                          setPipelineStagesDraft((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? { ...s, winProbabilityPct: Number(e.target.value) || 0 }
                                : s
                            )
                          )
                        }
                        className="w-full px-2 py-1 rounded border border-slate-300 bg-white"
                      />
                      <span className="text-[10px] text-slate-500">%</span>
                    </div>
                    <label className="col-span-2 flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stage.visibleInFunnel}
                        onChange={(e) =>
                          setPipelineStagesDraft((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, visibleInFunnel: e.target.checked } : s
                            )
                          )
                        }
                      />
                      {t.opportunities.pipelines.funnelVisible}
                    </label>
                    <label className="col-span-2 flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stage.visibleInPie}
                        onChange={(e) =>
                          setPipelineStagesDraft((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, visibleInPie: e.target.checked } : s
                            )
                          )
                        }
                      />
                      {t.opportunities.pipelines.pieVisible}
                    </label>
                    <div className="col-span-2 flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveStageDraft(idx, -1)}
                        className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStageDraft(idx, 1)}
                        className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPipelineStagesDraft((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setPipelineModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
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
