import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmContactTask,
  CrmDashboard,
  DASHBOARD_CATALOG_TOTAL_COUNT,
  DASHBOARD_THEMES,
  DASHBOARD_WIDGET_CATEGORIES,
  DashboardCustomMetric,
  DashboardStickyNote,
  DashboardThemeKey,
  DashboardWidgetCatalogItem,
  DashboardWidgetCategoryKey,
  DashboardWidgetInstance,
  Locale,
  getCrmS04Translations,
} from '@kore-base/shared';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Filter,
  Grid,
  History,
  List,
  Mail,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface DashboardMetrics {
  totalContacts: number;
  pendingTasksCount: number;
  leadSources: Array<{
    source: string;
    total: number;
    open: number;
    won: number;
    lost: number;
    abandoned: number;
    winRate: number;
  }>;
}

interface GhlDashboardViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  onNavigateSubPath: (subPath: string) => void;
}

const DATE_RANGE_KEYS = [
  'today',
  'yesterday',
  'last_7_days',
  'last_30_days',
  'this_month',
  'last_month',
  'this_year',
] as const;

const OPPORTUNITY_WIDGET_KEYS = new Set([
  'opportunity_status',
  'opportunity_value',
  'conversion_rate',
  'funnel',
  'stages_distribution',
]);

type PipelineFilterKey = 'all' | 'sales' | 'marketing';

function getPipelineStats(pipeline: PipelineFilterKey) {
  if (pipeline === 'sales') {
    return {
      openCount: 5,
      wonCount: 2,
      lostCount: 1,
      openVal: 22400,
      wonVal: 8600,
      lostVal: 2400,
      convRate: '25.0%',
      funnel: [
        { stageIdx: 0, count: 26, val: 39000, next: '100%', cum: '100%', w: '100%' },
        { stageIdx: 1, count: 19, val: 28500, next: '73.1%', cum: '73.1%', w: '82%' },
        { stageIdx: 2, count: 12, val: 18000, next: '63.2%', cum: '46.2%', w: '64%' },
        { stageIdx: 3, count: 8, val: 12000, next: '66.7%', cum: '30.8%', w: '46%' },
        { stageIdx: 4, count: 4, val: 8600, next: '50.0%', cum: '15.4%', w: '30%' },
      ],
      axisMax: 25000,
      axisStep: 5000,
    };
  }
  if (pipeline === 'marketing') {
    return {
      openCount: 3,
      wonCount: 1,
      lostCount: 0,
      openVal: 10800,
      wonVal: 3200,
      lostVal: 1200,
      convRate: '25.0%',
      funnel: [
        { stageIdx: 0, count: 16, val: 24000, next: '100%', cum: '100%', w: '100%' },
        { stageIdx: 1, count: 12, val: 18000, next: '75.0%', cum: '75.0%', w: '82%' },
        { stageIdx: 2, count: 7, val: 10500, next: '58.3%', cum: '43.8%', w: '62%' },
        { stageIdx: 3, count: 4, val: 6000, next: '57.1%', cum: '25.0%', w: '42%' },
        { stageIdx: 4, count: 2, val: 3200, next: '50.0%', cum: '12.5%', w: '26%' },
      ],
      axisMax: 12000,
      axisStep: 3000,
    };
  }
  return {
    openCount: 8,
    wonCount: 3,
    lostCount: 1,
    openVal: 33200,
    wonVal: 11800,
    lostVal: 3600,
    convRate: '25.0%',
    funnel: [
      { stageIdx: 0, count: 42, val: 63000, next: '100%', cum: '100%', w: '100%' },
      { stageIdx: 1, count: 31, val: 46500, next: '73.8%', cum: '73.8%', w: '82%' },
      { stageIdx: 2, count: 19, val: 28500, next: '61.3%', cum: '45.2%', w: '64%' },
      { stageIdx: 3, count: 12, val: 18000, next: '63.1%', cum: '28.5%', w: '46%' },
      { stageIdx: 4, count: 6, val: 11800, next: '50.0%', cum: '14.3%', w: '30%' },
    ],
    axisMax: 40000,
    axisStep: 10000,
  };
}

function formatAxisTick(val: number): string {
  if (val === 0) return '$0';
  return `$${Math.round(val / 1000)}K`;
}

