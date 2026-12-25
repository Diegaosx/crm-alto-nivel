import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmMediaAsset,
  CrmMediaFolder,
  CrmMediaQuota,
  Locale,
  MediaFileKind,
  getCrmS11Translations,
} from '@kore-base/shared';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Folder,
  FolderPlus,
  Grid,
  Image,
  List,
  Music,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';

interface MediaStorageModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const MediaStorageModuleView: React.FC<MediaStorageModuleViewProps> = ({
  token,
  locationId,
  locale,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [folders, setFolders] = useState<CrmMediaFolder[]>([]);
  const [assets, setAssets] = useState<CrmMediaAsset[]>([]);
  const [quota, setQuota] = useState<CrmMediaQuota>({ usedBytes: 0, limitBytes: 1, fileCount: 0 });
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showTrash, setShowTrash] = useState(false);
  const [kindFilter, setKindFilter] = useState<'all' | MediaFileKind>('all');
  const [search, setSearch] = useState('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editingAssetName, setEditingAssetName] = useState('');
  const [editingAssetFolderId, setEditingAssetFolderId] = useState<string>('');
  const [confirmPermanentDeleteId, setConfirmPermanentDeleteId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/media-storage`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await apiFetch(`${apiBase}?trashed=${showTrash ? 'true' : 'false'}`, {
          headers,
          signal,
        });
        if (!res.ok) {
          throw new Error(
            locale === 'pt-BR'
              ? 'Falha ao carregar arquivos de mídia.'
              : locale === 'es'
                ? 'Error al cargar archivos multimedia.'
                : 'Failed to load media files.'
          );
        }
        const d = (await res.json()) as {
          folders: CrmMediaFolder[];
          assets: CrmMediaAsset[];
          quota: CrmMediaQuota;
        };
        if (signal?.aborted) return;
        setLoadError(null);
        setFolders(d.folders || []);
        setAssets(d.assets || []);
        setQuota(d.quota);
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            locale === 'pt-BR'
              ? 'Erro de rede ao carregar armazenamento de mídia.'
              : locale === 'es'
                ? 'Error de red al cargar almacenamiento multimedia.'
                : 'Network error while loading media storage.'
          )
        );
      }
    },
    [apiBase, headers, showTrash, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const filteredAssets = assets.filter((a) => {
    if (!showTrash && activeFolderId !== null && a.folderId !== activeFolderId) return false;
    if (kindFilter !== 'all' && a.kind !== kindFilter) return false;
    if (search.trim() && !a.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      try {
        const res = await apiFetch(`${apiBase}/upload`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            contentBase64: base64,
            folderId: activeFolderId,
          }),
        });
        if (res.ok) {
          showToast('ok', L('Arquivo enviado e verificado', 'Archivo subido y verificado', 'File uploaded and verified'));
          void load();
        } else {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          showToast('error', err.error || L('Envio rejeitado', 'Subida rechazada', 'Upload rejected'));
        }
      } catch (err) {
        showToast(
          'error',
          getErrorMessage(err, L('Erro de rede no upload', 'Error de red en la subida', 'Network error during upload'))
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const renderIcon = (kind: MediaFileKind) => {
    if (kind === 'image') return <Image className="w-5 h-5 text-blue-600" />;
    if (kind === 'video') return <Video className="w-5 h-5 text-purple-600" />;
    if (kind === 'audio') return <Music className="w-5 h-5 text-amber-600" />;
    return <FileText className="w-5 h-5 text-slate-600" />;
  };

  const quotaPct = Math.min(100, Math.round((quota.usedBytes / Math.max(1, quota.limitBytes)) * 100));

  return (
    <div className="space-y-4 text-xs">
      {loadError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-rose-800 flex items-center justify-between gap-3"
        >
          <span className="font-medium">{loadError}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
          >
            {L('Tentar novamente', 'Reintentar', 'Retry')}
          </button>
        </div>
      )}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg font-semibold flex items-center gap-2 ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              locale === 'pt-BR'
                ? 'Buscar arquivos...'
                : locale === 'es'
                  ? 'Buscar archivos...'
                  : 'Search files...'
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 w-44"
          />
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | MediaFileKind)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            <option value="all">
              {locale === 'pt-BR' ? 'Todos os tipos' : locale === 'es' ? 'Todos los tipos' : 'All types'}
            </option>
            <option value="image">
              {locale === 'pt-BR' ? 'Imagens' : locale === 'es' ? 'Imágenes' : 'Images'}
            </option>
            <option value="video">
              {locale === 'pt-BR' ? 'Vídeos' : locale === 'es' ? 'Videos' : 'Videos'}
            </option>
            <option value="audio">
              {locale === 'pt-BR' ? 'Áudio' : locale === 'es' ? 'Audio' : 'Audio'}
            </option>
            <option value="document">
              {locale === 'pt-BR' ? 'Documentos' : locale === 'es' ? 'Documentos' : 'Documents'}
            </option>
          </select>
          <button
            type="button"
            onClick={() => setShowTrash((p) => !p)}
            className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1 cursor-pointer ${
              showTrash ? 'bg-rose-50 border-rose-200 text-rose-700' : 'border-slate-200 text-slate-600'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.labels.trash}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            className="p-2 rounded-lg border border-slate-200 cursor-pointer"
            aria-label="Toggle view"
          >
            {viewMode === 'grid' ? <List className="w-4 h-4" /> : <Grid className="w-4 h-4" />}
          </button>
          <label className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{t.labels.uploadFile}</span>
            <input
              type="file"
              className="hidden"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      </div>

      {/* Quota Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="font-semibold text-slate-700">
            {L('Cota de Armazenamento', 'Cuota de Almacenamiento', 'Storage Quota')} ({quota.fileCount} {L('arquivos', 'archivos', 'files')})
          </span>
          <span className="font-mono text-slate-500">
            {formatBytes(quota.usedBytes)} / {formatBytes(quota.limitBytes)} ({quotaPct}%)
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full bg-blue-600 rounded-full" style={{ width: `${quotaPct}%` }} />
        </div>
      </div>

      {/* Folders */}
      {!showTrash && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveFolderId(null)}
            className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
              activeFolderId === null ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'
            }`}
          >
            {L('Todos os Arquivos', 'Todos los Archivos', 'All Files')}
          </button>
          {folders.map((f) =>
            editingFolderId === f.id ? (
              <div key={f.id} className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1">
                <input
                  type="text"
                  value={editingFolderName}
                  onChange={(e) => setEditingFolderName(e.target.value)}
                  className="w-28 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!editingFolderName.trim()) return;
                    const res = await apiFetch(`${apiBase}/folders/${f.id}`, {
                      method: 'PATCH',
                      headers,
                      body: JSON.stringify({ name: editingFolderName.trim() }),
                    });
                    if (res.ok) {
                      const d = (await res.json()) as { folder: CrmMediaFolder };
                      setFolders(folders.map((x) => (x.id === f.id ? d.folder : x)));
                      setEditingFolderId(null);
                      showToast('ok', L('Pasta renomeada', 'Carpeta renombrada', 'Folder renamed'));
                    }
                  }}
                  className="p-0.5 text-emerald-600 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingFolderId(null)}
                  className="p-0.5 text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div
                key={f.id}
                className={`flex items-center rounded-lg border overflow-hidden ${
                  activeFolderId === f.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveFolderId(f.id)}
                  className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Folder className="w-3.5 h-3.5" />
                  {f.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingFolderId(f.id);
                    setEditingFolderName(f.name);
                  }}
                  className={`p-1.5 cursor-pointer ${activeFolderId === f.id ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`}
                  aria-label={L('Renomear pasta', 'Renombrar carpeta', 'Rename folder')}
                >
                  <Pencil className="w-3 h-3" />
                </button>
                {confirmDeleteFolderId === f.id ? (
                  <div className="flex items-center gap-1 pr-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/folders/${f.id}`, { method: 'DELETE', headers });
                        if (res.ok) {
                          if (activeFolderId === f.id) setActiveFolderId(null);
                          setConfirmDeleteFolderId(null);
                          showToast('ok', L('Pasta excluída', 'Carpeta eliminada', 'Folder deleted'));
                          void load();
                        }
                      }}
                      className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      {L('Confirmar', 'Confirmar', 'Confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFolderId(null)}
                      className="p-0.5 text-slate-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFolderId(f.id)}
                    className={`pr-2 pl-0.5 py-1.5 cursor-pointer ${activeFolderId === f.id ? 'text-rose-300 hover:text-rose-100' : 'text-rose-500 hover:text-rose-700'}`}
                    aria-label={L('Excluir pasta', 'Eliminar carpeta', 'Delete folder')}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newFolderName.trim()) return;
              const res = await apiFetch(`${apiBase}/folders`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newFolderName.trim() }),
              });
              if (res.ok) {
                setNewFolderName('');
                showToast('ok', L('Pasta criada', 'Carpeta creada', 'Folder created'));
                void load();
              }
            }}
            className="flex gap-1"
          >
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={t.labels.newFolder}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 w-32 bg-white"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
              aria-label={t.labels.newFolder}
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Assets */}
      {filteredAssets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          {showTrash
            ? L('A lixeira está vazia.', 'La papelera está vacía.', 'Trash is empty.')
            : L('Nenhum arquivo corresponde aos filtros.', 'Ningún archivo coincide con los filtros.', 'No media assets match your filters.')}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {filteredAssets.map((a) => (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="h-20 rounded-lg bg-slate-50 flex items-center justify-center">
                {renderIcon(a.kind)}
              </div>
              {editingAssetId === a.id ? (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={editingAssetName}
                    onChange={(e) => setEditingAssetName(e.target.value)}
                    className="w-full px-2 py-1 rounded border border-slate-300"
                  />
                  <select
                    value={editingAssetFolderId}
                    onChange={(e) => setEditingAssetFolderId(e.target.value)}
                    className="w-full px-2 py-1 rounded border border-slate-300 bg-white"
                  >
                    <option value="">{L('Sem pasta', 'Sin carpeta', 'No folder')}</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!editingAssetName.trim()) return;
                        const res = await apiFetch(`${apiBase}/${a.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({
                            name: editingAssetName.trim(),
                            folderId: editingAssetFolderId || null,
                          }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { asset: CrmMediaAsset };
                          setAssets(assets.map((x) => (x.id === a.id ? d.asset : x)));
                          setEditingAssetId(null);
                          showToast('ok', L('Arquivo atualizado', 'Archivo actualizado', 'Asset updated'));
                        }
                      }}
                      className="flex-1 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      {L('Salvar', 'Guardar', 'Save')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingAssetId(null)}
                      className="px-2 py-1 rounded border border-slate-200 cursor-pointer"
                    >
                      {L('Cancelar', 'Cancelar', 'Cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="font-bold text-slate-900 truncate">{a.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {formatBytes(a.sizeBytes)} | {a.mimeType}
                  </div>
                </div>
              )}
              <div className="flex gap-1.5">
                {!showTrash ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(a.cdnUrl);
                        showToast('ok', L('Link CDN copiado', 'Enlace CDN copiado', 'CDN link copied'));
                      }}
                      className="flex-1 py-1 rounded border border-slate-200 font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {t.labels.getLink}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAssetId(a.id);
                        setEditingAssetName(a.name);
                        setEditingAssetFolderId(a.folderId || '');
                      }}
                      className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                      aria-label={L('Renomear ou mover', 'Renombrar o mover', 'Rename or move')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`${apiBase}/${a.id}/trash`, { method: 'POST', headers });
                        showToast('ok', L('Movido para a lixeira', 'Movido a la papelera', 'Moved to trash'));
                        void load();
                      }}
                      className="p-1.5 rounded border border-slate-200 text-rose-600 cursor-pointer"
                      aria-label={L('Mover para lixeira', 'Mover a la papelera', 'Move to trash')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`${apiBase}/${a.id}/restore`, { method: 'POST', headers });
                        showToast('ok', L('Arquivo restaurado', 'Archivo restaurado', 'Asset restored'));
                        void load();
                      }}
                      className="flex-1 py-1 rounded bg-emerald-600 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t.labels.restore}
                    </button>
                    {confirmPermanentDeleteId === a.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiFetch(`${apiBase}/${a.id}`, { method: 'DELETE', headers });
                            if (res.ok) {
                              setConfirmPermanentDeleteId(null);
                              showToast('ok', L('Excluído permanentemente', 'Eliminado permanentemente', 'Permanently deleted'));
                              void load();
                            }
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          {L('Confirmar', 'Confirmar', 'Confirm')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPermanentDeleteId(null)}
                          className="px-1.5 py-1 rounded border border-slate-200 text-[10px] cursor-pointer"
                        >
                          {L('Cancelar', 'Cancelar', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmPermanentDeleteId(a.id)}
                        className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label={L('Excluir permanentemente', 'Eliminar permanentemente', 'Delete permanently')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filteredAssets.map((a) => (
            <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {renderIcon(a.kind)}
                <span className="font-semibold text-slate-900 truncate">{a.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-slate-500">{formatBytes(a.sizeBytes)}</span>
                {!showTrash ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(a.cdnUrl);
                        showToast('ok', L('Link CDN copiado', 'Enlace CDN copiado', 'CDN link copied'));
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 font-semibold cursor-pointer"
                    >
                      {t.labels.getLink}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`${apiBase}/${a.id}/trash`, { method: 'POST', headers });
                        void load();
                      }}
                      className="p-1.5 rounded border border-slate-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`${apiBase}/${a.id}/restore`, { method: 'POST', headers });
                      void load();
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    {t.labels.restore}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
