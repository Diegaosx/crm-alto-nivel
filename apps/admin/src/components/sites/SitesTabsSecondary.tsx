import React, { useEffect, useMemo, useState } from 'react';
import {
  CHAT_WIDGET_MODES,
  ChatWidgetMode,
  CrmBlogPost,
  CrmCaptureAsset,
  CrmCaptureSubmission,
  CrmChatWidgetConfig,
  CrmClientPortalConfig,
  CrmCustomDomain,
  CrmQrCode,
  CrmSiteAsset,
  CrmUrlRedirect,
  CrmWordpressSite,
  Locale,
  getCrmS10Translations,
} from '@kore-base/shared';
import {
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  MessageSquare,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../api';

export type QrCodeWithSvg = CrmQrCode & { svg: string };

interface CommonProps {
  apiBase: string;
  headers: Record<string, string>;
  locale: Locale;
  showToast: (kind: 'ok' | 'error', text: string) => void;
}

export interface SiteAnalyticsTotals {
  views: number;
  uniqueViews: number;
  optIns: number;
  salesCount: number;
  revenueCents: number;
  conversionRate: number;
  epvCents: number;
}

export const SitesAnalyticsTab: React.FC<{
  locale: Locale;
  totals: SiteAnalyticsTotals | null;
  sites: CrmSiteAsset[];
}> = ({ locale, totals, sites }) => {
  const fmtMoney = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  return (
    <div className="space-y-4">
      {totals && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            [L('Visitas', 'Vistas', 'Views'), totals.views],
            [L('Visitas Únicas', 'Vistas Únicas', 'Unique Views'), totals.uniqueViews],
            ['Opt-Ins', totals.optIns],
            [L('Taxa Conv.', 'Tasa Conv.', 'Conv. Rate'), `${totals.conversionRate}%`],
            [L('Vendas', 'Ventas', 'Sales'), totals.salesCount],
            [L('Receita', 'Ingresos', 'Revenue'), fmtMoney(totals.revenueCents)],
            ['EPV', fmtMoney(totals.epvCents)],
          ].map(([label, val]) => (
            <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">{label}</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{val}</div>
            </div>
          ))}
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 text-xs font-bold text-slate-800">
          <BarChart3 className="w-4 h-4 text-blue-600" />
          <span>
            {L(
              'Desempenho por Site',
              'Rendimiento por Sitio',
              'Site Performance Breakdown'
            )}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Nome' : locale === 'es' ? 'Nombre' : 'Name'}</th>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Tipo' : locale === 'es' ? 'Tipo' : 'Type'}</th>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Domínio' : locale === 'es' ? 'Dominio' : 'Domain'}</th>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Visitas' : locale === 'es' ? 'Vistas' : 'Views'}</th>
                <th className="px-4 py-2.5">Opt-Ins</th>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Vendas' : locale === 'es' ? 'Ventas' : 'Sales'}</th>
                <th className="px-4 py-2.5">{locale === 'pt-BR' ? 'Receita' : locale === 'es' ? 'Ingresos' : 'Revenue'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sites.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{s.name}</td>
                  <td className="px-4 py-2.5 uppercase text-[10px] text-slate-500">{s.siteKind}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{s.domain}</td>
                  <td className="px-4 py-2.5">{s.views}</td>
                  <td className="px-4 py-2.5">{s.optIns}</td>
                  <td className="px-4 py-2.5">{s.salesCount}</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    {fmtMoney(s.revenueCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const SitesBlogsTab: React.FC<
  CommonProps & { posts: CrmBlogPost[]; onRefresh: () => void }
> = ({ apiBase, headers, posts, onRefresh, showToast }) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Growth');
  const [excerpt, setExcerpt] = useState('');

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const res = await apiFetch(`${apiBase}/blogs`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: title.trim(), category: category.trim(), excerpt: excerpt.trim() }),
          });
          if (res.ok) {
            setTitle('');
            setExcerpt('');
            showToast('ok', 'Blog post draft created');
            onRefresh();
          } else {
            showToast('error', 'Failed to create blog post');
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Blog post title"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Category"
          className="w-32 px-3 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="text"
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
          placeholder="Short excerpt"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Post
        </button>
      </form>
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {posts.map((p) => (
          <div key={p.id} className="p-4 flex items-start justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-slate-900">{p.title}</div>
              <div className="text-slate-500 mt-0.5">
                /{p.slug} | {p.category} | {p.author}
              </div>
              {p.excerpt && <p className="text-slate-600 mt-1">{p.excerpt}</p>}
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                p.status === 'published'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {p.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SitesWordpressTab: React.FC<{ wpSites: CrmWordpressSite[] }> = ({ wpSites }) => (
  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
    {wpSites.map((wp) => (
      <div key={wp.id} className="p-4 flex items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-blue-600" />
            {wp.domain}
          </div>
          <div className="text-slate-500 mt-0.5">
            SSL: {wp.sslStatus} | Plugin: {wp.pluginConnected ? 'Connected' : 'Disconnected'}
            {wp.lastSyncAt ? ` | Last sync: ${new Date(wp.lastSyncAt).toLocaleString()}` : ''}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase">
          {wp.sslStatus}
        </span>
      </div>
    ))}
  </div>
);

export const SitesClientPortalTab: React.FC<
  CommonProps & {
    config: CrmClientPortalConfig | null;
    onUpdated: (cfg: CrmClientPortalConfig) => void;
  }
> = ({ apiBase, headers, locale, config, onUpdated, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [draft, setDraft] = useState<CrmClientPortalConfig | null>(config);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  if (!draft) return null;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await apiFetch(`${apiBase}/client-portal`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(draft),
        });
        if (res.ok) {
          const data = (await res.json()) as { config: CrmClientPortalConfig };
          onUpdated(data.config);
          showToast('ok', 'Client portal settings saved');
        } else {
          showToast('error', 'Failed to update client portal');
        }
      }}
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="space-y-1">
          <span className="font-semibold text-slate-700">{L('Nome da Marca', 'Nombre de la Marca', 'Brand Name')}</span>
          <input
            type="text"
            value={draft.brandName}
            onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-slate-700">{L('Domínio do Portal', 'Dominio del Portal', 'Portal Domain')}</span>
          <input
            type="text"
            value={draft.domain}
            onChange={(e) => setDraft({ ...draft, domain: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-slate-700">Primary Color</span>
          <div className="flex gap-2">
            <input
              type="color"
              value={draft.primaryColor}
              onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
              className="h-9 w-12 rounded border border-slate-200"
            />
            <input
              type="text"
              value={draft.primaryColor}
              onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 font-mono"
            />
          </div>
        </label>
      </div>

      <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
        {(['courses', 'communities', 'affiliates', 'invoices'] as const).map((perm) => (
          <label key={perm} className="flex items-center gap-2 cursor-pointer capitalize">
            <input
              type="checkbox"
              checked={draft.permissions[perm]}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  permissions: { ...draft.permissions, [perm]: e.target.checked },
                })
              }
            />
            <span>{perm}</span>
          </label>
        ))}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.brandedMobileApp}
            onChange={(e) => setDraft({ ...draft, brandedMobileApp: e.target.checked })}
          />
          <span>Branded Mobile App</span>
        </label>
      </div>

      <button
        type="submit"
        className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
      >
        {t.common.save}
      </button>
    </form>
  );
};

export const SitesCapturesTab: React.FC<
  CommonProps & {
    kind: 'form' | 'survey' | 'quiz';
    assets: CrmCaptureAsset[];
    submissions: CrmCaptureSubmission[];
    onRefresh: () => void;
    onOpenBuilder: (turboSiteId: string, view: string) => void;
  }
> = ({ apiBase, headers, locale, kind, assets, submissions, onRefresh, onOpenBuilder, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [name, setName] = useState('');

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const res = await apiFetch(`${apiBase}/captures/${kind}`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ name: name.trim() }),
          });
          if (res.ok) {
            setName('');
            showToast('ok', `Created ${kind}`);
            onRefresh();
          } else {
            showToast('error', `Failed to create ${kind}`);
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`New ${kind} name`}
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
        >
          Create {kind}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {assets.map((asset) => (
          <div key={asset.id} className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-slate-900">{asset.name}</div>
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase">
                {asset.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-600">
              <div>Views: <span className="font-semibold text-slate-900">{asset.views}</span></div>
              <div>Subs: <span className="font-semibold text-slate-900">{asset.submissionsCount}</span></div>
              {kind === 'survey' && (
                <div>Disqualified: <span className="font-semibold text-rose-600">{asset.disqualifiedCount}</span></div>
              )}
              {kind === 'quiz' && (
                <div>Avg Score: <span className="font-semibold text-blue-600">{asset.avgScore ?? 0}</span></div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenBuilder(asset.turboSiteId, `${kind}-builder`)}
              className="w-full py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-blue-100"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t.sites.openBuilder}
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
          Recent Submissions ({submissions.length})
        </div>
        {submissions.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No submissions recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {submissions.map((sub) => (
              <div key={sub.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{sub.contactName}</div>
                  <div className="text-slate-500">{sub.contactEmail}</div>
                </div>
                <div className="text-right">
                  {sub.score !== null && (
                    <div className="font-mono text-blue-700 font-semibold">Score: {sub.score}</div>
                  )}
                  <div className="text-[10px] text-slate-400">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const SitesChatWidgetTab: React.FC<
  CommonProps & {
    widget: CrmChatWidgetConfig | null;
    onUpdated: (w: CrmChatWidgetConfig) => void;
  }
> = ({ apiBase, headers, locale, widget, onUpdated, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [draft, setDraft] = useState<CrmChatWidgetConfig | null>(widget);

  useEffect(() => {
    setDraft(widget);
  }, [widget]);

  if (!draft) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await apiFetch(`${apiBase}/chat-widget`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              mode: draft.mode,
              brandColor: draft.brandColor,
              greetingMessage: draft.greetingMessage,
              position: draft.position,
              enabled: draft.enabled,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { widget: CrmChatWidgetConfig };
            onUpdated(data.widget);
            showToast('ok', 'Chat widget updated');
          } else {
            showToast('error', 'Failed to update chat widget');
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <MessageSquare className="w-4 h-4 text-blue-600" />
          <span>Widget Mode (5 Modes)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {CHAT_WIDGET_MODES.map((m: ChatWidgetMode) => (
            <button
              key={m}
              type="button"
              onClick={() => setDraft({ ...draft, mode: m })}
              className={`px-3 py-2 rounded-lg border font-semibold cursor-pointer ${
                draft.mode === m
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.chatWidgetModes[m]}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="font-semibold text-slate-700">
            {L('Mensagem de Boas-vindas', 'Mensaje de Bienvenida', 'Greeting Message')}
          </span>
          <input
            type="text"
            value={draft.greetingMessage}
            onChange={(e) => setDraft({ ...draft, greetingMessage: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">
              {L('Cor da Marca', 'Color de la Marca', 'Brand Color')}
            </span>
            <input
              type="color"
              value={draft.brandColor}
              onChange={(e) => setDraft({ ...draft, brandColor: e.target.value })}
              className="h-9 w-full rounded border border-slate-200"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">
              {L('Posição', 'Posición', 'Position')}
            </span>
            <select
              value={draft.position}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  position: e.target.value === 'bottom_left' ? 'bottom_left' : 'bottom_right',
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
            >
              <option value="bottom_right">
                {L('Inferior Direito', 'Inferior Derecho', 'Bottom Right')}
              </option>
              <option value="bottom_left">
                {L('Inferior Esquerdo', 'Inferior Izquierdo', 'Bottom Left')}
              </option>
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
          />
          <span>{L('Widget Habilitado', 'Widget Habilitado', 'Widget Enabled')}</span>
        </label>

        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
        >
          {t.common.save}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-900">
            {L('Código de Incorporação', 'Código de Inserción', 'Embed Snippet')}
          </span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(draft.embedSnippet);
              showToast('ok', L('Código copiado', 'Código copiado', 'Snippet copied'));
            }}
            className="px-2.5 py-1 rounded border border-slate-200 flex items-center gap-1 cursor-pointer hover:bg-slate-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy
          </button>
        </div>
        <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-[11px] overflow-x-auto whitespace-pre-wrap">
          {draft.embedSnippet}
        </pre>
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex justify-end">
          <div
            className="rounded-full px-4 py-2 text-white font-semibold shadow-md"
            style={{ backgroundColor: draft.brandColor }}
          >
            {t.chatWidgetModes[draft.mode]}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SitesQrCodesTab: React.FC<
  CommonProps & { qrCodes: QrCodeWithSvg[]; onRefresh: () => void }
> = ({ apiBase, headers, locale, qrCodes, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [fgColor, setFgColor] = useState('#0f172a');
  const [csvText, setCsvText] = useState('');
  const [showImport, setShowImport] = useState(false);

  const handleExportCsv = async () => {
    const res = await apiFetch(`${apiBase}/qr-codes/export.csv`, { headers });
    if (!res.ok) {
      showToast('error', 'Failed to export CSV');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qr-codes.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImport = async () => {
    const rows = csvText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [rowName, rowUrl, folder] = line.split(',').map((c) => c.trim());
        return { name: rowName, targetUrl: rowUrl, folder: folder || 'Bulk' };
      });
    const res = await apiFetch(`${apiBase}/qr-codes/bulk`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ rows }),
    });
    if (res.ok) {
      const data = (await res.json()) as { created: QrCodeWithSvg[]; skipped: number };
      showToast('ok', `Imported ${data.created.length}, skipped ${data.skipped}`);
      setCsvText('');
      setShowImport(false);
      onRefresh();
    } else {
      showToast('error', 'Bulk import failed');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim() || !targetUrl.trim()) return;
            const res = await apiFetch(`${apiBase}/qr-codes`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ name: name.trim(), targetUrl: targetUrl.trim(), fgColor }),
            });
            if (!res.ok) {
              showToast('error', 'Invalid target URL (http/https required)');
              return;
            }
            setName('');
            setTargetUrl('');
            showToast('ok', 'QR code created');
            onRefresh();
          }}
          className="flex flex-wrap gap-2 items-center"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="QR name"
            className="px-3 py-2 rounded-lg border border-slate-200"
          />
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://example.com/offer"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200"
          />
          <input
            type="color"
            value={fgColor}
            onChange={(e) => setFgColor(e.target.value)}
            className="h-9 w-10 rounded border border-slate-200"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            Create QR
          </button>
          <button
            type="button"
            onClick={() => setShowImport((p) => !p)}
            className="px-3 py-2 rounded-lg border border-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {t.sites.importCsv}
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="px-3 py-2 rounded-lg border border-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.sites.exportCsv}
          </button>
        </form>

        {showImport && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={3}
              placeholder="Menu QR,https://example.com/menu,Tables"
              className="w-full p-2.5 rounded-lg border border-slate-200 font-mono"
            />
            <button
              type="button"
              onClick={() => void handleBulkImport()}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              Run Bulk Import
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {qrCodes.map((qr) => (
          <div key={qr.id} className="bg-white border border-slate-200 rounded-xl p-4 flex gap-3 items-start">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.svg)}`}
              alt={qr.name}
              className="w-20 h-20 rounded border border-slate-200 bg-white shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-bold text-slate-900 flex items-center gap-1 truncate">
                <QrCode className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">{qr.name}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 truncate">/api/public/q/{qr.shortCode}</div>
              <div className="text-[11px] text-slate-500 truncate">{qr.targetUrl}</div>
              <div className="text-[11px] font-semibold text-slate-700">
                Scans: {qr.scansTotal} (Unique: {qr.scansUnique})
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SitesSettingsTab: React.FC<
  CommonProps & {
    domains: CrmCustomDomain[];
    redirects: CrmUrlRedirect[];
    onRefresh: () => void;
  }
> = ({ apiBase, headers, locale, domains, redirects, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [hostname, setHostname] = useState('');
  const [sourcePath, setSourcePath] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="font-bold text-slate-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>{L('Domínios Personalizados (DNS / SSL)', 'Dominios Personalizados (DNS / SSL)', 'Custom Domains (DNS / SSL)')}</span>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!hostname.trim()) return;
            const res = await apiFetch(`${apiBase}/settings/domains`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ hostname: hostname.trim(), recordType: 'CNAME' }),
            });
            if (res.ok) {
              setHostname('');
              showToast('ok', 'Domain added');
              onRefresh();
            } else {
              showToast('error', 'Invalid hostname');
            }
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            placeholder="lp.yourdomain.com"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 font-mono"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.sites.addDomain}
          </button>
        </form>
        <div className="divide-y divide-slate-100">
          {domains.map((d) => (
            <div key={d.id} className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold text-slate-900">{d.hostname}</div>
                <div className="text-[11px] text-slate-500">
                  {d.recordType} &rarr; {d.recordTarget}
                </div>
              </div>
              {d.sslStatus === 'verified' ? (
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  SSL Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch(`${apiBase}/settings/domains/${d.id}/verify`, {
                      method: 'POST',
                      headers,
                    });
                    if (res.ok) {
                      showToast('ok', 'DNS verified and SSL issued');
                      onRefresh();
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 text-[10px] font-bold cursor-pointer"
                >
                  {t.sites.verifyDns}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="font-bold text-slate-900">URL Redirects (301 / 302)</div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!sourcePath.trim() || !targetUrl.trim()) return;
            const res = await apiFetch(`${apiBase}/settings/redirects`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                sourcePath: sourcePath.trim(),
                targetUrl: targetUrl.trim(),
                statusCode,
              }),
            });
            if (!res.ok) {
              showToast('error', 'Invalid redirect target URL');
              return;
            }
            setSourcePath('');
            setTargetUrl('');
            showToast('ok', 'Redirect added');
            onRefresh();
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={sourcePath}
            onChange={(e) => setSourcePath(e.target.value)}
            placeholder="/old-path"
            className="w-28 px-2.5 py-2 rounded-lg border border-slate-200 font-mono"
          />
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="/new-path or https://..."
            className="flex-1 min-w-[140px] px-2.5 py-2 rounded-lg border border-slate-200 font-mono"
          />
          <select
            value={statusCode}
            onChange={(e) => setStatusCode(e.target.value === '302' ? 302 : 301)}
            className="px-2 py-2 rounded-lg border border-slate-200 bg-white"
          >
            <option value={301}>301</option>
            <option value={302}>302</option>
          </select>
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.sites.addRedirect}
          </button>
        </form>
        <div className="divide-y divide-slate-100">
          {redirects.map((r) => (
            <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
              <div className="font-mono text-[11px] truncate">
                <span className="font-semibold text-slate-900">{r.sourcePath}</span>{' '}
                <span className="text-slate-400">[{r.statusCode}]</span>{' '}
                <span className="text-blue-700">{r.targetUrl}</span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`${apiBase}/settings/redirects/${r.id}`, {
                    method: 'DELETE',
                    headers,
                  });
                  if (res.ok) {
                    showToast('ok', 'Redirect removed');
                    onRefresh();
                  }
                }}
                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                aria-label={t.common.delete}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
