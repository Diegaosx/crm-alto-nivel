import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AutomationTopTab,
  CrmAutomationOverview,
  CrmGlobalWorkflowSettings,
  CrmWorkflow,
  CrmWorkflowFolder,
  Locale,
  WORKFLOW_LIST_TABS,
  WORKFLOW_RECIPES,
  WorkflowBuilderTab,
  WorkflowListTab,
  getCrmS08Translations,
} from '@kore-base/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileJson,
  Folder,
  FolderPlus,
  LayoutGrid,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { WorkflowCanvasBuilder } from './WorkflowCanvasBuilder';

interface AutomationModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function resolveTab(subPath: string): AutomationTopTab {
  if (subPath.startsWith('/automation/overview')) return 'overview';
  if (subPath.startsWith('/automation/workflows/settings')) return 'settings';
  return 'workflows';
}

export const AutomationModuleView: React.FC<AutomationModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
}) => {
  const t = useMemo(() => getCrmS08Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [activeTab, setActiveTab] = useState<AutomationTopTab>(() => resolveTab(activeSubPath));
  const [listTab, setListTab] = useState<WorkflowListTab>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [workflows, setWorkflows] = useState<CrmWorkflow[]>([]);
  const [folders, setFolders] = useState<CrmWorkflowFolder[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openWorkflow, setOpenWorkflow] = useState<{
    wf: CrmWorkflow;
    tab: WorkflowBuilderTab;
  } | null>(null);

  const [createModal, setCreateModal] = useState<'scratch' | 'recipe' | 'json' | null>(null);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newFolderId, setNewFolderId] = useState<string>('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(WORKFLOW_RECIPES[0]?.id || '');
  const [jsonInput, setJsonInput] = useState('');

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const [overviewRange, setOverviewRange] = useState<'7d' | '30d'>('7d');
  const [overview, setOverview] = useState<CrmAutomationOverview | null>(null);

  const [globalSettings, setGlobalSettings] = useState<CrmGlobalWorkflowSettings | null>(null);
  const [newAlertEmail, setNewAlertEmail] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/automation`;
  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const showToast = (kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    setActiveTab(resolveTab(activeSubPath));
    setOpenWorkflow(null);
  }, [activeSubPath]);

  const loadWorkflows = useCallback(async () => {
    const params = new URLSearchParams();
    if (listTab !== 'all') params.set('tab', listTab);
    if (selectedFolderId !== 'all') params.set('folderId', selectedFolderId);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    const res = await apiFetch(`${apiBase}/workflows${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      workflows: CrmWorkflow[];
      folders: CrmWorkflowFolder[];
    };
    setWorkflows(data.workflows || []);
    setFolders(data.folders || []);
  }, [apiBase, listTab, search, selectedFolderId, token]);

  const loadOverview = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/overview?range=${overviewRange}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { overview: CrmAutomationOverview };
    setOverview(data.overview);
  }, [apiBase, overviewRange, token]);

  const loadGlobalSettings = useCallback(async () => {
    const res = await apiFetch(`${apiBase}/settings`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { settings: CrmGlobalWorkflowSettings };
    setGlobalSettings(data.settings);
  }, [apiBase, token]);

  useEffect(() => {
    if (activeTab === 'workflows') void loadWorkflows();
    if (activeTab === 'overview') void loadOverview();
    if (activeTab === 'settings') void loadGlobalSettings();
  }, [activeTab, loadGlobalSettings, loadOverview, loadWorkflows]);

  const handleCreateWorkflow = async () => {
    if (!newName.trim() && createModal !== 'recipe') {
      showToast('error', L('O nome do workflow é obrigatório.', 'El nombre del flujo es obligatorio.', 'Workflow name is required.'));
      return;
    }
    let body: Record<string, unknown> = {
      name: newName.trim(),
      description: newDescription.trim(),
      folderId: newFolderId || null,
    };
    if (createModal === 'recipe') {
      const rcp = WORKFLOW_RECIPES.find((r) => r.id === selectedRecipeId);
      body = {
        name: newName.trim() || rcp?.name || 'Recipe Workflow',
        description: newDescription.trim() || rcp?.description || '',
        folderId: newFolderId || null,
        recipeId: selectedRecipeId,
      };
    } else if (createModal === 'json') {
      try {
        const parsed = JSON.parse(jsonInput) as Record<string, unknown>;
        body = {
          name: newName.trim() || String(parsed.name || 'Imported Workflow'),
          description: newDescription.trim() || String(parsed.description || ''),
          folderId: newFolderId || null,
          triggers: Array.isArray(parsed.triggers) ? parsed.triggers : [],
          nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
        };
      } catch {
        showToast('error', L('Formato JSON inválido.', 'Formato JSON inválido.', 'Invalid JSON format.'));
        return;
      }
    }

    const res = await apiFetch(`${apiBase}/workflows`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { workflow?: CrmWorkflow; error?: string };
    if (!res.ok || !data.workflow) {
      showToast('error', data.error || L('Falha ao criar workflow.', 'Error al crear flujo.', 'Failed to create workflow'));
      return;
    }
    setCreateModal(null);
    setNewName('');
    setNewDescription('');
    setJsonInput('');
    await loadWorkflows();
    setOpenWorkflow({ wf: data.workflow, tab: 'builder' });
  };

  const handleBulkAction = async (
    action: 'publish' | 'draft' | 'move_folder' | 'delete',
    folderId?: string
  ) => {
    if (selectedIds.length === 0) return;
    const res = await apiFetch(`${apiBase}/workflows/bulk`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ workflowIds: selectedIds, action, folderId: folderId || null }),
    });
    if (res.ok) {
      setSelectedIds([]);
      setConfirmDeleteKey(null);
      await loadWorkflows();
      showToast('ok', L('Ação em massa concluída.', 'Acción masiva completada.', 'Bulk action completed.'));
    }
  };

  const handleCreateFolder = async () => {
    if (!folderNameInput.trim()) return;
    const res = await apiFetch(`${apiBase}/folders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: folderNameInput.trim() }),
    });
    if (res.ok) {
      setFolderModalOpen(false);
      setFolderNameInput('');
      await loadWorkflows();
      showToast('ok', L('Pasta criada.', 'Carpeta creada.', 'Folder created.'));
    }
  };

  const handleRenameFolder = async (folderId: string) => {
    const clean = editingFolderName.trim();
    if (!clean) return;
    const res = await apiFetch(`${apiBase}/folders/${encodeURIComponent(folderId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ name: clean }),
    });
    if (res.ok) {
      setEditingFolderId(null);
      setEditingFolderName('');
      await loadWorkflows();
      showToast('ok', L('Pasta renomeada.', 'Carpeta renombrada.', 'Folder renamed.'));
    } else {
      showToast('error', L('Falha ao renomear pasta.', 'Error al renombrar carpeta.', 'Failed to rename folder.'));
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    const res = await apiFetch(`${apiBase}/folders/${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      if (selectedFolderId === folderId) setSelectedFolderId('all');
      setConfirmDeleteKey(null);
      await loadWorkflows();
      showToast('ok', L('Pasta excluída.', 'Carpeta eliminada.', 'Folder deleted.'));
    } else {
      showToast('error', L('Falha ao excluir pasta.', 'Error al eliminar carpeta.', 'Failed to delete folder.'));
    }
  };

  const handleCloneWorkflow = async (id: string) => {
    const res = await apiFetch(`${apiBase}/workflows/${encodeURIComponent(id)}/clone`, {
      method: 'POST',
      headers,
    });
    if (res.ok) {
      await loadWorkflows();
      showToast('ok', L('Workflow duplicado.', 'Flujo duplicado.', 'Workflow cloned.'));
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    const res = await apiFetch(`${apiBase}/workflows/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      await loadWorkflows();
      showToast('ok', L('Workflow excluído.', 'Flujo eliminado.', 'Workflow deleted.'));
    }
  };

  const handleSaveGlobalSettings = async () => {
    if (!globalSettings) return;
    const res = await apiFetch(`${apiBase}/settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(globalSettings),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings: CrmGlobalWorkflowSettings };
      setGlobalSettings(data.settings);
      showToast('ok', t.globalSettings.savedMsg);
    }
  };

  const openWorkflowById = async (workflowId: string, tab: WorkflowBuilderTab) => {
    const res = await apiFetch(`${apiBase}/workflows/${encodeURIComponent(workflowId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { workflow: CrmWorkflow };
    setActiveTab('workflows');
    setOpenWorkflow({ wf: data.workflow, tab });
  };

  const allSelected =
    workflows.length > 0 && workflows.every((wf) => selectedIds.includes(wf.id));

  if (openWorkflow) {
    return (
      <WorkflowCanvasBuilder
        token={token}
        locationId={locationId}
        locale={locale}
        workflow={openWorkflow.wf}
        initialTab={openWorkflow.tab}
        onBack={() => {
          setOpenWorkflow(null);
          void loadWorkflows();
        }}
        onUpdated={(wf) => {
          setOpenWorkflow((prev) => (prev ? { ...prev, wf } : null));
          setWorkflows((prev) => prev.map((x) => (x.id === wf.id ? wf : x)));
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg shadow-lg text-xs font-semibold ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          {toast.text}
        </div>
      )}

      {/* TAB 1: WORKFLOWS LIST VIEW */}
      {activeTab === 'workflows' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 flex-wrap">
              {WORKFLOW_LIST_TABS.map((lt) => (
                <button
                  key={lt}
                  type="button"
                  onClick={() => setListTab(lt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    listTab === lt
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  {t.listTabs[lt]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setFolderModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {t.list.createFolderBtn}
              </button>
              <button
                type="button"
                onClick={() => setCreateModal('recipe')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {t.list.selectRecipe}
              </button>
              <button
                type="button"
                onClick={() => setCreateModal('json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                {t.list.importJson}
              </button>
              <button
                type="button"
                onClick={() => setCreateModal('scratch')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.list.createBtn.replace(/^\+\s*/, '')}
              </button>
            </div>
          </div>

          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                  selectedFolderId === 'all'
                    ? 'bg-slate-800 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.list.allFolders}
              </button>
              {folders.map((folder) => {
                const isEditing = editingFolderId === folder.id;
                const isConfirming = confirmDeleteKey === `folder:${folder.id}`;
                return (
                  <div
                    key={folder.id}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      selectedFolderId === folder.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {isEditing ? (
                      <>
                        <input
                          type="text"
                          value={editingFolderName}
                          onChange={(e) => setEditingFolderName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleRenameFolder(folder.id);
                            if (e.key === 'Escape') setEditingFolderId(null);
                          }}
                          className="w-24 px-1.5 py-0.5 rounded bg-white text-slate-900 border border-slate-300 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRenameFolder(folder.id)}
                          className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                          title={t.common.save}
                        >
                          <Save className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolderId(null)}
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                          title={t.common.cancel}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(folder.id)}
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Folder className="w-3 h-3" />
                          {folder.name} ({folder.workflowCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderId(folder.id);
                            setEditingFolderName(folder.name);
                          }}
                          className="opacity-70 hover:opacity-100 cursor-pointer ml-0.5"
                          title={L('Renomear', 'Renombrar', 'Rename')}
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFolder(folder.id)}
                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`folder:${folder.id}`)}
                            className="opacity-70 hover:text-rose-500 cursor-pointer"
                            title={t.common.delete}
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.list.searchPlaceholder}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="px-4 py-2 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-blue-800">
                {selectedIds.length} {L('selecionado(s):', 'seleccionado(s):', 'selected:')}
              </span>
              <button
                type="button"
                onClick={() => void handleBulkAction('publish')}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
              >
                {t.list.publishBtn}
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('draft')}
                className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                {t.list.draftBtn}
              </button>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    void handleBulkAction('move_folder', e.target.value);
                    e.target.value = '';
                  }
                }}
                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
              >
                <option value="">{t.list.moveFolder}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              {confirmDeleteKey === 'bulk:workflows' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleBulkAction('delete')}
                    className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    {L('Confirmar exclusão', 'Confirmar eliminación', 'Confirm delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteKey(null)}
                    className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteKey('bulk:workflows')}
                  className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  {t.list.deleteBtn}
                </button>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? workflows.map((w) => w.id) : [])
                      }
                    />
                  </th>
                  <th className="px-4 py-2.5">{t.common.name}</th>
                  <th className="px-4 py-2.5">{t.list.statusCol}</th>
                  <th className="px-4 py-2.5 text-right">{t.list.enrolledCol}</th>
                  <th className="px-4 py-2.5 text-right">{t.list.errorsCol}</th>
                  <th className="px-4 py-2.5">{t.list.updatedCol}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workflows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      {t.list.empty}
                    </td>
                  </tr>
                ) : (
                  workflows.map((wf) => (
                    <tr key={wf.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(wf.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, wf.id]
                                : prev.filter((id) => id !== wf.id)
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setOpenWorkflow({ wf, tab: 'builder' })}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-blue-600 flex items-center gap-1.5">
                            {wf.name}
                            {wf.hasErrors && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                <AlertTriangle className="w-3 h-3" />
                                {L('Revisar', 'Revisar', 'Review')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {wf.triggers.map((trg) => trg.label).join(' · ') || wf.description}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            wf.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {wf.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700">
                        {wf.enrolledCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        <span className={wf.errorCount > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                          {wf.errorCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {wf.updatedAt.slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => setOpenWorkflow({ wf, tab: 'builder' })}
                          className="px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {t.list.openBuilder}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCloneWorkflow(wf.id)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title={t.list.clone}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteKey === `wf:${wf.id}` ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteWorkflow(wf.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-600 text-[10px] font-semibold cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`wf:${wf.id}`)}
                            className="p-1 rounded border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                            title={t.common.delete}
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
        </div>
      )}

      {/* TAB 2: OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="flex items-center justify-end gap-1.5">
            {(['7d', '30d'] as const).map((rng) => (
              <button
                key={rng}
                type="button"
                onClick={() => setOverviewRange(rng)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  overviewRange === rng
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                {rng === '7d' ? t.overview.range7d : t.overview.range30d}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: t.overview.publishedKpi, value: overview.totalPublished, tone: 'text-emerald-700' },
              { label: t.overview.enrolledKpi, value: overview.contactsEnrolled, tone: 'text-blue-700' },
              { label: t.overview.executedKpi, value: overview.actionsExecuted, tone: 'text-slate-900' },
              { label: t.overview.errorsKpi, value: overview.workflowErrors, tone: 'text-rose-600' },
              {
                label: t.overview.timeSavedKpi,
                value: `${(overview.timeSavedMinutes / 60).toFixed(1)}h`,
                tone: 'text-indigo-700',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
              >
                <div className="text-[11px] font-semibold text-slate-500">{kpi.label}</div>
                <div className={`text-2xl font-bold mt-1 font-mono ${kpi.tone}`}>{kpi.value}</div>
              </div>
            ))}
          </div>

          {/* Daily Queue Execution SVG Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-4">
              {t.overview.dailyChartTitle}
            </h3>
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 700 180"
                className="w-full h-44"
                role="img"
                aria-label={t.overview.dailyChartTitle}
              >
                {(() => {
                  const maxVal = Math.max(
                    1,
                    ...overview.dailyVolume.map((d) => d.executions)
                  );
                  const step = 660 / Math.max(1, overview.dailyVolume.length);
                  return overview.dailyVolume.map((d, i) => {
                    const barH = Math.round((d.executions / maxVal) * 120);
                    const errH = Math.round((d.errors / maxVal) * 120);
                    const x = 20 + i * step + 2;
                    const w = Math.max(4, step - 6);
                    return (
                      <g key={d.date}>
                        <rect
                          x={x}
                          y={145 - barH}
                          width={w}
                          height={barH}
                          rx={3}
                          fill="#2563eb"
                          opacity={0.85}
                        />
                        {errH > 0 && (
                          <rect
                            x={x}
                            y={145 - errH}
                            width={w}
                            height={errH}
                            rx={2}
                            fill="#e11d48"
                          />
                        )}
                        {(overview.dailyVolume.length <= 10 || i % 5 === 0) && (
                          <text
                            x={x + w / 2}
                            y={164}
                            textAnchor="middle"
                            fontSize={10}
                            fill="#64748b"
                          >
                            {d.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  });
                })()}
              </svg>
            </div>
          </div>

          {/* Workflows with Errors Table */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {t.overview.errorsTableTitle}
              </h3>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-2.5">Workflow</th>
                  <th className="px-4 py-2.5">
                    {locale === 'pt-BR' ? 'Último Erro' : locale === 'es' ? 'Último Error' : 'Last Error'}
                  </th>
                  <th className="px-4 py-2.5 text-right">{t.list.errorsCol}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.workflowsWithErrors.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      {locale === 'pt-BR'
                        ? 'Zero workflows com erros.'
                        : locale === 'es'
                          ? 'Cero flujos de trabajo con errores.'
                          : 'Zero workflows with errors.'}
                    </td>
                  </tr>
                ) : (
                  overview.workflowsWithErrors.map((err) => (
                    <tr key={err.workflowId} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {err.workflowName}
                      </td>
                      <td className="px-4 py-2.5 text-rose-600 font-mono text-[11px]">
                        {err.lastErrorMessage}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600">
                        {err.errorCount}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void openWorkflowById(err.workflowId, 'execution_logs')}
                          className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {t.overview.viewLogs}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL WORKFLOW SETTINGS */}
      {activeTab === 'settings' && globalSettings && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-2xl space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.globalSettings.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.globalSettings.subtitle}</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 block">
              {t.globalSettings.alertEmailsLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {globalSettings.alertEmails.map((em) => (
                <span
                  key={em}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-xs text-slate-700"
                >
                  {em}
                  <button
                    type="button"
                    onClick={() =>
                      setGlobalSettings((p) =>
                        p ? { ...p, alertEmails: p.alertEmails.filter((x) => x !== em) } : p
                      )
                    }
                    className="hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={newAlertEmail}
                onChange={(e) => setNewAlertEmail(e.target.value)}
                placeholder={t.globalSettings.addEmailPlaceholder}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newAlertEmail.trim();
                  if (!clean) return;
                  setGlobalSettings((p) =>
                    p && !p.alertEmails.includes(clean)
                      ? { ...p, alertEmails: [...p.alertEmails, clean] }
                      : p
                  );
                  setNewAlertEmail('');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                {L('+ Adicionar', '+ Agregar', '+ Add')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {t.globalSettings.cadenceLabel}
              </span>
              <select
                value={globalSettings.alertCadence}
                onChange={(e) =>
                  setGlobalSettings((p) =>
                    p
                      ? {
                          ...p,
                          alertCadence: e.target.value === 'daily' ? 'daily' : 'immediate',
                        }
                      : p
                  )
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="immediate">{t.globalSettings.immediate}</option>
                <option value="daily">{t.globalSettings.daily}</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {t.globalSettings.autoPauseLabel}
              </span>
              <input
                type="number"
                min={1}
                max={100}
                value={globalSettings.autoPauseAfterErrors}
                onChange={(e) =>
                  setGlobalSettings((p) =>
                    p
                      ? {
                          ...p,
                          autoPauseAfterErrors: Math.max(1, Math.min(100, Number(e.target.value))),
                        }
                      : p
                  )
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </label>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={globalSettings.defaultTimeWindowEnabled}
                onChange={(e) =>
                  setGlobalSettings((p) =>
                    p ? { ...p, defaultTimeWindowEnabled: e.target.checked } : p
                  )
                }
              />
              {t.globalSettings.defaultWindowLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((day) => {
                const active = globalSettings.defaultTimeWindowDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setGlobalSettings((p) => {
                        if (!p) return p;
                        const days = active
                          ? p.defaultTimeWindowDays.filter((d) => d !== day)
                          : [...p.defaultTimeWindowDays, day];
                        return { ...p, defaultTimeWindowDays: days };
                      })
                    }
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
                value={globalSettings.defaultTimeWindowStart}
                onChange={(e) =>
                  setGlobalSettings((p) =>
                    p ? { ...p, defaultTimeWindowStart: e.target.value } : p
                  )
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="time"
                value={globalSettings.defaultTimeWindowEnd}
                onChange={(e) =>
                  setGlobalSettings((p) =>
                    p ? { ...p, defaultTimeWindowEnd: e.target.value } : p
                  )
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveGlobalSettings()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {t.globalSettings.saveBtn}
          </button>
        </div>
      )}

      {/* CREATE FOLDER MODAL */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">{t.list.createFolderBtn}</h3>
            <input
              type="text"
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              placeholder={t.common.name}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleCreateFolder()}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE WORKFLOW MODAL (SCRATCH / RECIPE / IMPORT JSON) */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {createModal === 'scratch'
                  ? t.list.startScratch
                  : createModal === 'recipe'
                    ? t.list.selectRecipe
                    : t.list.importJson}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t.common.name}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <select
                  value={newFolderId}
                  onChange={(e) => setNewFolderId(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">{t.list.allFolders}</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder={t.common.description}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />

              {createModal === 'recipe' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {WORKFLOW_RECIPES.map((rcp) => (
                    <button
                      key={rcp.id}
                      type="button"
                      onClick={() => {
                        setSelectedRecipeId(rcp.id);
                        if (!newName.trim()) setNewName(rcp.name);
                      }}
                      className={`text-left p-3 rounded-lg border cursor-pointer transition-colors ${
                        selectedRecipeId === rcp.id
                          ? 'border-indigo-500 bg-indigo-50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[10px] font-semibold uppercase text-indigo-600">
                        {rcp.category}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 mt-0.5">{rcp.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{rcp.description}</div>
                    </button>
                  ))}
                </div>
              )}

              {createModal === 'json' && (
                <textarea
                  rows={8}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder='{"name":"My Workflow","triggers":[],"nodes":[]}'
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleCreateWorkflow()}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                {t.list.createBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
