import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CONTACT_DND_CHANNELS,
  ContactDndChannel,
  CrmCompany,
  CrmContact,
  CrmContactActivity,
  CrmContactNote,
  CrmContactTask,
  Locale,
  getCrmS04Translations,
} from '@kore-base/shared';
import {
  Activity,
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  CreditCard,
  FileText,
  Link2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Send,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface ContactDetail360ViewProps {
  token: string;
  locationId: string;
  contactId: string;
  locale: Locale;
  onBack: () => void;
}

type RightTabKey =
  | 'activity'
  | 'tasks'
  | 'notes'
  | 'appointments'
  | 'documents'
  | 'payments'
  | 'associations';

export function ContactDetail360View({
  token,
  locationId,
  contactId,
  locale,
  onBack,
}: ContactDetail360ViewProps) {
  const t = getCrmS04Translations(locale).contacts.detail360;
  const tc = getCrmS04Translations(locale).contacts.common;

  const [contact, setContact] = useState<CrmContact | null>(null);
  const [notes, setNotes] = useState<CrmContactNote[]>([]);
  const [tasks, setTasks] = useState<CrmContactTask[]>([]);
  const [activities, setActivities] = useState<CrmContactActivity[]>([]);
  const [company, setCompany] = useState<CrmCompany | null>(null);
  const [loading, setLoading] = useState(true);

  const [newTag, setNewTag] = useState('');
  const [hideEmpty, setHideEmpty] = useState(false);
  const [channel, setChannel] = useState<'sms' | 'email' | 'whatsapp' | 'internal_comment' | 'live_chat'>('sms');
  const [messageBody, setMessageBody] = useState('');

  const [rightTab, setRightTab] = useState<RightTabKey>('activity');
  const [noteBody, setNoteBody] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteBody, setEditingNoteBody] = useState('');
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const loadDetail = useCallback(async () => {
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contactId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          contact: CrmContact;
          notes: CrmContactNote[];
          tasks: CrmContactTask[];
          activities: CrmContactActivity[];
          company: CrmCompany | null;
        };
        setContact(data.contact);
        setNotes(data.notes ?? []);
        setTasks(data.tasks ?? []);
        setActivities(data.activities ?? []);
        setCompany(data.company ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [contactId, locationId, token]);

  useEffect(() => {
    setLoading(true);
    void loadDetail();
  }, [loadDetail]);

  const patchContact = async (patch: Partial<CrmContact>) => {
    if (!contact) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}`,
      { method: 'PATCH', headers: authHeaders, body: JSON.stringify(patch) }
    );
    if (res.ok) {
      await loadDetail();
    }
  };

  const handleToggleDnd = (ch: ContactDndChannel) => {
    if (!contact) return;
    const nextVal = !contact.dnd[ch];
    void patchContact({ dnd: { ...contact.dnd, [ch]: nextVal } });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact || !newTag.trim()) return;
    const next = Array.from(new Set([...contact.tags, newTag.trim()]));
    setNewTag('');
    void patchContact({ tags: next });
  };

  const handleRemoveTag = (tg: string) => {
    if (!contact) return;
    void patchContact({ tags: contact.tags.filter((x) => x !== tg) });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact || !messageBody.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}/messages`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ channel, body: messageBody.trim() }),
      }
    );
    if (res.ok) {
      setMessageBody('');
      await loadDetail();
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact || !noteBody.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}/notes`,
      { method: 'POST', headers: authHeaders, body: JSON.stringify({ body: noteBody.trim() }) }
    );
    if (res.ok) {
      setNoteBody('');
      await loadDetail();
    }
  };

  const handleSaveNoteEdit = async (noteId: string) => {
    if (!contact || !editingNoteBody.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}/notes/${encodeURIComponent(noteId)}`,
      { method: 'PATCH', headers: authHeaders, body: JSON.stringify({ body: editingNoteBody.trim() }) }
    );
    if (res.ok) {
      setEditingNoteId(null);
      setEditingNoteBody('');
      await loadDetail();
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!contact) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}/notes/${encodeURIComponent(noteId)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteNoteId(null);
      await loadDetail();
    }
  };

  const handleToggleTask = async (task: CrmContactTask) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/tasks/${encodeURIComponent(task.id)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: task.status === 'completed' ? 'pending' : 'completed' }),
      }
    );
    if (res.ok) await loadDetail();
  };

  const handleDeleteTask = async (taskId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) await loadDetail();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact || !taskTitle.trim()) return;
    const res = await apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/tasks`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: taskTitle.trim(), dueDate: taskDue, contactId: contact.id }),
    });
    if (res.ok) {
      setTaskTitle('');
      await loadDetail();
    }
  };

  const handleDeleteContact = async () => {
    if (!contact) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/contacts/${encodeURIComponent(contact.id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) onBack();
  };

  if (loading) {
    return <div className="py-16 text-center text-xs font-mono text-slate-500">{tc.loading}</div>;
  }

  if (!contact) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="text-sm text-slate-600">
          {locale === 'pt-BR'
            ? 'Contato não encontrado.'
            : locale === 'es'
              ? 'Contacto no encontrado.'
              : 'Contact not found.'}
        </div>
        <button type="button" onClick={onBack} className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer">
          {t.backToList}
        </button>
      </div>
    );
  }

  const generalFields = [
    ['Email', contact.email],
    ['Phone', contact.phone],
    ['Source', contact.source],
    ['City', contact.city],
    ['State', contact.state],
    ['Country', contact.country],
    ['Timezone', contact.timezone],
    ['Website', contact.website],
    ['Birthday', contact.birthday],
  ].filter(([, val]) => !hideEmpty || String(val).trim().length > 0);

  return (
    <div className="space-y-3">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-blue-600 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> {t.backToList}
        </button>
        <button
          type="button"
          onClick={() => void handleDeleteContact()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" /> {tc.delete}
        </button>
      </div>

      {/* 3-Column 360 Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr_360px] gap-4 items-start">
        {/* LEFT COLUMN (340px) */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              {(contact.firstName[0] || '') + (contact.lastName[0] || '')}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {contact.firstName} {contact.lastName}
              </h2>
              <div className="text-xs text-slate-500 truncate">{contact.businessName || contact.email}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setChannel('sms')} className="flex-1 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 text-xs cursor-pointer">
              <MessageSquare className="w-3.5 h-3.5" /> SMS
            </button>
            <button type="button" onClick={() => setChannel('email')} className="flex-1 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 text-xs cursor-pointer">
              <Mail className="w-3.5 h-3.5" /> Email
            </button>
            <button type="button" className="flex-1 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 text-xs cursor-pointer">
              <Phone className="w-3.5 h-3.5" /> Call
            </button>
          </div>

          {/* Owner / Followers / Lead Score */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">{t.owner}</div>
              <div className="font-semibold text-slate-900 truncate">{contact.assignedTo}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">{t.leadScore}</div>
              <div className="font-bold text-blue-700">{contact.leadScore} / 100</div>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">{t.tags}</div>
            <div className="flex flex-wrap gap-1.5">
              {contact.tags.map((tg) => (
                <span key={tg} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px]">
                  {tg}
                  <button type="button" onClick={() => handleRemoveTag(tg)} className="cursor-pointer hover:text-red-600">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <form onSubmit={handleAddTag} className="flex gap-1.5">
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder={t.addTagPlaceholder}
                className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs"
              />
              <button type="submit" className="px-2 py-1 rounded-lg bg-slate-900 text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* Granular 9-Channel DND */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold text-slate-800">{t.dndTitle}</div>
            <div className="space-y-1">
              {CONTACT_DND_CHANNELS.map((ch) => (
                <label key={ch} className="flex items-center justify-between text-xs py-1 px-2 rounded hover:bg-slate-50 cursor-pointer">
                  <span className={ch === 'all' ? 'font-semibold text-slate-900' : 'text-slate-600'}>
                    {t.dndChannels[ch]}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(contact.dnd[ch])}
                    onChange={() => handleToggleDnd(ch)}
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Accordions + Hide Empty Fields */}
          <div className="border-t border-slate-200 pt-3 space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer">
              <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />
              <span>{t.hideEmptyFields}</span>
            </label>

            <details open className="rounded-lg border border-slate-200 p-2.5 text-xs">
              <summary className="font-semibold text-slate-800 cursor-pointer">{t.generalInfo}</summary>
              <div className="mt-2 space-y-1.5">
                {generalFields.map(([lbl, val]) => (
                  <div key={lbl} className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span className="text-slate-500">{lbl}</span>
                    <span className="font-medium text-slate-900 truncate">{val || '-'}</span>
                  </div>
                ))}
              </div>
            </details>

            <details className="rounded-lg border border-slate-200 p-2.5 text-xs">
              <summary className="font-semibold text-slate-800 cursor-pointer">{t.customFields}</summary>
              <div className="mt-2 space-y-1">
                {Object.entries(contact.customFields).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-500">{k}</span>
                    <span className="font-medium text-slate-900">{v}</span>
                  </div>
                ))}
              </div>
            </details>

            <details className="rounded-lg border border-slate-200 p-2.5 text-xs">
              <summary className="font-semibold text-slate-800 cursor-pointer">{t.opportunities}</summary>
              <div className="mt-2 text-slate-600">
                {locale === 'pt-BR'
                  ? 'Oportunidades Ativas:'
                  : locale === 'es'
                    ? 'Oportunidades Activas:'
                    : 'Active Opportunities:'}{' '}
                <strong>{contact.opportunitiesCount}</strong>
              </div>
            </details>

            <details className="rounded-lg border border-slate-200 p-2.5 text-xs">
              <summary className="font-semibold text-slate-800 cursor-pointer">{t.automations}</summary>
              <div className="mt-2 flex flex-wrap gap-1">
                {contact.activeAutomations.map((wf) => (
                  <span key={wf} className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[10px]">{wf}</span>
                ))}
              </div>
            </details>

            <details className="rounded-lg border border-slate-200 p-2.5 text-xs">
              <summary className="font-semibold text-slate-800 cursor-pointer">{t.company}</summary>
              <div className="mt-2 text-slate-700">{company ? `${company.companyName} (${company.domainName})` : contact.businessName || '-'}</div>
            </details>
          </div>
        </section>

        {/* CENTER COLUMN: Unified Timeline & Multi-channel Composer */}
        <section className="rounded-xl border border-slate-200 bg-white flex flex-col min-h-[620px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">
              {contact.firstName} {contact.lastName}
            </span>
            <span className="text-[11px] text-slate-500">{activities.length} events</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[460px]">
            {activities.map((act) => (
              <div
                key={act.id}
                className={`p-3 rounded-xl border text-xs ${
                  act.direction === 'internal'
                    ? 'bg-amber-50 border-amber-200'
                    : act.direction === 'outbound'
                      ? 'bg-blue-50 border-blue-200 ml-6'
                      : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-slate-800">{act.title}</span>
                  <span className="text-[10px] text-slate-400">{act.createdAt.slice(0, 16).replace('T', ' ')}</span>
                </div>
                <p className="text-slate-700 whitespace-pre-wrap">{act.detail}</p>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleSendMessage(e)} className="border-t border-slate-200 p-3 space-y-2">
            <div className="flex flex-wrap gap-1">
              {(['sms', 'email', 'whatsapp', 'live_chat', 'internal_comment'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase cursor-pointer ${
                    channel === ch ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {ch.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <textarea
                rows={2}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder={t.composerPlaceholder}
                className="flex-1 p-2.5 rounded-lg border border-slate-300 text-xs resize-none"
              />
              <button
                type="submit"
                className="px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> {t.sendBtn}
              </button>
            </div>
          </form>
        </section>

        {/* RIGHT COLUMN (360px): 7 Icon Tabs */}
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200">
            {(
              [
                ['activity', Activity],
                ['tasks', CheckSquare],
                ['notes', StickyNote],
                ['appointments', Calendar],
                ['documents', FileText],
                ['payments', CreditCard],
                ['associations', Link2],
              ] as const
            ).map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                title={t.rightTabs[key]}
                onClick={() => setRightTab(key)}
                className={`py-2.5 flex items-center justify-center cursor-pointer ${
                  rightTab === key
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/40'
                    : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>

          <div className="p-4 space-y-3 text-xs">
            <h3 className="font-semibold text-slate-900">{t.rightTabs[rightTab]}</h3>

            {rightTab === 'activity' && (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {activities.map((a) => (
                  <div key={a.id} className="border-b border-slate-100 pb-2">
                    <div className="font-medium text-slate-800">{a.title}</div>
                    <div className="text-[11px] text-slate-500">{a.detail}</div>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'notes' && (
              <div className="space-y-3">
                <form onSubmit={(e) => void handleAddNote(e)} className="space-y-2">
                  <textarea
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder={t.addNotePlaceholder}
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <button type="submit" className="w-full py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer">
                    {t.addNoteBtn}
                  </button>
                </form>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {notes.map((n) => (
                    <div key={n.id} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                      {editingNoteId === n.id ? (
                        <>
                          <textarea
                            rows={2}
                            value={editingNoteBody}
                            onChange={(e) => setEditingNoteBody(e.target.value)}
                            className="w-full p-1.5 rounded border border-amber-300 bg-white text-xs"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(null);
                                setEditingNoteBody('');
                              }}
                              className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[10px] cursor-pointer"
                            >
                              {tc.cancel}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveNoteEdit(n.id)}
                              className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {tc.save}
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-slate-800 whitespace-pre-wrap">{n.body}</p>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[10px] text-slate-500">
                              {n.authorEmail} - {n.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                            <div className="flex items-center gap-1">
                              {confirmDeleteNoteId === n.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteNote(n.id)}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    {locale === 'pt-BR' ? 'Confirmar' : locale === 'es' ? 'Confirmar' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteNoteId(null)}
                                    className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] cursor-pointer"
                                  >
                                    {tc.cancel}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(n.id);
                                      setEditingNoteBody(n.body);
                                    }}
                                    title={locale === 'pt-BR' ? 'Editar nota' : locale === 'es' ? 'Editar nota' : 'Edit note'}
                                    className="p-0.5 text-slate-500 hover:text-blue-600 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteNoteId(n.id)}
                                    title={locale === 'pt-BR' ? 'Excluir nota' : locale === 'es' ? 'Eliminar nota' : 'Delete note'}
                                    className="p-0.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rightTab === 'tasks' && (
              <div className="space-y-3">
                <form onSubmit={(e) => void handleAddTask(e)} className="space-y-2">
                  <input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder={
                      locale === 'pt-BR'
                        ? 'Título da nova tarefa...'
                        : locale === 'es'
                          ? 'Título de la nueva tarea...'
                          : 'New task title...'
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                  <button type="submit" className="w-full py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer">
                    {locale === 'pt-BR'
                      ? 'Adicionar Tarefa'
                      : locale === 'es'
                        ? 'Agregar Tarea'
                        : 'Add Task'}
                  </button>
                </form>
                <div className="space-y-2">
                  {tasks.map((tk) => (
                    <div key={tk.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => void handleToggleTask(tk)}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <Check className={`w-3.5 h-3.5 shrink-0 ${tk.status === 'completed' ? 'text-emerald-600' : 'text-slate-300'}`} />
                        <div className="min-w-0">
                          <div className={`font-medium truncate ${tk.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                            {tk.title}
                          </div>
                          <div className="text-[10px] text-slate-500">{tk.dueDate}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(tk.id)}
                        title={locale === 'pt-BR' ? 'Excluir tarefa' : locale === 'es' ? 'Eliminar tarea' : 'Delete task'}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(rightTab === 'appointments' || rightTab === 'documents' || rightTab === 'payments' || rightTab === 'associations') && (
              <div className="p-4 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-slate-500 text-center">
                {rightTab === 'associations' && company
                  ? `${company.companyName} (${company.domainName})`
                  : locale === 'pt-BR'
                    ? `${t.rightTabs[rightTab]} sincronizados automaticamente com os demais módulos.`
                    : locale === 'es'
                      ? `${t.rightTabs[rightTab]} sincronizados automáticamente con los demás módulos.`
                      : `${t.rightTabs[rightTab]} synced automatically across CRM modules.`}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