export function GhlDashboardView({
  token,
  locationId,
  locale,
  onNavigateSubPath,
}: GhlDashboardViewProps) {
  const t = getCrmS04Translations(locale).dashboard;
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const tc = getCrmS04Translations(locale).contacts.common;

  const [dashboards, setDashboards] = useState<CrmDashboard[]>([]);
  const [activeDashboardId, setActiveDashboardId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalContacts: 0,
    pendingTasksCount: 0,
    leadSources: [],
  });
  const [tasks, setTasks] = useState<CrmContactTask[]>([]);
  const [catalog, setCatalog] = useState<DashboardWidgetCatalogItem[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number>(DASHBOARD_CATALOG_TOTAL_COUNT);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showQuickFilters, setShowQuickFilters] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newDashName, setNewDashName] = useState('');
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameDashName, setRenameDashName] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [openFilterWidgetId, setOpenFilterWidgetId] = useState<string | null>(null);

  // Edit mode & Undo/Redo
  const [editMode, setEditMode] = useState(false);
  const [editTab, setEditTab] = useState<'widget' | 'themes'>('widget');
  const [widgetSubTab, setWidgetSubTab] = useState<'builtIn' | 'customMetrics' | 'elements'>('builtIn');
  const [widgetSearch, setWidgetSearch] = useState('');
  const [catalogView, setCatalogView] = useState<'grid' | 'list'>('grid');
  const [selectedCategory, setSelectedCategory] = useState<DashboardWidgetCategoryKey | 'all'>('all');
  const [savedBadge, setSavedBadge] = useState(false);
  const [undoStack, setUndoStack] = useState<DashboardWidgetInstance[][]>([]);
  const [redoStack, setRedoStack] = useState<DashboardWidgetInstance[][]>([]);
  const [showHistoryPopover, setShowHistoryPopover] = useState(false);

  // Custom metric builder
  const [cmName, setCmName] = useState('');
  const [cmFormula, setCmFormula] = useState('Revenue / Leads');
  const [cmUnit, setCmUnit] = useState<'number' | 'currency' | 'percent'>('currency');

  // Sticky notes
  const [showStickyComposer, setShowStickyComposer] = useState(false);
  const [stickyText, setStickyText] = useState('');
  const [stickyColor, setStickyColor] = useState<DashboardStickyNote['color']>('amber');
  const [editingStickyId, setEditingStickyId] = useState<string | null>(null);
  const [editingStickyText, setEditingStickyText] = useState('');

  // AI Summary modal & toast
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryText, setSummaryText] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Trial onboarding floating card
  const [trialCardOpen, setTrialCardOpen] = useState(true);
  const [trialCardVisible, setTrialCardVisible] = useState(true);

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      const [dRes, cRes] = await Promise.all([
        apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/dashboards`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/catalog`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (dRes.ok) {
        const dData = (await dRes.json()) as {
          dashboards: CrmDashboard[];
          metrics: DashboardMetrics;
          tasks: CrmContactTask[];
        };
        setDashboards(dData.dashboards ?? []);
        setMetrics(dData.metrics ?? { totalContacts: 0, pendingTasksCount: 0, leadSources: [] });
        setTasks(dData.tasks ?? []);
        setActiveDashboardId((prev) => {
          if (prev && dData.dashboards.some((d) => d.id === prev)) return prev;
          return dData.dashboards.find((d) => d.isDefault)?.id ?? dData.dashboards[0]?.id ?? null;
        });
      }
      if (cRes.ok) {
        const cData = (await cRes.json()) as {
          totalCount: number;
          widgets: DashboardWidgetCatalogItem[];
        };
        setCatalog(cData.widgets ?? []);
        setCatalogTotal(cData.totalCount ?? DASHBOARD_CATALOG_TOTAL_COUNT);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [locationId, token]);

  useEffect(() => {
    setLoading(true);
    void loadDashboardData();
  }, [loadDashboardData]);

  const activeDashboard = useMemo(
    () => dashboards.find((d) => d.id === activeDashboardId) ?? dashboards[0] ?? null,
    [dashboards, activeDashboardId]
  );

  const activeTheme = useMemo(
    () =>
      DASHBOARD_THEMES.find((th) => th.key === (activeDashboard?.theme ?? 'clean_light')) ??
      DASHBOARD_THEMES[0],
    [activeDashboard?.theme]
  );

  const persistDashboard = useCallback(
    async (
      dashboardId: string,
      patch: Partial<{
        name: string;
        theme: DashboardThemeKey;
        dateRange: string;
        quickFilters: Partial<CrmDashboard['quickFilters']>;
        widgets: DashboardWidgetInstance[];
        stickyNotes: DashboardStickyNote[];
        customMetrics: DashboardCustomMetric[];
      }>
    ) => {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/${encodeURIComponent(dashboardId)}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify(patch),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { dashboard: CrmDashboard };
        setDashboards((prev) =>
          prev.map((d) => (d.id === dashboardId ? data.dashboard : d))
        );
        setSavedBadge(true);
        setTimeout(() => setSavedBadge(false), 1800);
      }
    },
    [authHeaders, locationId]
  );

  const mutateWidgets = (nextWidgets: DashboardWidgetInstance[]) => {
    if (!activeDashboard) return;
    setUndoStack((prev) => [...prev.slice(-19), activeDashboard.widgets]);
    setRedoStack([]);
    setDashboards((prev) =>
      prev.map((d) => (d.id === activeDashboard.id ? { ...d, widgets: nextWidgets } : d))
    );
    void persistDashboard(activeDashboard.id, { widgets: nextWidgets });
  };

  const handleUndo = () => {
    if (!activeDashboard || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, activeDashboard.widgets]);
    setDashboards((prev) =>
      prev.map((d) => (d.id === activeDashboard.id ? { ...d, widgets: previous } : d))
    );
    void persistDashboard(activeDashboard.id, { widgets: previous });
  };

  const handleRedo = () => {
    if (!activeDashboard || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, activeDashboard.widgets]);
    setDashboards((prev) =>
      prev.map((d) => (d.id === activeDashboard.id ? { ...d, widgets: next } : d))
    );
    void persistDashboard(activeDashboard.id, { widgets: next });
  };

  const handleAddWidgetFromCatalog = (item: DashboardWidgetCatalogItem) => {
    if (!activeDashboard) return;
    const inst: DashboardWidgetInstance = {
      id: `wid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      widgetKey: item.key,
      title: item.title,
      category: item.category,
      chartType: item.chartType,
      colSpan: item.chartType === 'funnel' || item.chartType === 'line' ? 2 : 1,
      height: 'sm',
      config: { description: item.description },
    };
    mutateWidgets([...activeDashboard.widgets, inst]);
  };

  const handleAddElement = (kind: 'title' | 'text' | 'image' | 'embed') => {
    if (!activeDashboard) return;
    const labelMap = {
      title: L('Título da seção', 'Título de sección', 'Section Heading'),
      text: L('Nota de texto', 'Nota de texto', 'Rich Text Note'),
      image: L('Bloco de imagem', 'Bloque de imagen', 'Image Block'),
      embed: L('Quadro incorporado', 'Marco incrustado', 'Embedded Frame'),
    };
    const inst: DashboardWidgetInstance = {
      id: `elm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      widgetKey: `element_${kind}`,
      title: labelMap[kind],
      category: 'element',
      chartType: kind === 'embed' ? 'embed' : kind === 'image' ? 'image' : 'text',
      colSpan: kind === 'title' ? 3 : 1,
      height: 'sm',
      config: { content: L('Elemento pronto para configuração.', 'Elemento listo para configuración.', 'Custom layout element ready for configuration.') },
    };
    mutateWidgets([...activeDashboard.widgets, inst]);
  };

  const handleWidgetPipelineChange = (widgetId: string, pipeline: PipelineFilterKey) => {
    if (!activeDashboard) return;
    const nextWidgets = activeDashboard.widgets.map((wid) =>
      wid.id === widgetId ? { ...wid, config: { ...(wid.config ?? {}), pipeline } } : wid
    );
    mutateWidgets(nextWidgets);
  };

  const handleAddCustomMetric = () => {
    if (!activeDashboard || !cmName.trim()) return;
    const metric: DashboardCustomMetric = {
      id: `cm_${Date.now()}`,
      name: cmName.trim(),
      formula: cmFormula.trim() || '1',
      unit: cmUnit,
      value: cmUnit === 'percent' ? 28.4 : cmUnit === 'currency' ? 12450 : 142,
      createdAt: new Date().toISOString(),
    };
    const nextMetrics = [...(activeDashboard.customMetrics ?? []), metric];
    const nextWidget: DashboardWidgetInstance = {
      id: `wid_cm_${Date.now()}`,
      widgetKey: `custom_metric_${metric.id}`,
      title: metric.name,
      category: 'custom',
      chartType: 'metric',
      colSpan: 1,
      height: 'sm',
      config: { formula: metric.formula, unit: metric.unit, value: metric.value },
    };
    setCmName('');
    void persistDashboard(activeDashboard.id, {
      customMetrics: nextMetrics,
      widgets: [...activeDashboard.widgets, nextWidget],
    });
  };

  const handleCreateDashboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDashName.trim()) return;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/dashboards`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: newDashName.trim(), theme: activeDashboard?.theme ?? 'clean_light' }),
    });
    if (res.ok) {
      const data = (await res.json()) as { dashboard: CrmDashboard };
      setDashboards((prev) => [...prev, data.dashboard]);
      setActiveDashboardId(data.dashboard.id);
      setNewDashName('');
      setShowNewModal(false);
    }
  };

  const handleCloneDashboard = async () => {
    if (!activeDashboard) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/${encodeURIComponent(activeDashboard.id)}/clone`,
      { method: 'POST', headers: authHeaders }
    );
    if (res.ok) {
      const data = (await res.json()) as { dashboard: CrmDashboard };
      setDashboards((prev) => [...prev, data.dashboard]);
      setActiveDashboardId(data.dashboard.id);
      setShowMoreMenu(false);
    }
  };

  const handleClearExamples = async () => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/clear-examples`,
      { method: 'POST', headers: authHeaders }
    );
    if (res.ok) {
      setShowMoreMenu(false);
      await loadDashboardData();
      showToast(t.clearExamples);
    }
  };

  const handleRenameDashboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDashboard || !renameDashName.trim()) return;
    await persistDashboard(activeDashboard.id, { name: renameDashName.trim() });
    setShowRenameModal(false);
  };

  const handleDeleteDashboard = async () => {
    if (!activeDashboard || dashboards.length <= 1) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/${encodeURIComponent(activeDashboard.id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      const remaining = dashboards.filter((d) => d.id !== activeDashboard.id);
      setDashboards(remaining);
      setActiveDashboardId(remaining[0]?.id ?? null);
      setShowMoreMenu(false);
      setShowDeleteModal(false);
    }
  };

  const handleOpenSummary = async () => {
    if (!activeDashboard) return;
    setSummaryOpen(true);
    setSummaryLoading(true);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/dashboards/${encodeURIComponent(activeDashboard.id)}/summary?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ dateRange: activeDashboard.dateRange }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { summary: string };
        setSummaryText(data.summary);
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleAddStickyNote = () => {
    if (!activeDashboard || !stickyText.trim()) return;
    const nextNotes: DashboardStickyNote[] = [
      ...(activeDashboard.stickyNotes ?? []),
      {
        id: `stk_${Date.now()}`,
        text: stickyText.trim(),
        color: stickyColor,
        createdAt: new Date().toISOString(),
      },
    ];
    setStickyText('');
    setShowStickyComposer(false);
    void persistDashboard(activeDashboard.id, { stickyNotes: nextNotes });
  };

  const handleSaveStickyEdit = (noteId: string) => {
    if (!activeDashboard || !editingStickyText.trim()) return;
    const nextNotes = activeDashboard.stickyNotes.map((n) =>
      n.id === noteId ? { ...n, text: editingStickyText.trim() } : n
    );
    setEditingStickyId(null);
    setEditingStickyText('');
    void persistDashboard(activeDashboard.id, { stickyNotes: nextNotes });
  };

  const handleRemoveSticky = (noteId: string) => {
    if (!activeDashboard) return;
    const nextNotes = activeDashboard.stickyNotes.filter((n) => n.id !== noteId);
    void persistDashboard(activeDashboard.id, { stickyNotes: nextNotes });
  };

  const handleToggleTask = async (task: CrmContactTask) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    setTasks((prev) => prev.map((tk) => (tk.id === task.id ? { ...tk, status: nextStatus } : tk)));
    await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/tasks/${encodeURIComponent(task.id)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: nextStatus }),
      }
    );
  };

  const handleMoveWidget = (idx: number, dir: -1 | 1) => {
    if (!activeDashboard) return;
    const target = idx + dir;
    if (target < 0 || target >= activeDashboard.widgets.length) return;
    const clone = [...activeDashboard.widgets];
    const [item] = clone.splice(idx, 1);
    clone.splice(target, 0, item);
    mutateWidgets(clone);
  };

  const handleDuplicateWidget = (w: DashboardWidgetInstance) => {
    if (!activeDashboard) return;
    const dup: DashboardWidgetInstance = {
      ...w,
      id: `wid_dup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    mutateWidgets([...activeDashboard.widgets, dup]);
  };

  const handleRemoveWidget = (widgetId: string) => {
    if (!activeDashboard) return;
    mutateWidgets(activeDashboard.widgets.filter((w) => w.id !== widgetId));
  };

  const recommendedCatalog = useMemo(() => catalog.filter((w) => w.recommended), [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = widgetSearch.trim().toLowerCase();
    return catalog.filter((w) => {
      if (w.recommended) return false;
      if (selectedCategory !== 'all' && w.category !== selectedCategory) return false;
      if (!q) return true;
      return w.title.toLowerCase().includes(q) || w.category.toLowerCase().includes(q);
    });
  }, [catalog, widgetSearch, selectedCategory]);

  const renderWidgetBody = (w: DashboardWidgetInstance) => {
    const accent = activeTheme.accentHex;
    const rawPipe = String(w.config?.pipeline ?? 'all');
    const selectedPipe: PipelineFilterKey =
      rawPipe === 'sales' || rawPipe === 'marketing' ? rawPipe : 'all';
    const pStats = getPipelineStats(selectedPipe);
    const totalCount = pStats.openCount + pStats.wonCount + pStats.lostCount;
    const totalRevenue = pStats.openVal + pStats.wonVal + pStats.lostVal;
    const stageNames = [
      L('Novo Lead', 'Nuevo Lead', 'New Lead'),
      L('Contatado', 'Contactado', 'Contacted'),
      L('Reunião Agendada', 'Cita Agendada', 'Booked Call'),
      L('Proposta Enviada', 'Propuesta Enviada', 'Proposal Sent'),
      L('Ganho', 'Ganado', 'Won'),
    ];
    const axisTicks = Array.from(
      { length: Math.floor(pStats.axisMax / pStats.axisStep) + 1 },
      (_, i) => i * pStats.axisStep
    );

    const pipelineSelector = (
      <select
        aria-label={t.cardFilterTitle}
        value={selectedPipe}
        onChange={(e) => handleWidgetPipelineChange(w.id, e.target.value as PipelineFilterKey)}
        className="w-full max-w-[190px] px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
      >
        <option value="all">{t.allPipelines}</option>
        <option value="sales">{t.salesPipeline}</option>
        <option value="marketing">{t.marketingPipeline}</option>
      </select>
    );

    switch (w.widgetKey) {
      case 'opportunity_status': {
        const circ = 226;
        const openDash = (pStats.openCount / Math.max(totalCount, 1)) * circ;
        const wonDash = (pStats.wonCount / Math.max(totalCount, 1)) * circ;
        const lostDash = (pStats.lostCount / Math.max(totalCount, 1)) * circ;
        return (
          <div className="space-y-3 py-1">
            {pipelineSelector}
            <div className="flex items-center justify-around gap-4 py-1">
              <svg viewBox="0 0 100 100" className="w-28 h-28 shrink-0">
                <circle cx="50" cy="50" r="36" fill="none" stroke="#e2e8f0" strokeWidth="14" />
                <circle cx="50" cy="50" r="36" fill="none" stroke={accent} strokeWidth="14" strokeDasharray={`${openDash} ${circ}`} strokeDashoffset="0" transform="rotate(-90 50 50)" />
                <circle cx="50" cy="50" r="36" fill="none" stroke="#10b981" strokeWidth="14" strokeDasharray={`${wonDash} ${circ}`} strokeDashoffset={-openDash} transform="rotate(-90 50 50)" />
                <circle cx="50" cy="50" r="36" fill="none" stroke="#f59e0b" strokeWidth="14" strokeDasharray={`${lostDash} ${circ}`} strokeDashoffset={-(openDash + wonDash)} transform="rotate(-90 50 50)" />
                <text x="50" y="54" textAnchor="middle" className="fill-slate-900 font-bold text-[15px]">
                  {totalCount}
                </text>
              </svg>
              <div className="text-xs space-y-1.5 text-slate-600">
                <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />{L('Abertas', 'Abiertas', 'Open')}: <strong>{pStats.openCount}</strong></div>
                <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />{L('Ganhas', 'Ganadas', 'Won')}: <strong>{pStats.wonCount}</strong></div>
                <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" />{L('Perdidas', 'Perdidas', 'Lost')}: <strong>{pStats.lostCount}</strong></div>
              </div>
            </div>
          </div>
        );
      }

      case 'opportunity_value':
        return (
          <div className="space-y-3 py-1">
            {pipelineSelector}
            <div className="space-y-2.5 text-xs pt-1">
              {[
                { label: L('Abertas', 'Abiertas', 'Open'), val: pStats.openVal, color: accent },
                { label: L('Ganhas', 'Ganadas', 'Won'), val: pStats.wonVal, color: '#10b981' },
                { label: L('Perdidas', 'Perdidas', 'Lost'), val: pStats.lostVal, color: '#94a3b8' },
              ].map((b) => {
                const widthPct = Math.min(100, Math.round((b.val / Math.max(pStats.axisMax, 1)) * 100));
                return (
                  <div key={b.label} className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-3 text-slate-600 truncate">{b.label}</span>
                    <div className="col-span-7 h-5 rounded bg-slate-100 overflow-hidden flex items-center">
                      <div
                        className="h-full rounded transition-all"
                        style={{ width: `${widthPct}%`, backgroundColor: b.color }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-semibold text-slate-800 font-mono text-[11px]">
                      ${b.val.toLocaleString()}
                    </span>
                  </div>
                );
              })}
              {/* Monetary X-Axis */}
              <div className="grid grid-cols-12 gap-2 pt-0.5">
                <div className="col-span-3" />
                <div className="col-span-7 flex justify-between text-[10px] font-mono text-slate-400 border-t border-slate-200 pt-1">
                  {axisTicks.map((tick) => (
                    <span key={tick}>{formatAxisTick(tick)}</span>
                  ))}
                </div>
                <div className="col-span-2" />
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">{t.totalRevenue}</span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                ${totalRevenue.toLocaleString()}
              </span>
            </div>
          </div>
        );

      case 'conversion_rate':
        return (
          <div className="space-y-2 py-1">
            {pipelineSelector}
            <div className="flex flex-col items-center justify-center py-2">
              <svg viewBox="0 0 120 72" className="w-36 h-20">
                <path d="M 16 62 A 44 44 0 0 1 104 62" fill="none" stroke="#e2e8f0" strokeWidth="12" strokeLinecap="round" />
                <path d="M 16 62 A 44 44 0 0 1 78 24" fill="none" stroke={accent} strokeWidth="12" strokeLinecap="round" />
                <text x="60" y="58" textAnchor="middle" className="fill-slate-900 font-bold text-[18px]">{pStats.convRate}</text>
              </svg>
              <div className="text-xs text-slate-500 mt-1">
                {L('Receita Ganha', 'Ingresos Ganados', 'Won Revenue')}:{' '}
                <strong className="text-slate-800 font-mono">${pStats.wonVal.toLocaleString()}</strong>
              </div>
            </div>
          </div>
        );

      case 'funnel':
        return (
          <div className="space-y-2.5 py-1">
            {pipelineSelector}
            <div className="overflow-x-auto">
              <div className="min-w-[520px] space-y-1.5">
                <div className="grid grid-cols-12 items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 border-b border-slate-100 pb-1">
                  <div className="col-span-2">{t.funnelColumns.stage}</div>
                  <div className="col-span-4">{t.funnelColumns.count}</div>
                  <div className="col-span-2 text-right">{t.funnelColumns.value}</div>
                  <div className="col-span-2 text-right">{t.funnelColumns.nextStepConversion}</div>
                  <div className="col-span-2 text-right">{t.funnelColumns.cumulative}</div>
                </div>
                {pStats.funnel.map((row) => (
                  <div key={row.stageIdx} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <div className="col-span-2 font-medium text-slate-700 truncate">
                      {stageNames[row.stageIdx]}
                    </div>
                    <div className="col-span-4">
                      <div className="h-6 rounded bg-slate-100 overflow-hidden flex items-center">
                        <div
                          className="h-full flex items-center px-2 text-white text-[11px] font-semibold whitespace-nowrap"
                          style={{ width: row.w, backgroundColor: accent }}
                        >
                          {row.count}
                        </div>
                      </div>
                    </div>
                    <div className="col-span-2 text-right font-mono text-slate-700">
                      ${row.val.toLocaleString()}
                    </div>
                    <div className="col-span-2 text-right font-mono text-[11px] text-emerald-700 font-semibold">
                      {row.next}
                    </div>
                    <div className="col-span-2 text-right font-mono text-[11px] text-slate-600">
                      {row.cum}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'stages_distribution':
        return (
          <div className="space-y-2 py-1">
            {pipelineSelector}
            <div className="flex items-center justify-around gap-3 py-2">
              <svg viewBox="0 0 100 100" className="w-24 h-24 shrink-0">
                <circle cx="50" cy="50" r="35" fill="none" stroke="#3b82f6" strokeWidth="14" strokeDasharray="85 220" transform="rotate(-90 50 50)" />
                <circle cx="50" cy="50" r="35" fill="none" stroke="#8b5cf6" strokeWidth="14" strokeDasharray="65 220" strokeDashoffset="-85" transform="rotate(-90 50 50)" />
                <circle cx="50" cy="50" r="35" fill="none" stroke="#10b981" strokeWidth="14" strokeDasharray="70 220" strokeDashoffset="-150" transform="rotate(-90 50 50)" />
              </svg>
              <div className="text-xs space-y-1 text-slate-600">
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-blue-500" />{L('Novo Lead', 'Nuevo Lead', 'New Lead')} (38%)</div>
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-violet-500" />{L('Qualificado', 'Calificado', 'Qualified')} (30%)</div>
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500" />{L('Proposta', 'Propuesta', 'Proposal')} (32%)</div>
              </div>
            </div>
          </div>
        );

      case 'tasks':
        return (
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {tasks.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">{L('Nenhuma tarefa ainda.', 'Sin tareas todavía.', 'No tasks yet.')}</div>
            ) : (
              tasks.slice(0, 6).map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => void handleToggleTask(tk)}
                  className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                      tk.status === 'completed'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {tk.status === 'completed' && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-medium truncate ${
                        tk.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {tk.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {tk.contactName || L('Sem responsável', 'Sin asignar', 'Unassigned')} - {tk.dueDate}
                    </div>
                  </div>
                </button>
              ))
            )}
            <button
              type="button"
              onClick={() => onNavigateSubPath('/tasks')}
              className="text-xs font-semibold hover:underline cursor-pointer pt-1"
              style={{ color: accent }}
            >
              {L('Ver todas as tarefas', 'Ver todas las tareas', 'View all tasks')}
            </button>
          </div>
        );

      case 'manual_actions':
        return (
          <div className="grid grid-cols-3 gap-2 py-4 text-center">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xl font-bold text-slate-900">2</div>
              <div className="text-[11px] text-slate-500">{L('Telefone', 'Teléfono', 'Phone')}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xl font-bold text-slate-900">4</div>
              <div className="text-[11px] text-slate-500">SMS</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xl font-bold text-slate-900">6</div>
              <div className="text-[11px] text-slate-500">Total</div>
            </div>
          </div>
        );

      case 'lead_source_report':
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left py-1.5 font-medium">{L('Origem', 'Fuente', 'Source')}</th>
                  <th className="text-right py-1.5 font-medium">Total</th>
                  <th className="text-right py-1.5 font-medium">{L('Ganhas', 'Ganadas', 'Won')}</th>
                  <th className="text-right py-1.5 font-medium">{L('Conv. %', 'Conv. %', 'Win %')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.leadSources.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-400">{L('Sem leads', 'Sin leads', 'No leads')}</td>
                  </tr>
                ) : (
                  metrics.leadSources.map((ls) => (
                    <tr key={ls.source}>
                      <td className="py-1.5 font-medium text-slate-800">{ls.source}</td>
                      <td className="py-1.5 text-right">{ls.total}</td>
                      <td className="py-1.5 text-right text-emerald-600">{ls.won}</td>
                      <td className="py-1.5 text-right font-mono">{ls.winRate}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        );

      case 'google_analytics_count':
        return (
          <div className="grid grid-cols-2 gap-3 py-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">{L('Visualizações', 'Vistas Totales', 'Total Views')}</div>
              <div className="text-xl font-bold text-slate-900">12,480</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">{L('Sessões', 'Sesiones', 'Sessions')}</div>
              <div className="text-xl font-bold text-slate-900">8,914</div>
            </div>
          </div>
        );

      case 'google_analytics_chart':
        return (
          <div className="py-2">
            <svg viewBox="0 0 360 95" className="w-full h-24">
              <polyline
                fill="none"
                stroke={accent}
                strokeWidth="2.5"
                points="10,78 65,64 120,69 175,45 230,52 285,26 345,18"
              />
              <polyline
                fill="none"
                stroke="#94a3b8"
                strokeWidth="1.8"
                strokeDasharray="4 4"
                points="10,82 65,72 120,76 175,60 230,66 285,48 345,38"
              />
            </svg>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>W1</span><span>W2</span><span>W3</span><span>W4</span>
            </div>
          </div>
        );

      case 'google_business_profile':
        return (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs py-1">
            {[
              [L('Visualizações totais', 'Vistas totales', 'Total Views'), '4,210'],
              [L('Visualizações na busca', 'Vistas en búsqueda', 'Search Views'), '2,890'],
              [L('Visualizações no Maps', 'Vistas en Maps', 'Maps Views'), '1,320'],
              [L('Visitas ao site', 'Visitas al sitio', 'Website Visits'), '318'],
              [L('Rotas solicitadas', 'Solicitudes de ruta', 'Direction Req'), '94'],
              [L('Chamadas', 'Llamadas', 'Calls'), '47'],
              [L('Conversas', 'Conversaciones', 'Conversations'), '19'],
            ].map(([label, val]) => (
              <div key={label} className="flex justify-between border-b border-slate-100 pb-1">
                <span className="text-slate-500">{label}</span>
                <span className="font-semibold text-slate-900">{val}</span>
              </div>
            ))}
          </div>
        );

      case 'meta_ads_report':
        return (
          <div className="grid grid-cols-2 gap-2 py-2 text-xs">
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">{L('Investimento', 'Gasto', 'Spend')}</div><div className="font-bold text-slate-900">$1,240</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">CTR</div><div className="font-bold text-slate-900">2.84%</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">CPL</div><div className="font-bold text-slate-900">$14.20</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">ROAS</div><div className="font-bold text-emerald-700">4.1x</div></div>
          </div>
        );

      case 'google_ads_report':
        return (
          <div className="grid grid-cols-2 gap-2 py-2 text-xs">
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">{L('Investimento', 'Gasto', 'Spend')}</div><div className="font-bold text-slate-900">$980</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">{L('Cliques', 'Clics', 'Clicks')}</div><div className="font-bold text-slate-900">612</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">{L('CPC médio', 'CPC promedio', 'Avg CPC')}</div><div className="font-bold text-slate-900">$1.60</div></div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200"><div className="text-slate-500">{L('Conversões', 'Conversiones', 'Conversions')}</div><div className="font-bold text-emerald-700">39</div></div>
          </div>
        );

      case 'email_health_sales_efficiency':
        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
            {[
              { label: L('Entregabilidade', 'Entregabilidad', 'Deliverability'), val: '98.4%', hint: L('Domínio saudável', 'Dominio saludable', 'Healthy domain') },
              { label: L('Taxa de abertura', 'Tasa de apertura', 'Open Rate'), val: '39.2%', hint: L('+4,1% vs período anterior', '+4.1% vs período anterior', '+4.1% vs last period') },
              { label: L('Tempo médio de resposta', 'Tiempo medio de respuesta', 'Avg Response Time'), val: '4m 18s', hint: L('SLA de lead < 5 min', 'SLA de lead < 5 min', 'Lead SLA < 5 min') },
              { label: L('Velocidade de vendas', 'Velocidad de ventas', 'Sales Velocity'), val: L('11,4 dias', '11.4 días', '11.4 days'), hint: L('Novo lead até fechamento', 'Nuevo lead a ganado', 'New lead to closed won') },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{item.val}</div>
                <div className="text-[11px] text-emerald-600">{item.hint}</div>
              </div>
            ))}
          </div>
        );

      default:
        return (
          <div className="py-4">
            <div className="text-2xl font-bold text-slate-900">
              {typeof w.config?.value === 'number'
                ? w.config.unit === 'currency'
                  ? `$${w.config.value.toLocaleString()}`
                  : w.config.unit === 'percent'
                    ? `${w.config.value}%`
                    : w.config.value
                : metrics.totalContacts}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {String(w.config?.description || w.config?.content || w.config?.formula || w.category)}
            </div>
          </div>
        );
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs font-mono text-slate-500">{tc.loading}</div>
    );
  }

  return (
    <div className={`min-h-[calc(100vh-8rem)] -m-4 sm:-m-6 p-4 sm:p-6 ${activeTheme.canvasClass}`}>
      {toast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Toolbar — GoHighLevel v2 exact layout */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Dashboard Dropdown */}
            <div className="relative">
              {editMode && activeDashboard ? (
                <div className="flex items-center gap-2">
                  <input
                    value={activeDashboard.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setDashboards((prev) =>
                        prev.map((d) => (d.id === activeDashboard.id ? { ...d, name: nextName } : d))
                      );
                    }}
                    onBlur={() => void persistDashboard(activeDashboard.id, { name: activeDashboard.name })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 w-52"
                  />
                  {savedBadge && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                      {t.savedBadge}
                    </span>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDropdown((p) => !p)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 cursor-pointer"
                >
                  <span>{activeDashboard?.name ?? 'Dashboard'}</span>
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                </button>
              )}
              {showDropdown && !editMode && (
                <div className="absolute left-0 mt-1 w-60 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-30">
                  {dashboards.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setActiveDashboardId(d.id);
                        setShowDropdown(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                        d.id === activeDashboard?.id ? 'font-semibold text-blue-600' : 'text-slate-700'
                      }`}
                    >
                      <span className="truncate">{d.name}</span>
                      {d.isDefault && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {L('Padrão', 'Predeterminado', 'Default')}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              {t.newBtn}
            </button>
          </div>

          {!editMode && (
            <button
              type="button"
              onClick={() => setShowQuickFilters((p) => !p)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                showQuickFilters
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>{t.quickFilters}</span>
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {editMode ? (
            <>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t.undo}</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>{t.redo}</span>
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowHistoryPopover((p) => !p)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{t.versionHistory}</span>
                </button>
                {showHistoryPopover && activeDashboard && (
                  <div className="absolute right-0 mt-1 w-64 rounded-xl border border-slate-200 bg-white shadow-lg p-3 z-30">
                    <div className="text-xs font-semibold text-slate-900 mb-2">{t.versionHistory}</div>
                    <div className="max-h-48 overflow-y-auto space-y-1.5">
                      {[...activeDashboard.history].reverse().map((h) => (
                        <div key={h.version} className="text-[11px] flex justify-between text-slate-600 border-b border-slate-100 pb-1">
                          <span>v{h.version} ({h.widgetCount} widgets)</span>
                          <span className="text-slate-400">{h.savedAt.slice(11, 16)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                {t.backToView}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setRefreshing(true);
                  void loadDashboardData();
                }}
                title={t.refresh}
                aria-label={t.refresh}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => setShowStickyComposer((p) => !p)}
                title={t.addStickyNote}
                aria-label={t.addStickyNote}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-amber-500 cursor-pointer"
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Date range"
                  value={activeDashboard?.dateRange ?? 'last_30_days'}
                  onChange={(e) => {
                    if (!activeDashboard) return;
                    void persistDashboard(activeDashboard.id, { dateRange: e.target.value });
                  }}
                  className="text-xs text-slate-700 bg-transparent outline-none cursor-pointer"
                >
                  {DATE_RANGE_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {t.dateRangeOptions[key] ?? key}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleOpenSummary()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.summaryBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditMode(true);
                  setShowMoreMenu(false);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t.editBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => showToast(t.reportSentToast)}
                title={t.sendReport}
                aria-label={t.sendReport}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((p) => !p)}
                  aria-label="More options"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {showMoreMenu && (
                  <div className="absolute right-0 mt-1 w-48 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameDashName(activeDashboard?.name ?? '');
                        setShowRenameModal(true);
                        setShowMoreMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t.renameDashboard}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCloneDashboard()}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> {t.cloneDashboard}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleClearExamples()}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-amber-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t.clearExamples}
                    </button>
                    {dashboards.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowDeleteModal(true);
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> {t.deleteDashboard}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Quick Filters */}
      {showQuickFilters && activeDashboard && !editMode && (
        <div className="mb-4 p-3 rounded-xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          {(['pipeline', 'assignedTo', 'tag', 'source'] as const).map((field) => (
            <label key={field} className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 capitalize">{field}</span>
              <select
                value={activeDashboard.quickFilters[field]}
                onChange={(e) =>
                  void persistDashboard(activeDashboard.id, {
                    quickFilters: { [field]: e.target.value },
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
              >
                <option value="all">
                  {field === 'pipeline'
                    ? t.allPipelines
                    : field === 'assignedTo'
                      ? t.allUsers
                      : field === 'tag'
                        ? t.allTags
                        : t.allSources}
                </option>
                {field === 'pipeline' && <option value="sales">{L('Pipeline de Vendas', 'Pipeline de Ventas', 'Sales Pipeline')}</option>}
                {field === 'source' && (
                  <>
                    <option value="Website Form">{L('Formulário do Site', 'Formulario Web', 'Website Form')}</option>
                    <option value="Instagram Ads">Instagram Ads</option>
                    <option value="Google Ads">Google Ads</option>
                  </>
                )}
                {field === 'tag' && (
                  <>
                    <option value="hot-lead">hot-lead</option>
                    <option value="qualified">qualified</option>
                  </>
                )}
              </select>
            </label>
          ))}
        </div>
      )}

      {/* Sticky Note Composer */}
      {showStickyComposer && (
        <div className="mb-4 p-3 rounded-xl border border-amber-200 bg-amber-50 flex flex-col sm:flex-row gap-2">
          <input
            value={stickyText}
            onChange={(e) => setStickyText(e.target.value)}
            placeholder={t.stickyPlaceholder}
            className="flex-1 px-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs"
          />
          <select
            value={stickyColor}
            onChange={(e) => setStickyColor(e.target.value as DashboardStickyNote['color'])}
            className="px-2 py-1.5 rounded-lg border border-amber-200 bg-white text-xs"
          >
            <option value="amber">{L('Âmbar', 'Ámbar', 'Amber')}</option>
            <option value="sky">{L('Azul', 'Azul', 'Sky')}</option>
            <option value="emerald">{L('Esmeralda', 'Esmeralda', 'Emerald')}</option>
            <option value="violet">{L('Violeta', 'Violeta', 'Violet')}</option>
          </select>
          <button
            type="button"
            onClick={handleAddStickyNote}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            {tc.save}
          </button>
        </div>
      )}

      {/* Active Sticky Notes (Create / Edit / Delete) */}
      {activeDashboard && activeDashboard.stickyNotes.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {activeDashboard.stickyNotes.map((sn) => {
            const colorMap: Record<DashboardStickyNote['color'], string> = {
              amber: 'bg-amber-50 border-amber-200 text-amber-900',
              sky: 'bg-sky-50 border-sky-200 text-sky-900',
              emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
              violet: 'bg-violet-50 border-violet-200 text-violet-900',
            };
            const isEditing = editingStickyId === sn.id;
            return (
              <div
                key={sn.id}
                className={`p-3 rounded-xl border text-xs flex flex-col gap-2 ${colorMap[sn.color]}`}
              >
                {isEditing ? (
                  <>
                    <input
                      value={editingStickyText}
                      onChange={(e) => setEditingStickyText(e.target.value)}
                      placeholder={t.editStickyPlaceholder}
                      className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-xs"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingStickyId(null)}
                        className="px-2 py-0.5 rounded text-[11px] bg-white/80 hover:bg-white cursor-pointer"
                      >
                        {tc.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveStickyEdit(sn.id)}
                        className="px-2 py-0.5 rounded text-[11px] bg-slate-900 text-white cursor-pointer"
                      >
                        {tc.save}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p className="leading-relaxed flex-1">{sn.text}</p>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStickyId(sn.id);
                          setEditingStickyText(sn.text);
                        }}
                        aria-label={tc.edit}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSticky(sn.id)}
                        aria-label={tc.delete}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Main Content Area: Optional Editor Sidebar + Widget Grid */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {editMode && (
          <aside className="w-full lg:w-[330px] shrink-0 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setEditTab('widget')}
                className={`py-2.5 flex items-center justify-center gap-1.5 cursor-pointer ${
                  editTab === 'widget'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/40'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> {t.editorTabs.widget}
              </button>
              <button
                type="button"
                onClick={() => setEditTab('themes')}
                className={`py-2.5 flex items-center justify-center gap-1.5 cursor-pointer ${
                  editTab === 'themes'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/40'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Palette className="w-3.5 h-3.5" /> {t.editorTabs.themes}
              </button>
            </div>

            {editTab === 'themes' ? (
              <div className="p-3 space-y-2.5">
                {DASHBOARD_THEMES.map((th) => {
                  const selected = activeDashboard?.theme === th.key;
                  return (
                    <button
                      key={th.key}
                      type="button"
                      onClick={() => {
                        if (!activeDashboard) return;
                        void persistDashboard(activeDashboard.id, { theme: th.key });
                      }}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                        selected ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{t.themes[th.key]}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{th.accentHex}</div>
                      </div>
                      <span
                        className="w-6 h-6 rounded-full border border-white shadow"
                        style={{ backgroundColor: th.accentHex }}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 space-y-3">
                {/* Sub-tabs */}
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium">
                  {(['builtIn', 'customMetrics', 'elements'] as const).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setWidgetSubTab(sub)}
                      className={`py-1 rounded-md cursor-pointer ${
                        widgetSubTab === sub ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t.editorTabs[sub]}
                    </button>
                  ))}
                </div>

                {widgetSubTab === 'builtIn' && (
                  <>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          value={widgetSearch}
                          onChange={(e) => setWidgetSearch(e.target.value)}
                          placeholder={t.searchWidgetsPlaceholder}
                          className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setCatalogView((v) => (v === 'grid' ? 'list' : 'grid'))}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        {catalogView === 'grid' ? <List className="w-3.5 h-3.5" /> : <Grid className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500 font-medium">
                      {t.catalogCountTemplate.replace('{count}', String(catalogTotal))}
                    </div>

                    {/* Recommended (4) */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                        {t.recommendedTitle}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {recommendedCatalog.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleAddWidgetFromCatalog(item)}
                            className="p-2 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-left cursor-pointer"
                          >
                            <div className="text-[11px] font-semibold text-slate-800 truncate">{item.title}</div>
                            <div className="text-[10px] text-slate-400 truncate">{item.description}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 15 Category Filter Pills */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                        {t.browseByCategory}
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pb-1">
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('all')}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                            selectedCategory === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {tc.all} ({catalogTotal})
                        </button>
                        {DASHBOARD_WIDGET_CATEGORIES.map((cat) => (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => setSelectedCategory(cat.key)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium cursor-pointer ${
                              selectedCategory === cat.key
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {t.categories[cat.key]} ({cat.count})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Catalog Items */}
                    <div
                      className={`max-h-72 overflow-y-auto pr-1 ${
                        catalogView === 'grid' ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'
                      }`}
                    >
                      {filteredCatalog.slice(0, 60).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddWidgetFromCatalog(item)}
                          className="p-2 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 text-left cursor-pointer"
                        >
                          <div className="text-[11px] font-medium text-slate-800 truncate">{item.title}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {t.categories[item.category]} - {item.chartType}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {widgetSubTab === 'customMetrics' && (
                  <div className="space-y-2.5 text-xs">
                    <input
                      value={cmName}
                      onChange={(e) => setCmName(e.target.value)}
                      placeholder={t.customMetricName}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      value={cmFormula}
                      onChange={(e) => setCmFormula(e.target.value)}
                      placeholder={t.customMetricFormula}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-[11px]"
                    />
                    <select
                      value={cmUnit}
                      onChange={(e) => setCmUnit(e.target.value as 'number' | 'currency' | 'percent')}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="currency">{L('Moeda ($)', 'Moneda ($)', 'Currency ($)')}</option>
                      <option value="percent">{L('Percentual (%)', 'Porcentaje (%)', 'Percent (%)')}</option>
                      <option value="number">{L('Número (#)', 'Número (#)', 'Number (#)')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomMetric}
                      className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      {t.addCustomMetric}
                    </button>
                  </div>
                )}

                {widgetSubTab === 'elements' && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {(['title', 'text', 'image', 'embed'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => handleAddElement(kind)}
                        className="p-3 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 font-medium capitalize text-slate-700 cursor-pointer"
                      >
                        + {kind}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* 14-widget + custom grid */}
        <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(activeDashboard?.widgets ?? []).map((w, idx) => {
            const widgetLabel =
              w.widgetKey in t.widgets
                ? t.widgets[w.widgetKey as keyof typeof t.widgets]
                : w.title;
            const isOppWidget = OPPORTUNITY_WIDGET_KEYS.has(w.widgetKey);
            const rawPipe = String(w.config?.pipeline ?? 'all');
            const selectedPipe: PipelineFilterKey =
              rawPipe === 'sales' || rawPipe === 'marketing' ? rawPipe : 'all';
            const spanClass =
              w.colSpan === 3
                ? 'md:col-span-2 xl:col-span-3'
                : w.colSpan === 2
                  ? 'md:col-span-2 xl:col-span-2'
                  : '';
            return (
              <div
                key={w.id}
                className={`relative rounded-xl border p-4 shadow-xs ${activeTheme.cardClass} ${spanClass}`}
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-800 truncate">{widgetLabel}</h3>
                    {isOppWidget && (
                      <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                        {t.statusChangeSubtitle}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!editMode && isOppWidget && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenFilterWidgetId((prev) => (prev === w.id ? null : w.id))
                        }
                        title={t.cardFilterTitle}
                        aria-label={t.cardFilterTitle}
                        className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {editMode && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleMoveWidget(idx, -1)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          title={L('Mover para cima', 'Mover arriba', 'Move up')}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveWidget(idx, 1)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          title={L('Mover para baixo', 'Mover abajo', 'Move down')}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateWidget(w)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          title={t.duplicateWidget}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveWidget(w.id)}
                          className="p-1 rounded hover:bg-red-50 text-red-500 cursor-pointer"
                          title={t.removeWidget}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {!editMode && isOppWidget && openFilterWidgetId === w.id && (
                  <div className="mb-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700">{t.cardFilterTitle}</span>
                      <button
                        type="button"
                        onClick={() => setOpenFilterWidgetId(null)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <select
                      value={selectedPipe}
                      onChange={(e) => {
                        handleWidgetPipelineChange(w.id, e.target.value as PipelineFilterKey);
                        setOpenFilterWidgetId(null);
                      }}
                      className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-slate-700"
                    >
                      <option value="all">{t.allPipelines}</option>
                      <option value="sales">{t.salesPipeline}</option>
                      <option value="marketing">{t.marketingPipeline}</option>
                    </select>
                  </div>
                )}
                {renderWidgetBody(w)}
              </div>
            );
          })}
        </div>
      </div>

      {/* New Dashboard Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateDashboard(e)}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t.newBtn} Dashboard</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              autoFocus
              value={newDashName}
              onChange={(e) => setNewDashName(e.target.value)}
              placeholder={L('Visão Executiva de Vendas', 'Vista Ejecutiva de Ventas', 'Executive Sales Overview')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {tc.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                {tc.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Dashboard Modal */}
      {showRenameModal && activeDashboard && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleRenameDashboard(e)}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t.renameDashboard}</h3>
              <button type="button" onClick={() => setShowRenameModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              autoFocus
              value={renameDashName}
              onChange={(e) => setRenameDashName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {tc.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                {tc.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Dashboard Confirmation Modal */}
      {showDeleteModal && activeDashboard && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t.deleteConfirmTitle}</h3>
              <button type="button" onClick={() => setShowDeleteModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t.deleteConfirmBody} (<strong>{activeDashboard.name}</strong>)
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {tc.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteDashboard()}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                {tc.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Executive Summary Modal */}
      {summaryOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-violet-600" />
                <span>{t.summaryModalTitle}</span>
              </div>
              <button type="button" onClick={() => setSummaryOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-lg bg-violet-50 border border-violet-200 text-xs leading-relaxed text-slate-800">
              {summaryLoading ? tc.loading : summaryText}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                {t.summaryModalClose}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Collapsible Trial / Welcome Onboarding Card */}
      {trialCardVisible && !editMode && (
        <div className="fixed bottom-4 right-4 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium truncate">{t.trialCardBadge}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTrialCardOpen((p) => !p)}
                className="p-0.5 hover:bg-slate-800 rounded cursor-pointer"
              >
                {trialCardOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setTrialCardVisible(false)}
                className="p-0.5 hover:bg-slate-800 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {trialCardOpen && (
            <div className="p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900 leading-snug">
                {t.trialCardTitle}
              </p>
              <button
                type="button"
                onClick={() => onNavigateSubPath('/launchpad')}
                className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>{t.trialCardCta}</span>
              </button>
              <div className="text-[11px] text-slate-500 text-center">{t.trialCardFooter}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
