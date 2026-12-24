import React, { useMemo, useState } from 'react';
import {
  AGENT_LOG_VIEWS,
  AI_USAGE_PERIODS,
  AgentLogView,
  AiUsagePeriod,
  CONTENT_AI_SOURCES,
  ContentAiSource,
  CrmAgentLogEntry,
  CrmAgentTemplateDef,
  CrmAiUsageOverview,
  CrmContentAiItem,
  Locale,
  getCrmS09Translations,
} from '@kore-base/shared';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface SharedTabProps {
  apiBase: string;
  headers: Record<string, string>;
  locale: Locale;
  showToast: (kind: 'ok' | 'error', text: string) => void;
}

// ============================================================================
// TAB 5: AGENT TEMPLATES
// ============================================================================
export const AgentTemplatesTab: React.FC<
  SharedTabProps & {
    templates: CrmAgentTemplateDef[];
    onInstalled: () => void;
  }
> = ({ apiBase, headers, locale, templates, onInstalled, showToast }) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [kind, setKind] = useState<'all' | 'voice_ai' | 'conversation_ai'>('all');
  const [pricing, setPricing] = useState<'all' | 'free' | 'paid'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (kind !== 'all' && tpl.kind !== kind) return false;
      if (pricing !== 'all' && tpl.pricing !== pricing) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.niche.toLowerCase().includes(q) ||
        tpl.useCase.toLowerCase().includes(q)
      );
    });
  }, [templates, kind, pricing, search]);

  const handleInstall = async (templateId: string) => {
    setBusyId(templateId);
    try {
      const res = await apiFetch(
        `${apiBase}/templates/${encodeURIComponent(templateId)}/install`,
        { method: 'POST', headers }
      );
      if (!res.ok) {
        showToast('error', L('Falha ao instalar modelo.', 'Error al instalar plantilla.', 'Failed to install template'));
        return;
      }
      showToast('ok', t.templates.installedMsg);
      onInstalled();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
          {(['all', 'voice_ai', 'conversation_ai'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                kind === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {k === 'all'
                ? L('Todos', 'Todos', 'All')
                : k === 'voice_ai'
                  ? L('Voz IA', 'Voz IA', 'Voice AI')
                  : L('Conversa IA', 'Conversación IA', 'Conversation AI')}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pricing}
            onChange={(e) => setPricing(e.target.value as 'all' | 'free' | 'paid')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="all">{L('Todos os preços', 'Todos los precios', 'All pricing')}</option>
            <option value="free">{t.templates.free}</option>
            <option value="paid">{t.templates.paid}</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.templates.searchPlaceholder}
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-56"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                  {tpl.kind === 'voice_ai' ? 'Voice AI' : 'Conversation AI'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    tpl.pricing === 'free'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {tpl.pricing === 'free' ? t.templates.free : t.templates.paid}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-2">{tpl.name}</h3>
              <p className="text-xs text-slate-600 mt-1">{tpl.description}</p>
              <div className="flex flex-wrap gap-1.5 mt-2.5 text-[10px] text-slate-500">
                <span className="px-1.5 py-0.5 rounded bg-slate-100">{tpl.niche}</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100">{tpl.useCase}</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100">
                  {tpl.installs.toLocaleString()} {L('instalações', 'instalaciones', 'installs')}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100">
                  {tpl.rating.toFixed(1)} / 5
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={busyId === tpl.id}
              onClick={() => void handleInstall(tpl.id)}
              className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.templates.installBtn}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// TAB 6: CONTENT AI
// ============================================================================
export const ContentAiTab: React.FC<
  SharedTabProps & {
    items: CrmContentAiItem[];
    totalWords: number;
    wordsPerDay: number;
    onRefresh: (kind: 'text' | 'image', source: ContentAiSource) => void;
  }
> = ({ apiBase, headers, locale, items, totalWords, wordsPerDay, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [kind, setKind] = useState<'text' | 'image'>('text');
  const [source, setSource] = useState<ContentAiSource>('all');
  const [prompt, setPrompt] = useState('');
  const [genSource, setGenSource] = useState<Exclude<ContentAiSource, 'all'>>('social_planner');
  const [variations, setVariations] = useState(2);
  const [busy, setBusy] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(`${apiBase}/content/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ kind, source: genSource, prompt: prompt.trim(), variations }),
      });
      if (!res.ok) {
        showToast('error', L('Falha ao gerar conteúdo.', 'Error al generar contenido.', 'Failed to generate content'));
        return;
      }
      setPrompt('');
      showToast('ok', L('Conteúdo gerado.', 'Contenido generado.', 'Content generated'));
      onRefresh(kind, source);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveItem = async (id: string) => {
    const res = await apiFetch(`${apiBase}/content/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ content: editingContent }),
    });
    if (!res.ok) {
      showToast('error', L('Falha ao atualizar item.', 'Error al actualizar elemento.', 'Failed to update item'));
      return;
    }
    setEditingItemId(null);
    setEditingContent('');
    showToast('ok', L('Conteúdo atualizado.', 'Contenido actualizado.', 'Content updated'));
    onRefresh(kind, source);
  };

  const handleDeleteItem = async (id: string) => {
    const res = await apiFetch(`${apiBase}/content/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      showToast('error', L('Falha ao excluir item.', 'Error al eliminar elemento.', 'Failed to delete item'));
      return;
    }
    setConfirmDeleteId(null);
    showToast('ok', L('Conteúdo excluído.', 'Contenido eliminado.', 'Content deleted'));
    onRefresh(kind, source);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">{t.contentAi.wordsGenerated}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {totalWords.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">{t.contentAi.wordsPerDay}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {wordsPerDay.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setKind('text');
                onRefresh('text', source);
              }}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                kind === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {t.contentAi.textTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('image');
                onRefresh('image', source);
              }}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                kind === 'image' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {t.contentAi.imageTab}
            </button>
          </div>
          <select
            value={source}
            onChange={(e) => {
              const next = e.target.value as ContentAiSource;
              setSource(next);
              onRefresh(kind, next);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            {CONTENT_AI_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleGenerate(e)}
        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
      >
        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span>{t.contentAi.generateBtn}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={genSource}
            onChange={(e) => setGenSource(e.target.value as Exclude<ContentAiSource, 'all'>)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            {CONTENT_AI_SOURCES.filter((s) => s !== 'all').map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={5}
            value={variations}
            onChange={(e) => setVariations(Number(e.target.value) || 1)}
            className="w-20 px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              kind === 'text'
                ? L('Descreva o texto, tom e público-alvo...', 'Describe el texto, tono y público...', 'Describe copy, tone and target audience...')
                : L('Descreva o briefing visual para Google Imagen 3...', 'Describe el brief visual para Google Imagen 3...', 'Describe visual brief for Google Imagen 3...')
            }
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <button
            type="submit"
            disabled={busy || !prompt.trim()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {t.contentAi.generateBtn}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {L('Nenhum item gerado ainda.', 'Aún no hay elementos generados.', 'No items generated yet.')}
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase text-slate-500">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100">{item.source}</span>
                  <span>{item.wordCount} {L('palavras', 'palabras', 'words')}</span>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-xs font-bold text-slate-900">{item.prompt}</div>
                {editingItemId === item.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      value={editingContent}
                      onChange={(e) => setEditingContent(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveItem(item.id)}
                        className="px-3 py-1 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingItemId(null)}
                        className="px-3 py-1 rounded border border-slate-200 text-xs cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 whitespace-pre-wrap">{item.content}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(item.content);
                    showToast('ok', L('Copiado', 'Copiado', 'Copied'));
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {t.contentAi.copyBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItemId(item.id);
                    setEditingContent(item.content);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                  title={L('Editar', 'Editar', 'Edit')}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {confirmDeleteId === item.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem(item.id)}
                      className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      {L('Confirmar', 'Confirmar', 'Confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded border border-slate-200 text-[10px] font-semibold cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                    title={L('Excluir', 'Eliminar', 'Delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ============================================================================
// TAB 7: AGENT LOGS
// ============================================================================
export const AgentLogsTab: React.FC<{
  locale: Locale;
  logs: CrmAgentLogEntry[];
  onFilterChange: (product: string, search: string) => void;
}> = ({ locale, logs, onFilterChange }) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [view, setView] = useState<AgentLogView>('sessions');
  const [product, setProduct] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<CrmAgentLogEntry | null>(null);

  const stats = useMemo(() => {
    const totalTokens = logs.reduce((s, l) => s + l.tokensUsed, 0);
    const totalCost = logs.reduce((s, l) => s + l.costCents, 0);
    const errors = logs.filter((l) => l.status === 'error').length;
    const escalated = logs.filter((l) => l.status === 'escalated').length;
    return { totalTokens, totalCost, errors, escalated };
  }, [logs]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {AGENT_LOG_VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.logs[v]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={product}
            onChange={(e) => {
              setProduct(e.target.value);
              onFilterChange(e.target.value, search);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="all">{L('Todos os produtos', 'Todos los productos', 'All products')}</option>
            <option value="voice_ai">{L('Voz IA', 'Voz IA', 'Voice AI')}</option>
            <option value="conversation_ai">{L('Conversa IA', 'Conversación IA', 'Conversation AI')}</option>
            <option value="managed_agent">{L('Agentes Gerenciados', 'Agentes Gestionados', 'Managed Agents')}</option>
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              onFilterChange(product, e.target.value);
            }}
            placeholder={t.logs.searchPlaceholder}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs w-56"
          />
        </div>
      </div>

      {view === 'metrics' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-semibold">{L('Sessões', 'Sesiones', 'Sessions')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{logs.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-semibold">{L('Total de Tokens', 'Total de Tokens', 'Total Tokens')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {stats.totalTokens.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-semibold">{L('Custo Total', 'Costo Total', 'Total Cost')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              ${(stats.totalCost / 100).toFixed(2)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-semibold">{L('Escalonados / Erros', 'Escalados / Errores', 'Escalated / Errors')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {stats.escalated} / {stats.errors}
            </div>
          </div>
        </div>
      )}

      {view === 'monitor' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-3 text-xs text-slate-700">
          <Activity className="w-5 h-5 text-emerald-600" />
          <div>
            <div className="font-bold text-slate-900">
              {L('Monitor em Tempo Real Saudável', 'Monitor en Tiempo Real Saludable', 'Runtime Monitor Healthy')}
            </div>
            <div className="text-slate-500 mt-0.5">
              {L('Sessões monitoradas:', 'Sesiones monitoreadas:', 'Active sessions monitored:')} {logs.length} |{' '}
              {L('Taxa de erro:', 'Tasa de error:', 'Error rate:')}{' '}
              {logs.length ? ((stats.errors / logs.length) * 100).toFixed(1) : '0.0'}%
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="px-4 py-2.5">{L('Agente', 'Agente', 'Agent')}</th>
              <th className="px-4 py-2.5">{L('Contato', 'Contacto', 'Contact')}</th>
              <th className="px-4 py-2.5">{L('Produto', 'Producto', 'Product')}</th>
              <th className="px-4 py-2.5">{L('Canal', 'Canal', 'Channel')}</th>
              <th className="px-4 py-2.5">Tokens</th>
              <th className="px-4 py-2.5">{L('Custo', 'Costo', 'Cost')}</th>
              <th className="px-4 py-2.5">{t.common.status}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((entry) => (
              <tr
                key={entry.id}
                onClick={() => setSelectedLog(entry)}
                className="hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2.5 font-semibold text-slate-900">{entry.agentName}</td>
                <td className="px-4 py-2.5 text-slate-700">{entry.contactName}</td>
                <td className="px-4 py-2.5 font-mono text-[11px]">{entry.product}</td>
                <td className="px-4 py-2.5">{entry.channel}</td>
                <td className="px-4 py-2.5">{entry.tokensUsed.toLocaleString()}</td>
                <td className="px-4 py-2.5">${(entry.costCents / 100).toFixed(2)}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      entry.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : entry.status === 'escalated'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {entry.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-5 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{selectedLog.agentName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedLog.contactName} | {selectedLog.channel} | {selectedLog.tokensUsed}{' '}
                  tokens | ${(selectedLog.costCents / 100).toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                {t.logs.transcriptTitle}
              </h4>
              <div className="space-y-2">
                {selectedLog.transcript.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg text-xs ${
                      m.role === 'user'
                        ? 'bg-slate-100 text-slate-800'
                        : m.role === 'assistant'
                          ? 'bg-blue-50 text-blue-900'
                          : 'bg-amber-50 text-amber-900 font-mono text-[11px]'
                    }`}
                  >
                    <span className="font-bold uppercase mr-1.5">{m.role}:</span>
                    {m.text}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                {t.logs.kbChunksTitle}
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                {selectedLog.retrievedChunks.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                {t.logs.toolCallsTitle}
              </h4>
              <div className="space-y-1.5">
                {selectedLog.toolCalls.map((tc, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{tc.name}</div>
                      <div className="text-slate-500">{tc.summary}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        tc.status === 'ok'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {tc.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// TAB 8: AI USAGE
// ============================================================================
export const AiUsageTab: React.FC<
  SharedTabProps & {
    usage: CrmAiUsageOverview | null;
    period: AiUsagePeriod;
    onPeriodChange: (period: AiUsagePeriod) => void;
    onUpdated: (usage: CrmAiUsageOverview) => void;
  }
> = ({ apiBase, headers, locale, usage, period, onPeriodChange, onUpdated, showToast }) => {
  const t = useMemo(() => getCrmS09Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitDollars, setLimitDollars] = useState('');
  const [planDraft, setPlanDraft] = useState<'pay_per_use' | 'unlimited'>('pay_per_use');

  const maxCost = useMemo(
    () => Math.max(1, ...(usage?.series.map((s) => s.costCents) ?? [1])),
    [usage]
  );

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dollars = Number(limitDollars);
    if (!Number.isFinite(dollars) || dollars < 0) return;
    const res = await apiFetch(`${apiBase}/usage/limit`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        spendingLimitCents: Math.round(dollars * 100),
        aiPlan: planDraft,
      }),
    });
    if (!res.ok) {
      showToast('error', L('Falha ao atualizar limite de gastos.', 'Error al actualizar límite de gasto.', 'Failed to update spending limit'));
      return;
    }
    const data = (await res.json()) as { usage: CrmAiUsageOverview };
    onUpdated(data.usage);
    setEditingLimit(false);
    showToast('ok', L('Limite de gastos de IA atualizado.', 'Límite de gasto de IA actualizado.', 'AI spending limit updated'));
  };

  if (!usage) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        {L('Carregando uso de IA...', 'Cargando uso de IA...', 'Loading AI Usage...')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">{t.usage.planLabel}</div>
          <div className="text-lg font-bold text-slate-900 mt-1 uppercase">{usage.plan}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">
            {L('Saldo da Carteira', 'Saldo de la Billetera', 'Wallet Balance')}
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            ${(usage.balanceCents / 100).toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">{t.usage.usageMonth}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            ${(usage.spentMonthCents / 100).toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-500">{t.usage.spendingLimit}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              ${(usage.spendingLimitCents / 100).toFixed(2)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setLimitDollars((usage.spendingLimitCents / 100).toFixed(2));
              setPlanDraft(usage.plan);
              setEditingLimit(true);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            {t.usage.editLimit}
          </button>
        </div>
      </div>

      {editingLimit && (
        <form
          onSubmit={(e) => void handleSaveLimit(e)}
          className="bg-white border border-blue-200 rounded-xl p-4 flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t.usage.spendingLimit} (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={limitDollars}
              onChange={(e) => setLimitDollars(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs w-40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t.usage.planLabel}
            </label>
            <select
              value={planDraft}
              onChange={(e) => setPlanDraft(e.target.value as 'pay_per_use' | 'unlimited')}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="pay_per_use">{L('Pagar por uso', 'Pago por uso', 'pay_per_use')}</option>
              <option value="unlimited">{L('Ilimitado', 'Ilimitado', 'unlimited')}</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            {t.usage.saveLimit}
          </button>
          <button
            type="button"
            onClick={() => setEditingLimit(false)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs cursor-pointer"
          >
            {t.common.cancel}
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {t.usage.setupTitle} ({usage.checklist.liveCount} {L('de 3 ativos', 'de 3 activos', 'of 3 live')})
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { title: 'Conversation AI', block: usage.checklist.conversationAi },
            { title: 'Voice AI', block: usage.checklist.voiceAi },
            { title: 'Managed Agents', block: usage.checklist.managedAgents },
          ].map((col) => (
            <div key={col.title} className="border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">{col.title}</span>
                <span className="text-[11px] font-semibold text-blue-700">
                  {col.block.done}/{col.block.total}
                </span>
              </div>
              <ul className="space-y-1.5">
                {col.block.steps.map((step) => (
                  <li key={step.id} className="flex items-center gap-2 text-xs text-slate-700">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        step.done ? 'text-emerald-600' : 'text-slate-300'
                      }`}
                    />
                    <span className={step.done ? 'line-through text-slate-400' : ''}>
                      {step.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">{t.usage.usageOverTime}</h3>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {AI_USAGE_PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPeriodChange(p)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold uppercase cursor-pointer ${
                  period === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 640 160" className="w-full h-44">
            {usage.series.map((pt, idx) => {
              const barW = Math.max(4, Math.floor(580 / Math.max(1, usage.series.length)) - 3);
              const x = 30 + idx * (580 / Math.max(1, usage.series.length));
              const h = Math.max(4, Math.round((pt.costCents / maxCost) * 120));
              const y = 135 - h;
              return (
                <g key={pt.date}>
                  <rect x={x} y={y} width={barW} height={h} rx={2} fill="#2563eb" opacity={0.88} />
                  <title>{`${pt.date}: $${(pt.costCents / 100).toFixed(2)} (${pt.tokens} tokens)`}</title>
                </g>
              );
            })}
            <line x1={25} y1={136} x2={615} y2={136} stroke="#cbd5e1" strokeWidth={1} />
          </svg>
        </div>
      </div>
    </div>
  );
};
