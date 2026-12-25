import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AiStudioAssetType,
  CrmAiStudioProject,
  Locale,
  getCrmS09Translations,
} from '@kore-base/shared';
import {
  CheckCircle2,
  Code2,
  Eye,
  Globe,
  Layers,
  Pencil,
  Plus,
  Rocket,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';

interface AiStudioViewProps {
  token: string;
  locationId: string;
  locale: Locale;
}

const ASSET_TYPES: AiStudioAssetType[] = [
  'funnel',
  'website',
  'workflow',
  'email_campaign',
  'form',
];

export const AiStudioView: React.FC<AiStudioViewProps> = ({ token, locationId, locale }) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [projects, setProjects] = useState<CrmAiStudioProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [assetType, setAssetType] = useState<AiStudioAssetType>('funnel');
  const [titleInput, setTitleInput] = useState('');
  const [instruction, setInstruction] = useState('');
  const [previewTab, setPreviewTab] = useState<'preview' | 'json'>('preview');
  const [creatingNew, setCreatingNew] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/ai-studio`;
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

  const loadProjects = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await apiFetch(`${apiBase}/projects`, { headers, signal });
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar projetos do AI Studio.'
              : locale === 'es'
                ? 'Error al cargar proyectos de AI Studio.'
                : 'Failed to load AI Studio projects.'
          );
        }
        const data = (await res.json()) as { projects: CrmAiStudioProject[] };
        if (signal?.aborted) return;
        setLoadError(null);
        setProjects(data.projects || []);
        setSelectedId((prev) => {
          if (prev && data.projects.some((p) => p.id === prev)) return prev;
          return data.projects[0]?.id ?? null;
        });
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar projetos.'
              : locale === 'es'
                ? 'Error de red al cargar proyectos.'
                : 'Network error while loading projects.'
          )
        );
      }
    },
    [apiBase, headers, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProjects(controller.signal);
    return () => controller.abort();
  }, [loadProjects]);

  const activeProject = useMemo(
    () => (creatingNew ? null : projects.find((p) => p.id === selectedId) ?? null),
    [creatingNew, projects, selectedId]
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(`${apiBase}/projects/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          assetType,
          title: titleInput.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('error', err.error || L('Falha na geração.', 'Error en la generación.', 'Generation failed'));
        return;
      }
      const data = (await res.json()) as { project: CrmAiStudioProject };
      setProjects((prev) => [data.project, ...prev]);
      setSelectedId(data.project.id);
      setCreatingNew(false);
      setPrompt('');
      setTitleInput('');
      showToast(
        'ok',
        data.project.turboStaticSynced
          ? t.studio.turboSyncedBadge
          : t.studio.localBlueprintBadge
      );
    } catch (err) {
      showToast(
        'error',
        getErrorMessage(err, L('Erro de rede na geração.', 'Error de red en la generación.', 'Network error during generation.'))
      );
    } finally {
      setBusy(false);
    }
  };

  const handleIterate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !instruction.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(`${apiBase}/projects/${encodeURIComponent(activeProject.id)}/iterate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ instruction: instruction.trim() }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('error', err.error || L('Falha ao iterar projeto.', 'Error al iterar proyecto.', 'Failed to iterate project.'));
        return;
      }
      const data = (await res.json()) as { project: CrmAiStudioProject };
      setProjects((prev) => prev.map((p) => (p.id === data.project.id ? data.project : p)));
      setInstruction('');
    } catch (err) {
      showToast(
        'error',
        getErrorMessage(err, L('Erro de rede ao iterar.', 'Error de red al iterar.', 'Network error while iterating.'))
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!activeProject || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(`${apiBase}/projects/${encodeURIComponent(activeProject.id)}/publish`, {
        method: 'POST',
        headers,
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('error', err.error || L('Falha ao publicar projeto.', 'Error al publicar proyecto.', 'Failed to publish project.'));
        return;
      }
      const data = (await res.json()) as { project: CrmAiStudioProject };
      setProjects((prev) => prev.map((p) => (p.id === data.project.id ? data.project : p)));
      showToast('ok', t.studio.publishedBadge);
    } catch (err) {
      showToast(
        'error',
        getErrorMessage(err, L('Erro de rede ao publicar.', 'Error de red al publicar.', 'Network error while publishing.'))
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRenameProject = async (projectId: string) => {
    const clean = editingTitle.trim();
    if (!clean) return;
    const res = await apiFetch(`${apiBase}/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title: clean }),
    });
    if (!res.ok) {
      showToast('error', L('Falha ao renomear projeto.', 'Error al renombrar proyecto.', 'Failed to rename project.'));
      return;
    }
    const data = (await res.json()) as { project: CrmAiStudioProject };
    setProjects((prev) => prev.map((p) => (p.id === data.project.id ? data.project : p)));
    setEditingProjectId(null);
    setEditingTitle('');
    showToast('ok', L('Projeto atualizado.', 'Proyecto actualizado.', 'Project updated.'));
  };

  const handleDeleteProject = async (projectId: string) => {
    const res = await apiFetch(`${apiBase}/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      showToast('error', L('Falha ao excluir projeto.', 'Error al eliminar proyecto.', 'Failed to delete project.'));
      return;
    }
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== projectId);
      setSelectedId((curr) => (curr === projectId ? next[0]?.id ?? null : curr));
      return next;
    });
    setConfirmDeleteId(null);
    showToast('ok', L('Projeto excluído.', 'Proyecto eliminado.', 'Project deleted.'));
  };

  return (
    <div className="space-y-4">
      {loadError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span className="font-medium">{loadError}</span>
          <button
            type="button"
            onClick={() => void loadProjects()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
          >
            {L('Tentar novamente', 'Reintentar', 'Retry')}
          </button>
        </div>
      )}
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

      <div className="flex flex-wrap items-start justify-between gap-3 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">{t.studio.title}</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
              Beta
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">{t.studio.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setCreatingNew(true)}
          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.studio.newProject.replace(/^\+\s*/, '')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left project rail */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-3 space-y-2 h-fit">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
            {L('Projetos', 'Proyectos', 'Projects')} ({projects.length})
          </div>
          {projects.map((p) => {
            const active = !creatingNew && p.id === activeProject?.id;
            const isEditing = editingProjectId === p.id;
            const isConfirming = confirmDeleteId === p.id;
            return (
              <div
                key={p.id}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition ${
                  active
                    ? 'bg-blue-50 border-blue-200 text-blue-900'
                    : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameProject(p.id);
                        if (e.key === 'Escape') setEditingProjectId(null);
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameProject(p.id)}
                      className="px-1.5 py-1 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProjectId(null)}
                      className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingNew(false);
                        setSelectedId(p.id);
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="text-xs font-semibold truncate">{p.title}</div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[10px] font-mono uppercase text-slate-500">
                          {p.assetType}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            p.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                    </button>
                    <div className="flex items-center justify-end gap-1 mt-1.5 pt-1.5 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProjectId(p.id);
                          setEditingTitle(p.title);
                        }}
                        className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                        title={L('Renomear', 'Renombrar', 'Rename')}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProject(p.id)}
                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-600 text-[10px] font-semibold cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="p-1 rounded hover:bg-rose-50 text-rose-500 cursor-pointer"
                          title={L('Excluir', 'Eliminar', 'Delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </aside>

        {/* Center composer / iteration chat */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 flex flex-col min-h-[520px]">
          {creatingNew || !activeProject ? (
            <form onSubmit={(e) => void handleGenerate(e)} className="space-y-4 flex-1 flex flex-col">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>{t.studio.newProject.replace(/^\+\s*/, '')}</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.common.name}
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder={
                    locale === 'pt-BR'
                      ? 'Título opcional'
                      : locale === 'es'
                        ? 'Título opcional'
                        : 'Optional title'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {locale === 'pt-BR'
                    ? 'Tipo de Ativo'
                    : locale === 'es'
                      ? 'Tipo de Activo'
                      : 'Asset Type'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ASSET_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setAssetType(type)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                        assetType === type
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 flex flex-col">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Prompt</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={t.studio.promptPlaceholder}
                  rows={6}
                  className="w-full flex-1 px-3 py-2.5 rounded-lg border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !prompt.trim()}
                className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{t.studio.generateBtn}</span>
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {activeProject.title}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {activeProject.assetType}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                        activeProject.turboStaticSynced
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      {activeProject.turboStaticSynced
                        ? t.studio.turboSyncedBadge
                        : t.studio.localBlueprintBadge}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[360px]">
                {activeProject.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-lg text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white ml-6'
                        : 'bg-slate-100 text-slate-800 mr-6'
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
              </div>

              <form onSubmit={(e) => void handleIterate(e)} className="pt-3 border-t border-slate-100 flex gap-2">
                <input
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder={t.studio.iteratePlaceholder}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={busy || !instruction.trim()}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.studio.sendBtn}</span>
                </button>
              </form>
            </>
          )}
        </section>

        {/* Right live preview / JSON */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-col min-h-[520px]">
          {!activeProject ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400 p-6">
              <Sparkles className="w-8 h-8 mb-2 opacity-50" />
              <p className="text-sm font-medium">{t.studio.subtitle}</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('preview')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      previewTab === 'preview'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {L('Prévia', 'Vista previa', 'Preview')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('json')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      previewTab === 'json'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>

                {activeProject.status === 'published' ? (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.studio.publishedBadge}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handlePublish()}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    {t.studio.publishBtn}
                  </button>
                )}
              </div>

              {previewTab === 'preview' ? (
                <div
                  className="mt-4 rounded-xl border border-slate-200 overflow-hidden flex-1"
                  style={{ backgroundColor: activeProject.palette.background || '#f8fafc' }}
                >
                  <div
                    className="p-6 text-white"
                    style={{
                      background: `linear-gradient(135deg, ${activeProject.palette.primary}, ${activeProject.palette.secondary})`,
                    }}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                      {activeProject.assetType}
                    </div>
                    <h2 className="text-xl font-bold mt-2">{activeProject.headline}</h2>
                    <p className="text-sm opacity-90 mt-2">{activeProject.subheadline}</p>
                    <div className="mt-4 inline-flex px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-bold shadow-sm">
                      {L('Começar Agora', 'Comenzar Ahora', 'Get Started')}
                    </div>
                  </div>
                  <div className="p-4 space-y-3">
                    {activeProject.sections.map((sec) => (
                      <div
                        key={sec.id}
                        className="bg-white border border-slate-200 rounded-lg p-3.5"
                      >
                        <div className="text-xs font-bold text-slate-900">{sec.heading}</div>
                        <p className="text-xs text-slate-600 mt-1">{sec.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <pre className="mt-4 flex-1 bg-slate-950 text-emerald-300 text-[11px] font-mono p-4 rounded-xl overflow-auto max-h-[430px]">
                  {JSON.stringify(activeProject.structuredJson, null, 2)}
                </pre>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
