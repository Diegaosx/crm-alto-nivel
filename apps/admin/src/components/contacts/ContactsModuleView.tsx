import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COMPANY_TABLE_COLUMNS,
  CONTACT_BULK_ACTION_TYPES,
  ContactBulkActionType,
  CrmBulkActionRecord,
  CrmCompany,
  CrmContact,
  CrmContactTask,
  CrmSmartList,
  CrmSmartListFilterRule,
  Locale,
  getCrmS04Translations,
} from '@kore-base/shared';
import {
  Building2,
  Check,
  Columns,
  Download,
  Filter,
  GitMerge,
  History,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Tag,
  Trash2,
  Undo2,
  Upload,
  UserCheck,
  Workflow,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface ContactsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

type ContactColumnKey =
  | 'name'
  | 'phone'
  | 'email'
  | 'created'
  | 'lastActivity'
  | 'tags'
  | 'assignedTo'
  | 'businessName'
  | 'source'
  | 'city'
  | 'state'
  | 'country'
  | 'dnd'
  | 'leadScore';

const ALL_CONTACT_COLS: ContactColumnKey[] = [
  'name',
  'phone',
  'email',
  'created',
  'lastActivity',
  'tags',
  'assignedTo',
  'businessName',
  'source',
  'city',
  'state',
  'country',
  'dnd',
  'leadScore',
];

const DEFAULT_VISIBLE_COLS: ContactColumnKey[] = [
  'name',
  'phone',
  'email',
  'created',
  'lastActivity',
  'tags',
  'businessName',
  'source',
];

export function ContactsModuleView({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}: ContactsModuleViewProps) {
  const t = getCrmS04Translations(locale).contacts;
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const activeTab: 'smart_lists' | 'bulk_actions' | 'restore' | 'tasks' | 'companies' =
    activeSubPath === '/contacts/bulk/actions'
      ? 'bulk_actions'
      : activeSubPath === '/contacts/restore'
        ? 'restore'
        : activeSubPath === '/tasks'
          ? 'tasks'
          : activeSubPath === '/businesses/list'
            ? 'companies'
            : 'smart_lists';

  // Smart Lists & Contacts State
  const [smartLists, setSmartLists] = useState<CrmSmartList[]>([]);
  const [activeSmartListId, setActiveSmartListId] = useState<string>('');
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState<ContactColumnKey[]>(DEFAULT_VISIBLE_COLS);
  const [showColPicker, setShowColPicker] = useState(false);

  // More Filters AND/OR builder
  const [showFilters, setShowFilters] = useState(false);
  const [filterLogic, setFilterLogic] = useState<'AND' | 'OR'>('AND');
  const [filterRules, setFilterRules] = useState<CrmSmartListFilterRule[]>([
    { field: 'tag', operator: 'contains', value: '' },
  ]);
  const [newSmartListName, setNewSmartListName] = useState('');
  const [editingSmartListId, setEditingSmartListId] = useState<string | null>(null);
  const [editingSmartListName, setEditingSmartListName] = useState('');
  const [confirmDeleteSlId, setConfirmDeleteSlId] = useState<string | null>(null);

  // Bulk Actions History
  const [bulkActions, setBulkActions] = useState<CrmBulkActionRecord[]>([]);

  // Restore Trash
  const [deletedContacts, setDeletedContacts] = useState<CrmContact[]>([]);
  const [selectedRestoreIds, setSelectedRestoreIds] = useState<string[]>([]);

  // Tasks
  const [tasks, setTasks] = useState<CrmContactTask[]>([]);
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | 'pending' | 'completed' | 'overdue' | 'due_today'>('pending');
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState(new Date().toISOString().slice(0, 10));
  const [newTaskContactId, setNewTaskContactId] = useState('');

  // Companies (14 exact columns)
  const [companies, setCompanies] = useState<CrmCompany[]>([]);
  const [companySearch, setCompanySearch] = useState('');
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CrmCompany | null>(null);
  const [companyForm, setCompanyForm] = useState<Partial<CrmCompany>>({});

  // Modals
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    businessName: '',
    source: 'Manual Entry',
    tags: '',
  });
  const [showBulkModal, setShowBulkModal] = useState<ContactBulkActionType | null>(null);
  const [bulkPayloadValue, setBulkPayloadValue] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadContactsAndLists = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('pageSize', '25');
    if (search.trim()) params.set('search', search.trim());
    if (activeSmartListId) params.set('smartListId', activeSmartListId);

    const [slRes, cRes] = await Promise.all([
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/smart-lists`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);
    if (slRes.ok) {
      const data = (await slRes.json()) as { smartLists: CrmSmartList[] };
      setSmartLists(data.smartLists ?? []);
    }
    if (cRes.ok) {
      const data = (await cRes.json()) as { items: CrmContact[]; total: number };
      setContacts(data.items ?? []);
      setTotalContacts(data.total ?? 0);
    }
  }, [activeSmartListId, locationId, page, search, token]);

  const loadBulkHistory = useCallback(async () => {
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/bulk-actions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { bulkActions: CrmBulkActionRecord[] };
      setBulkActions(data.bulkActions ?? []);
    }
  }, [locationId, token]);

  const loadRestoreTrash = useCallback(async () => {
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts-restore`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { items: CrmContact[] };
      setDeletedContacts(data.items ?? []);
    }
  }, [locationId, token]);

  const loadTasks = useCallback(async () => {
    const qs = taskStatusFilter === 'all' ? '' : `?status=${taskStatusFilter}`;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/tasks${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { tasks: CrmContactTask[] };
      setTasks(data.tasks ?? []);
    }
  }, [locationId, taskStatusFilter, token]);

  const loadCompanies = useCallback(async () => {
    const qs = companySearch.trim() ? `?search=${encodeURIComponent(companySearch.trim())}` : '';
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/companies${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { companies: CrmCompany[] };
      setCompanies(data.companies ?? []);
    }
  }, [companySearch, locationId, token]);

  useEffect(() => {
    if (activeTab === 'smart_lists') void loadContactsAndLists();
    else if (activeTab === 'bulk_actions') void loadBulkHistory();
    else if (activeTab === 'restore') void loadRestoreTrash();
    else if (activeTab === 'tasks') {
      void loadTasks();
      void loadContactsAndLists();
    } else if (activeTab === 'companies') void loadCompanies();
  }, [activeTab, loadBulkHistory, loadCompanies, loadContactsAndLists, loadRestoreTrash, loadTasks]);

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        ...contactForm,
        tags: contactForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setShowAddContact(false);
      setContactForm({ firstName: '', lastName: '', email: '', phone: '', businessName: '', source: 'Manual Entry', tags: '' });
      await loadContactsAndLists();
      notify('Contact created');
    }
  };

  const handleExportCsv = async () => {
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts-export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contacts.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkActionClick = (op: ContactBulkActionType) => {
    if (op === 'add_contact') {
      setShowAddContact(true);
      return;
    }
    if (op === 'export_contacts') {
      void handleExportCsv();
      return;
    }
    if (op === 'import_contacts') {
      setShowImportModal(true);
      return;
    }
    if (selectedIds.length === 0) {
      notify('Select at least 1 contact first.');
      return;
    }
    if (op === 'delete_contacts') {
      void executeBulk('delete_contacts', {});
      return;
    }
    if (op === 'merge_contacts') {
      if (selectedIds.length < 2) {
        notify('Select at least 2 contacts to merge.');
        return;
      }
      void executeBulk('merge_contacts', { label: `Merge ${selectedIds.length} contacts` });
      return;
    }
    setBulkPayloadValue('');
    setShowBulkModal(op);
  };

  const executeBulk = async (op: ContactBulkActionType, payload: Record<string, unknown>) => {
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts/bulk`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        operation: op,
        contactIds: selectedIds,
        payload,
      }),
    });
    if (res.ok) {
      setShowBulkModal(null);
      setSelectedIds([]);
      await loadContactsAndLists();
      notify(`${t.actions[op]} completed`);
    }
  };

  const handleSaveSmartList = async () => {
    const validRules = filterRules.filter((r) => r.value.trim());
    if (!newSmartListName.trim() || validRules.length === 0) return;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/smart-lists`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: newSmartListName.trim(),
        logic: filterLogic,
        filters: validRules,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { smartList: CrmSmartList };
      setNewSmartListName('');
      setShowFilters(false);
      await loadContactsAndLists();
      setActiveSmartListId(data.smartList.id);
    }
  };

  const handleRenameSmartList = async (listId: string) => {
    if (!editingSmartListName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/smart-lists/${encodeURIComponent(listId)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ name: editingSmartListName.trim() }),
      }
    );
    if (res.ok) {
      setEditingSmartListId(null);
      setEditingSmartListName('');
      await loadContactsAndLists();
      notify(L('Lista inteligente atualizada', 'Lista inteligente actualizada', 'Smart List updated'));
    }
  };

  const handleDeleteSmartList = async (listId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/smart-lists/${encodeURIComponent(listId)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteSlId(null);
      if (activeSmartListId === listId) setActiveSmartListId('');
      await loadContactsAndLists();
      notify(L('Lista inteligente excluída', 'Lista inteligente eliminada', 'Smart List deleted'));
    }
  };

  const handleImportCsv = async () => {
    const lines = importCsvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines.slice(0, 20)) {
      const [firstName, lastName, email, phone] = line.split(',').map((s) => s?.trim() ?? '');
      if (!firstName && !email) continue;
      await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ firstName, lastName, email, phone, source: 'CSV Import' }),
      });
    }
    setImportCsvText('');
    setShowImportModal(false);
    await loadContactsAndLists();
    notify(L('CSV importado', 'CSV importado', 'CSV imported'));
  };

  const handleUndoBulk = async (actionId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/bulk-actions/${encodeURIComponent(actionId)}/undo`,
      { method: 'POST', headers: authHeaders }
    );
    if (res.ok) {
      await loadBulkHistory();
      notify(L('Ação revertida', 'Acción revertida', 'Action reverted'));
    }
  };

  const handleRestoreSelected = async () => {
    if (selectedRestoreIds.length === 0) return;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/contacts-restore`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ contactIds: selectedRestoreIds }),
    });
    if (res.ok) {
      setSelectedRestoreIds([]);
      await loadRestoreTrash();
      notify(L('Contatos restaurados', 'Contactos restaurados', 'Contacts restored'));
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/tasks`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: newTaskTitle.trim(),
        dueDate: newTaskDue,
        contactId: newTaskContactId || null,
      }),
    });
    if (res.ok) {
      setNewTaskTitle('');
      setShowAddTask(false);
      await loadTasks();
    }
  };

  const handleToggleTask = async (task: CrmContactTask) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/tasks/${encodeURIComponent(task.id)}`,
      { method: 'PATCH', headers: authHeaders, body: JSON.stringify({ status: nextStatus }) }
    );
    await loadTasks();
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCompany) {
      await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/companies/${encodeURIComponent(editingCompany.id)}`,
        { method: 'PATCH', headers: authHeaders, body: JSON.stringify(companyForm) }
      );
    } else {
      await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/companies`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(companyForm),
      });
    }
    setShowAddCompany(false);
    setEditingCompany(null);
    setCompanyForm({});
    await loadCompanies();
  };

  const handleDeleteCompany = async (id: string) => {
    await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/companies/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    await loadCompanies();
  };

  const bulkIcon = (op: ContactBulkActionType) => {
    switch (op) {
      case 'add_contact': return <Plus className="w-3.5 h-3.5" />;
      case 'pipeline_change': return <Filter className="w-3.5 h-3.5" />;
      case 'add_to_automation': return <Workflow className="w-3.5 h-3.5" />;
      case 'send_sms': return <MessageSquare className="w-3.5 h-3.5" />;
      case 'send_email': return <Mail className="w-3.5 h-3.5" />;
      case 'add_tag':
      case 'remove_tag': return <Tag className="w-3.5 h-3.5" />;
      case 'delete_contacts': return <Trash2 className="w-3.5 h-3.5" />;
      case 'send_review_request': return <Star className="w-3.5 h-3.5" />;
      case 'export_contacts': return <Download className="w-3.5 h-3.5" />;
      case 'import_contacts': return <Upload className="w-3.5 h-3.5" />;
      case 'merge_contacts': return <GitMerge className="w-3.5 h-3.5" />;
      case 'assign_company_owner': return <UserCheck className="w-3.5 h-3.5" />;
      case 'whatsapp_broadcast': return <MessageSquare className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}

      {/* SMART LISTS & 14 BULK ACTIONS */}
      {activeTab === 'smart_lists' && (
        <div className="space-y-3">
          {/* Smart List Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
            {smartLists.map((sl) => {
              const active =
                activeSmartListId === sl.id || (!activeSmartListId && sl.isSystem);
              if (!sl.isSystem && editingSmartListId === sl.id) {
                return (
                  <div key={sl.id} className="inline-flex items-center gap-1 bg-white border border-blue-400 rounded-lg px-2 py-1">
                    <input
                      autoFocus
                      value={editingSmartListName}
                      onChange={(e) => setEditingSmartListName(e.target.value)}
                      className="text-xs outline-none w-28"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameSmartList(sl.id)}
                      className="text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSmartListId(null)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              }
              return (
                <div
                  key={sl.id}
                  className={`inline-flex items-center gap-1 rounded-lg text-xs font-semibold ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSmartListId(sl.isSystem ? '' : sl.id);
                      setPage(1);
                    }}
                    className="px-3 py-1.5 cursor-pointer"
                  >
                    {sl.name}
                  </button>
                  {!sl.isSystem && confirmDeleteSlId === sl.id ? (
                    <div className="flex items-center gap-1 pr-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteSmartList(sl.id)}
                        className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] cursor-pointer"
                      >
                        {L('Sim', 'Sí', 'Yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlId(null)}
                        className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ) : !sl.isSystem ? (
                    <div className="flex items-center gap-0.5 pr-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSmartListId(sl.id);
                          setEditingSmartListName(sl.name);
                        }}
                        title={L('Renomear lista', 'Renombrar lista', 'Rename list')}
                        className={`p-0.5 rounded cursor-pointer ${active ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-blue-600'}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlId(sl.id)}
                        title={L('Excluir lista', 'Eliminar lista', 'Delete list')}
                        className={`p-0.5 rounded cursor-pointer ${active ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-rose-600'}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* 14 Bulk Actions Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-slate-200 bg-white">
            {CONTACT_BULK_ACTION_TYPES.map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => handleBulkActionClick(op)}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border transition-colors ${
                  op === 'add_contact'
                    ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                    : op === 'delete_contacts'
                      ? 'border-red-200 text-red-700 hover:bg-red-50'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {bulkIcon(op)}
                <span>{op === 'add_contact' ? t.actions[op].replace(/^\+\s*/, '') : t.actions[op]}</span>
              </button>
            ))}
          </div>

          {/* Search, Columns Picker & More Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((p) => !p)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" /> {t.moreFilters}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowColPicker((p) => !p)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  <Columns className="w-3.5 h-3.5" /> {t.columnsBtn}
                </button>
                {showColPicker && (
                  <div className="absolute left-0 mt-1 w-48 rounded-xl border border-slate-200 bg-white shadow-lg p-2 z-30 space-y-1 max-h-64 overflow-y-auto">
                    {ALL_CONTACT_COLS.map((col) => (
                      <label key={col} className="flex items-center gap-2 px-2 py-1 text-xs hover:bg-slate-50 rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={visibleCols.includes(col)}
                          onChange={(e) =>
                            setVisibleCols((prev) =>
                              e.target.checked ? [...prev, col] : prev.filter((c) => c !== col)
                            )
                          }
                        />
                        <span>{t.tableCols[col]}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <span>{t.selectedTemplate.replace('{count}', String(selectedIds.length))}</span>
                <button type="button" onClick={() => setSelectedIds([])} className="underline cursor-pointer">
                  {t.clearSelection}
                </button>
              </div>
            )}
          </div>

          {/* AND/OR Smart List Filter Builder */}
          {showFilters && (
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">
                  {L('Lógica:', 'Lógica:', 'Logic:')}
                </span>
                <select
                  value={filterLogic}
                  onChange={(e) => setFilterLogic(e.target.value as 'AND' | 'OR')}
                  className="px-2 py-1 rounded border border-slate-200"
                >
                  <option value="AND">{L('E (AND)', 'Y (AND)', 'AND')}</option>
                  <option value="OR">{L('OU (OR)', 'O (OR)', 'OR')}</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setFilterRules((prev) => [
                      ...prev,
                      { field: 'source', operator: 'contains', value: '' },
                    ])
                  }
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-medium cursor-pointer"
                >
                  {L('+ Regra', '+ Regla', '+ Rule')}
                </button>
              </div>
              {filterRules.map((rule, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2">
                  <select
                    value={rule.field}
                    onChange={(e) =>
                      setFilterRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, field: e.target.value as CrmSmartListFilterRule['field'] } : r))
                      )
                    }
                    className="px-2 py-1.5 rounded border border-slate-200"
                  >
                    <option value="tag">{L('Tag', 'Etiqueta', 'Tag')}</option>
                    <option value="source">{L('Origem', 'Fuente', 'Source')}</option>
                    <option value="assignedTo">{L('Responsável', 'Asignado a', 'Assigned To')}</option>
                    <option value="city">{L('Cidade', 'Ciudad', 'City')}</option>
                    <option value="state">{L('Estado', 'Estado', 'State')}</option>
                    <option value="businessName">{L('Empresa', 'Empresa', 'Business Name')}</option>
                    <option value="dnd">DND</option>
                  </select>
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      setFilterRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, operator: e.target.value as CrmSmartListFilterRule['operator'] } : r))
                      )
                    }
                    className="px-2 py-1.5 rounded border border-slate-200"
                  >
                    <option value="contains">{L('contém', 'contiene', 'contains')}</option>
                    <option value="equals">{L('igual a', 'igual a', 'equals')}</option>
                    <option value="not_equals">{L('diferente de', 'diferente de', 'not equals')}</option>
                  </select>
                  <input
                    value={rule.value}
                    onChange={(e) =>
                      setFilterRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    placeholder={L('Valor...', 'Valor...', 'Value...')}
                    className="px-2.5 py-1.5 rounded border border-slate-200 flex-1 min-w-[140px]"
                  />
                  {filterRules.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setFilterRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-500 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  value={newSmartListName}
                  onChange={(e) => setNewSmartListName(e.target.value)}
                  placeholder={L('Nome da lista inteligente...', 'Nombre de la lista inteligente...', 'Smart List name...')}
                  className="px-2.5 py-1.5 rounded border border-slate-200 w-52"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveSmartList()}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                >
                  {t.saveSmartList}
                </button>
              </div>
            </div>
          )}

          {/* Contacts Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      checked={contacts.length > 0 && selectedIds.length === contacts.length}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? contacts.map((c) => c.id) : [])
                      }
                    />
                  </th>
                  {visibleCols.map((col) => (
                    <th key={col} className="text-left p-3 font-semibold whitespace-nowrap">
                      {t.tableCols[col]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.length === 0 ? (
                  <tr>
                    <td colSpan={visibleCols.length + 1} className="py-12 text-center text-slate-400">
                      {t.emptyState}
                    </td>
                  </tr>
                ) : (
                  contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                            )
                          }
                        />
                      </td>
                      {visibleCols.map((col) => {
                        if (col === 'name') {
                          return (
                            <td key={col} className="p-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onNavigateSubPath(`/contacts/detail/${c.id}`)}
                                className="flex items-center gap-2 font-semibold text-blue-700 hover:underline cursor-pointer"
                              >
                                <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[10px] font-bold">
                                  {(c.firstName[0] || '') + (c.lastName[0] || '')}
                                </span>
                                <span>
                                  {c.firstName} {c.lastName}
                                </span>
                              </button>
                            </td>
                          );
                        }
                        if (col === 'tags') {
                          return (
                            <td key={col} className="p-3">
                              <div className="flex flex-wrap gap-1">
                                {c.tags.map((tg) => (
                                  <span
                                    key={tg}
                                    className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-medium"
                                  >
                                    {tg}
                                  </span>
                                ))}
                              </div>
                            </td>
                          );
                        }
                        if (col === 'created') return <td key={col} className="p-3 whitespace-nowrap text-slate-500">{c.createdAt.slice(0, 10)}</td>;
                        if (col === 'lastActivity') return <td key={col} className="p-3 whitespace-nowrap text-slate-500">{c.lastActivityAt.slice(0, 10)}</td>;
                        if (col === 'dnd') return <td key={col} className="p-3">{c.dnd.all ? 'ON' : 'OFF'}</td>;
                        return (
                          <td key={col} className="p-3 whitespace-nowrap text-slate-700">
                            {String((c as unknown as Record<string, unknown>)[col] ?? '')}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total: {totalContacts}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span>Page {page}</span>
              <button
                type="button"
                disabled={page * 25 >= totalContacts}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK ACTIONS HISTORY */}
      {activeTab === 'bulk_actions' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <History className="w-4 h-4 text-blue-600" />
            <span>{t.tabs.bulkActions}</span>
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left p-3">{t.bulkTable.actionLabel}</th>
                <th className="text-left p-3">{t.bulkTable.operation}</th>
                <th className="text-left p-3">{t.bulkTable.status}</th>
                <th className="text-left p-3">{t.bulkTable.user}</th>
                <th className="text-left p-3">{t.bulkTable.created}</th>
                <th className="text-left p-3">{t.bulkTable.statistics}</th>
                <th className="text-right p-3">{L('Ação', 'Acción', 'Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bulkActions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    {t.bulkTable.empty}
                  </td>
                </tr>
              ) : (
                bulkActions.map((ba) => (
                  <tr key={ba.id}>
                    <td className="p-3 font-medium text-slate-900">{ba.actionLabel}</td>
                    <td className="p-3 font-mono text-[11px]">{ba.operation}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {ba.status}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">{ba.userEmail}</td>
                    <td className="p-3 text-slate-500">{ba.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="p-3 text-slate-700">
                      {ba.stats.success}/{ba.stats.total} ok ({ba.stats.skipped} skipped)
                    </td>
                    <td className="p-3 text-right">
                      {ba.canUndo && (
                        <button
                          type="button"
                          onClick={() => void handleUndoBulk(ba.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-semibold cursor-pointer"
                        >
                          <Undo2 className="w-3 h-3" /> {t.bulkTable.undo}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* RESTORE DELETED CONTACTS */}
      {activeTab === 'restore' && (
        <div className="space-y-3">
          <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t.restore.title}</h3>
              <p className="text-xs text-slate-500">{t.restore.subtitle}</p>
            </div>
            <button
              type="button"
              disabled={selectedRestoreIds.length === 0}
              onClick={() => void handleRestoreSelected()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {t.restore.restoreBtn}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      checked={deletedContacts.length > 0 && selectedRestoreIds.length === deletedContacts.length}
                      onChange={(e) =>
                        setSelectedRestoreIds(e.target.checked ? deletedContacts.map((c) => c.id) : [])
                      }
                    />
                  </th>
                  <th className="text-left p-3">{t.tableCols.name}</th>
                  <th className="text-left p-3">{t.tableCols.email}</th>
                  <th className="text-left p-3">{t.tableCols.phone}</th>
                  <th className="text-left p-3">{t.restore.deletedAt}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deletedContacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      {t.restore.empty}
                    </td>
                  </tr>
                ) : (
                  deletedContacts.map((c) => (
                    <tr key={c.id}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedRestoreIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedRestoreIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3 font-semibold text-slate-900">{c.firstName} {c.lastName}</td>
                      <td className="p-3 text-slate-600">{c.email}</td>
                      <td className="p-3 text-slate-600">{c.phone}</td>
                      <td className="p-3 text-slate-500">{(c.deletedAt ?? '').slice(0, 16).replace('T', ' ')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TASKS */}
      {activeTab === 'tasks' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(['pending', 'overdue', 'due_today', 'completed', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTaskStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    taskStatusFilter === st
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st === 'due_today'
                    ? t.tasks.dueToday
                    : st === 'all'
                      ? t.common.all
                      : t.tasks[st]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAddTask(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {t.tasks.addBtn}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            {tasks.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">{t.tasks.empty}</div>
            ) : (
              tasks.map((tk) => (
                <div key={tk.id} className="p-3.5 flex items-center gap-3 hover:bg-slate-50">
                  <button
                    type="button"
                    onClick={() => void handleToggleTask(tk)}
                    className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
                      tk.status === 'completed'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {tk.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-semibold ${tk.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {tk.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tk.contactName || 'Unlinked'} - {tk.dueDate} - {tk.assignedTo}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* COMPANIES (14 EXACT COLUMNS) */}
      {activeTab === 'companies' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-200 text-slate-800 text-xs font-semibold">
                <Building2 className="w-3.5 h-3.5" />
                {t.companies.countTemplate.replace('{count}', String(companies.length))}
              </span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder={L('Buscar empresas...', 'Buscar empresas...', 'Search companies...')}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-60"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCompany(null);
                setCompanyForm({});
                setShowAddCompany(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {t.companies.addBtn}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {COMPANY_TABLE_COLUMNS.map((col) => (
                    <th key={col} className="text-left p-3 font-semibold whitespace-nowrap">
                      {t.companies.columns[col]}
                    </th>
                  ))}
                  <th className="text-right p-3 font-semibold">{L('Ações', 'Acciones', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companies.length === 0 ? (
                  <tr>
                    <td colSpan={COMPANY_TABLE_COLUMNS.length + 1} className="py-12 text-center text-slate-400">
                      {t.companies.empty}
                    </td>
                  </tr>
                ) : (
                  companies.map((co) => (
                    <tr key={co.id} className="hover:bg-slate-50">
                      {COMPANY_TABLE_COLUMNS.map((col) => (
                        <td key={col} className="p-3 whitespace-nowrap text-slate-700 max-w-[200px] truncate">
                          {col === 'createdAt' || col === 'updatedAt'
                            ? String(co[col] ?? '').slice(0, 10)
                            : String(co[col] ?? '')}
                        </td>
                      ))}
                      <td className="p-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCompany(co);
                            setCompanyForm(co);
                            setShowAddCompany(true);
                          }}
                          className="text-blue-600 hover:underline mr-2 cursor-pointer"
                        >
                          {t.common.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCompany(co.id)}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          {t.common.delete}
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

      {/* ADD CONTACT MODAL */}
      {showAddContact && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleCreateContact(e)} className="w-full max-w-md rounded-xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">{t.addContactTitle}</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder={L('Nome', 'Nombre', 'First name')} value={contactForm.firstName} onChange={(e) => setContactForm({ ...contactForm, firstName: e.target.value })} className="px-3 py-1.5 rounded border border-slate-300 text-xs" />
              <input placeholder={L('Sobrenome', 'Apellido', 'Last name')} value={contactForm.lastName} onChange={(e) => setContactForm({ ...contactForm, lastName: e.target.value })} className="px-3 py-1.5 rounded border border-slate-300 text-xs" />
            </div>
            <input placeholder={L('E-mail', 'Correo', 'Email')} value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <input placeholder={L('Telefone', 'Teléfono', 'Phone')} value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <input placeholder={L('Nome da empresa', 'Nombre de empresa', 'Business name')} value={contactForm.businessName} onChange={(e) => setContactForm({ ...contactForm, businessName: e.target.value })} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <input placeholder={L('Tags (separadas por vírgula)', 'Etiquetas (separadas por coma)', 'Tags (comma separated)')} value={contactForm.tags} onChange={(e) => setContactForm({ ...contactForm, tags: e.target.value })} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddContact(false)} className="px-3 py-1.5 rounded border border-slate-200 text-xs cursor-pointer">{t.common.cancel}</button>
              <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}

      {/* BULK ACTION PAYLOAD MODAL */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">{t.actions[showBulkModal]}</h3>
            <p className="text-xs text-slate-500">{selectedIds.length} contact(s) selected.</p>
            <input
              value={bulkPayloadValue}
              onChange={(e) => setBulkPayloadValue(e.target.value)}
              placeholder={showBulkModal === 'add_tag' || showBulkModal === 'remove_tag' ? 'Tag name...' : 'Message / workflow / owner...'}
              className="w-full px-3 py-2 rounded border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowBulkModal(null)} className="px-3 py-1.5 rounded border border-slate-200 text-xs cursor-pointer">{t.common.cancel}</button>
              <button
                type="button"
                onClick={() =>
                  void executeBulk(showBulkModal, {
                    tag: bulkPayloadValue,
                    message: bulkPayloadValue,
                    workflowName: bulkPayloadValue,
                    assignedTo: bulkPayloadValue,
                    stageName: bulkPayloadValue,
                  })
                }
                className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.applyFilter}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT CSV MODAL */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">{t.importTitle}</h3>
            <textarea
              rows={5}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder="FirstName,LastName,email@example.com,+15551234"
              className="w-full p-2.5 rounded border border-slate-300 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowImportModal(false)} className="px-3 py-1.5 rounded border border-slate-200 text-xs cursor-pointer">{t.common.cancel}</button>
              <button type="button" onClick={() => void handleImportCsv()} className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                {L('Importar', 'Importar', 'Import')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD TASK MODAL */}
      {showAddTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleCreateTask(e)} className="w-full max-w-md rounded-xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">{t.tasks.addBtn}</h3>
            <input required value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder={t.tasks.titleLabel} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <input type="date" value={newTaskDue} onChange={(e) => setNewTaskDue(e.target.value)} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs" />
            <select value={newTaskContactId} onChange={(e) => setNewTaskContactId(e.target.value)} className="w-full px-3 py-1.5 rounded border border-slate-300 text-xs bg-white">
              <option value="">{t.tasks.contactLabel}</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddTask(false)} className="px-3 py-1.5 rounded border border-slate-200 text-xs cursor-pointer">{t.common.cancel}</button>
              <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}

      {/* ADD/EDIT COMPANY MODAL */}
      {showAddCompany && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSaveCompany(e)} className="w-full max-w-lg rounded-xl bg-white p-5 space-y-3 shadow-xl max-h-[85vh] overflow-y-auto">
            <h3 className="text-sm font-semibold text-slate-900">{editingCompany ? t.common.edit : t.companies.addBtn}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COMPANY_TABLE_COLUMNS.filter((c) => c !== 'createdAt' && c !== 'updatedAt' && c !== 'createdBy').map((col) => (
                <label key={col} className="space-y-1 text-xs">
                  <span className="text-slate-600 font-medium">{t.companies.columns[col]}</span>
                  <input
                    required={col === 'companyName'}
                    value={String(companyForm[col] ?? '')}
                    onChange={(e) => setCompanyForm({ ...companyForm, [col]: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddCompany(false)} className="px-3 py-1.5 rounded border border-slate-200 text-xs cursor-pointer">{t.common.cancel}</button>
              <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
