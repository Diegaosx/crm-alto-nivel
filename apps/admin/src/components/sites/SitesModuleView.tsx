import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmBlogPost,
  CrmCaptureAsset,
  CrmCaptureSubmission,
  CrmChatWidgetConfig,
  CrmClientPortalConfig,
  CrmCustomDomain,
  CrmSiteAsset,
  CrmUrlRedirect,
  CrmWordpressSite,
  FUNNEL_INNER_TABS,
  FunnelInnerTab,
  Locale,
  SitesTabKey,
  getCrmS10Translations,
} from '@kore-base/shared';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Layers,
  LayoutTemplate,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Trophy,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import {
  QrCodeWithSvg,
  SiteAnalyticsTotals,
  SitesAnalyticsTab,
  SitesBlogsTab,
  SitesCapturesTab,
  SitesChatWidgetTab,
  SitesClientPortalTab,
  SitesQrCodesTab,
  SitesSettingsTab,
  SitesWordpressTab,
} from './SitesTabsSecondary';

interface SitesModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
  forceTab?: SitesTabKey;
}

interface TemplateItem {
  id: string;
  name: string;
  type: string;
  category?: string;
}

interface BridgeStatus {
  configured: boolean;
  connected: boolean;
  error?: string;
}

function resolveTab(subPath: string): SitesTabKey {
  if (subPath.startsWith('/funnels-websites/websites')) return 'websites';
  if (subPath.startsWith('/funnels-websites/stores')) return 'stores';
  if (subPath.startsWith('/funnels-websites/webinars')) return 'webinars';
  if (subPath.startsWith('/analytics')) return 'analytics';
  if (subPath.startsWith('/blogs')) return 'blogs';
  if (subPath.startsWith('/wordpress')) return 'wordpress';
  if (subPath.startsWith('/funnels-websites/client-portal')) return 'client_portal';
  if (subPath.startsWith('/form-builder')) return 'forms';
  if (subPath.startsWith('/survey-builder')) return 'surveys';
  if (subPath.startsWith('/quiz-builder')) return 'quizzes';
  if (subPath.startsWith('/funnels-websites/chat-widget')) return 'chat_widget';
  if (subPath.startsWith('/qr-codes')) return 'qr_codes';
  if (subPath.startsWith('/settings/domain')) return 'settings';
  return 'funnels';
}

const SITE_TAB_TO_KIND: Partial<Record<SitesTabKey, CrmSiteAsset['siteKind']>> = {
  funnels: 'funnel',
  websites: 'website',
  stores: 'store',
  webinars: 'webinar',
};

export function isSafeTurboEmbedUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const allowedOrigins = new Set<string>(['https://turbo-static.hubagy.com']);
    if (typeof window !== 'undefined' && window.location?.origin) {
      allowedOrigins.add(window.location.origin);
    }
    const configured = ((import.meta.env.VITE_TURBO_STATIC_ORIGIN as string | undefined) || '')
      .trim()
      .replace(/\/+$/, '');
    if (configured) {
      try {
        allowedOrigins.add(new URL(configured).origin);
      } catch {
        // ignore invalid configured origin
      }
    }
    if (allowedOrigins.has(parsed.origin)) return true;
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.hubagy.com')) {
      return true;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const SitesModuleView: React.FC<SitesModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  forceTab,
}) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = useCallback(
    (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en),
    [locale]
  );

  const [activeTab, setActiveTab] = useState<SitesTabKey>(() => forceTab ?? resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [sites, setSites] = useState<CrmSiteAsset[]>([]);
  const [newSiteName, setNewSiteName] = useState('');
  const [selectedFunnelId, setSelectedFunnelId] = useState<string | null>(null);
  const [funnelInnerTab, setFunnelInnerTab] = useState<FunnelInnerTab>('steps');
  const [newStepName, setNewStepName] = useState('');
  const [newStepPath, setNewStepPath] = useState('');

  // Site inline edit / delete state
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [editSiteDraft, setEditSiteDraft] = useState({ name: '', domain: '', seoTitle: '' });
  const [confirmDeleteSiteId, setConfirmDeleteSiteId] = useState<string | null>(null);

  // Step inline edit / delete state
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepDraft, setEditStepDraft] = useState({ name: '', path: '', kind: 'optin' });
  const [confirmDeleteStepId, setConfirmDeleteStepId] = useState<string | null>(null);

  // Template library modal state
  const [templateModal, setTemplateModal] = useState<{
    open: boolean;
    kind: 'funnel' | 'website' | 'store' | 'webinar' | 'form' | 'survey' | 'quiz';
    source: string;
    items: TemplateItem[];
    loading: boolean;
    selectedId: string | null;
    customName: string;
    cloning: boolean;
  } | null>(null);

  // Bridge connection status
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [checkingBridge, setCheckingBridge] = useState(false);

  const [analyticsTotals, setAnalyticsTotals] = useState<SiteAnalyticsTotals | null>(null);
  const [analyticsSites, setAnalyticsSites] = useState<CrmSiteAsset[]>([]);
  const [blogs, setBlogs] = useState<CrmBlogPost[]>([]);
  const [wpSites, setWpSites] = useState<CrmWordpressSite[]>([]);
  const [portalConfig, setPortalConfig] = useState<CrmClientPortalConfig | null>(null);
  const [captureAssets, setCaptureAssets] = useState<CrmCaptureAsset[]>([]);
  const [captureSubs, setCaptureSubs] = useState<CrmCaptureSubmission[]>([]);
  const [chatWidget, setChatWidget] = useState<CrmChatWidgetConfig | null>(null);
  const [qrCodes, setQrCodes] = useState<QrCodeWithSvg[]>([]);
  const [domains, setDomains] = useState<CrmCustomDomain[]>([]);
  const [redirects, setRedirects] = useState<CrmUrlRedirect[]>([]);

  const [ssoModal, setSsoModal] = useState<{
    siteId: string;
    redirectUrl: string;
    ttlSeconds: number;
    remoteSynced: boolean;
  } | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/sites`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    setActiveTab(forceTab ?? resolveTab(activeSubPath));
  }, [activeSubPath, forceTab]);

  const checkBridgeStatus = useCallback(async () => {
    setCheckingBridge(true);
    try {
      const res = await apiFetch(`${apiBase}/bridge-status`, { headers });
      if (res.ok) {
        const d = (await res.json()) as BridgeStatus;
        setBridgeStatus(d);
      }
    } finally {
      setCheckingBridge(false);
    }
  }, [apiBase, headers]);

  useEffect(() => {
    void checkBridgeStatus();
  }, [checkBridgeStatus]);

  const loadCurrent = useCallback(
    async (tab: SitesTabKey) => {
      const kind = SITE_TAB_TO_KIND[tab];
      if (kind) {
        const res = await apiFetch(`${apiBase}/list?kind=${kind}`, { headers });
        if (res.ok) {
          const d = (await res.json()) as { sites: CrmSiteAsset[] };
          setSites(d.sites || []);
          if (kind === 'funnel' && d.sites?.length) {
            setSelectedFunnelId((prev) =>
              prev && d.sites.some((s) => s.id === prev) ? prev : d.sites[0].id
            );
          }
        }
        return;
      }
      if (tab === 'analytics') {
        const res = await apiFetch(`${apiBase}/analytics`, { headers });
        if (res.ok) {
          const d = (await res.json()) as { totals: SiteAnalyticsTotals; sites: CrmSiteAsset[] };
          setAnalyticsTotals(d.totals);
          setAnalyticsSites(d.sites || []);
        }
      } else if (tab === 'blogs') {
        const res = await apiFetch(`${apiBase}/blogs`, { headers });
        if (res.ok) setBlogs(((await res.json()) as { posts: CrmBlogPost[] }).posts || []);
      } else if (tab === 'wordpress') {
        const res = await apiFetch(`${apiBase}/wordpress`, { headers });
        if (res.ok) setWpSites(((await res.json()) as { sites: CrmWordpressSite[] }).sites || []);
      } else if (tab === 'client_portal') {
        const res = await apiFetch(`${apiBase}/client-portal`, { headers });
        if (res.ok) setPortalConfig(((await res.json()) as { config: CrmClientPortalConfig }).config);
      } else if (tab === 'forms' || tab === 'surveys' || tab === 'quizzes') {
        const capKind = tab === 'forms' ? 'form' : tab === 'surveys' ? 'survey' : 'quiz';
        const res = await apiFetch(`${apiBase}/captures/${capKind}`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            assets: CrmCaptureAsset[];
            submissions: CrmCaptureSubmission[];
          };
          setCaptureAssets(d.assets || []);
          setCaptureSubs(d.submissions || []);
        }
      } else if (tab === 'chat_widget') {
        const res = await apiFetch(`${apiBase}/chat-widget`, { headers });
        if (res.ok) setChatWidget(((await res.json()) as { widget: CrmChatWidgetConfig }).widget);
      } else if (tab === 'qr_codes') {
        const res = await apiFetch(`${apiBase}/qr-codes`, { headers });
        if (res.ok) setQrCodes(((await res.json()) as { qrCodes: QrCodeWithSvg[] }).qrCodes || []);
      } else if (tab === 'settings') {
        const res = await apiFetch(`${apiBase}/settings`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            domains: CrmCustomDomain[];
            redirects: CrmUrlRedirect[];
          };
          setDomains(d.domains || []);
          setRedirects(d.redirects || []);
        }
      }
    },
    [apiBase, headers]
  );

  useEffect(() => {
    void loadCurrent(activeTab);
  }, [activeTab, loadCurrent]);

  const handleOpenBuilder = async (siteId: string, targetView: string) => {
    const res = await apiFetch(`${apiBase}/sso`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        siteId,
        locale,
        targetView,
        parentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
      }),
    });
    if (!res.ok) {
      showToast(
        'error',
        L(
          'Não foi possível abrir o editor Turbo-Static',
          'No se pudo abrir el editor Turbo-Static',
          'Could not launch Turbo-Static builder'
        )
      );
      return;
    }
    const d = (await res.json()) as {
      session: { redirectUrl: string; ttlSeconds: number; remoteSynced: boolean };
    };
    setSsoModal({
      siteId,
      redirectUrl: d.session.redirectUrl,
      ttlSeconds: d.session.ttlSeconds,
      remoteSynced: d.session.remoteSynced,
    });
  };

  const openTemplateLibrary = async (
    kind: 'funnel' | 'website' | 'store' | 'webinar' | 'form' | 'survey' | 'quiz'
  ) => {
    setTemplateModal({
      open: true,
      kind,
      source: 'fallback',
      items: [],
      loading: true,
      selectedId: null,
      customName: '',
      cloning: false,
    });
    const res = await apiFetch(`${apiBase}/templates?type=${encodeURIComponent(kind)}`, { headers });
    if (!res.ok) {
      setTemplateModal((prev) => (prev ? { ...prev, loading: false } : null));
      showToast(
        'error',
        L(
          'Falha ao carregar biblioteca de templates',
          'Error al cargar biblioteca de plantillas',
          'Failed to load template library'
        )
      );
      return;
    }
    const data = (await res.json()) as { source?: string; templates?: TemplateItem[] };
    const list = data.templates || [];
    setTemplateModal((prev) =>
      prev
        ? {
            ...prev,
            loading: false,
            source: data.source || 'fallback',
            items: list,
            selectedId: list[0]?.id ?? null,
            customName: list[0]?.name ?? '',
          }
        : null
    );
  };

  const handleCloneTemplate = async () => {
    if (!templateModal || !templateModal.selectedId || !templateModal.customName.trim()) return;
    setTemplateModal((prev) => (prev ? { ...prev, cloning: true } : null));
    try {
      const res = await apiFetch(`${apiBase}/templates/clone`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          templateId: templateModal.selectedId,
          name: templateModal.customName.trim(),
          kind: templateModal.kind,
        }),
      });
      if (!res.ok) {
        showToast(
          'error',
          L(
            'Não foi possível clonar o template',
            'No se pudo clonar la plantilla',
            'Could not clone template'
          )
        );
        return;
      }
      showToast(
        'ok',
        L(
          'Ativo criado a partir do template',
          'Activo creado desde la plantilla',
          'Asset created from template'
        )
      );
      setTemplateModal(null);
      void loadCurrent(activeTab);
    } finally {
      setTemplateModal((prev) => (prev ? { ...prev, cloning: false } : null));
    }
  };

  const saveSiteEdit = async (siteId: string) => {
    if (!editSiteDraft.name.trim()) return;
    const res = await apiFetch(`${apiBase}/list/${siteId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        name: editSiteDraft.name.trim(),
        domain: editSiteDraft.domain.trim(),
        seoTitle: editSiteDraft.seoTitle.trim(),
      }),
    });
    if (res.ok) {
      setEditingSiteId(null);
      showToast('ok', L('Site atualizado', 'Sitio actualizado', 'Site updated'));
      void loadCurrent(activeTab);
    } else {
      showToast('error', L('Falha ao atualizar site', 'Error al actualizar sitio', 'Failed to update site'));
    }
  };

  const deleteSite = async (siteId: string) => {
    const res = await apiFetch(`${apiBase}/list/${siteId}`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      setConfirmDeleteSiteId(null);
      if (selectedFunnelId === siteId) setSelectedFunnelId(null);
      showToast('ok', L('Site excluído', 'Sitio eliminado', 'Site deleted'));
      void loadCurrent(activeTab);
    } else {
      showToast('error', L('Falha ao excluir site', 'Error al eliminar sitio', 'Failed to delete site'));
    }
  };

  const saveStepEdit = async (funnelId: string, stepId: string) => {
    if (!editStepDraft.name.trim()) return;
    const res = await apiFetch(`${apiBase}/list/${funnelId}/steps/${stepId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        name: editStepDraft.name.trim(),
        path: editStepDraft.path.trim() || '/step',
        kind: editStepDraft.kind,
      }),
    });
    if (res.ok) {
      setEditingStepId(null);
      showToast('ok', L('Etapa atualizada', 'Paso actualizado', 'Step updated'));
      void loadCurrent('funnels');
    } else {
      showToast('error', L('Falha ao atualizar etapa', 'Error al actualizar paso', 'Failed to update step'));
    }
  };

  const deleteStep = async (funnelId: string, stepId: string) => {
    const res = await apiFetch(`${apiBase}/list/${funnelId}/steps/${stepId}`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      setConfirmDeleteStepId(null);
      showToast('ok', L('Etapa removida', 'Paso eliminado', 'Step deleted'));
      void loadCurrent('funnels');
    } else {
      showToast('error', L('Falha ao remover etapa', 'Error al eliminar paso', 'Failed to delete step'));
    }
  };

  const activeKind = SITE_TAB_TO_KIND[activeTab];
  const selectedFunnel = sites.find((s) => s.id === selectedFunnelId) ?? sites[0] ?? null;

  const kindLabel = (k: CrmSiteAsset['siteKind']) => {
    if (k === 'funnel') return L('funil', 'embudo', 'funnel');
    if (k === 'website') return L('site', 'sitio web', 'website');
    if (k === 'store') return L('loja', 'tienda', 'store');
    return L('webinar', 'webinar', 'webinar');
  };

  return (
    <div className="space-y-4 w-full">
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

      {/* Turbo-Static Bridge Connection Status Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {bridgeStatus?.connected ? (
            <Wifi className="w-4 h-4 text-emerald-600" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-600" />
          )}
          <span className="font-semibold text-slate-800">Turbo-Static Bridge</span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
              bridgeStatus?.connected
                ? 'bg-emerald-50 text-emerald-700'
                : bridgeStatus?.configured
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {bridgeStatus?.connected
              ? L('Conectado', 'Conectado', 'Connected')
              : bridgeStatus?.configured
                ? L('Indisponível (Sandbox)', 'No disponible (Sandbox)', 'Unavailable (Sandbox)')
                : L('Modo Sandbox', 'Modo Sandbox', 'Sandbox Mode')}
          </span>
          <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
            HMAC-SHA256 · JWT SSO 60s
          </span>
        </div>
        <button
          type="button"
          onClick={() => void checkBridgeStatus()}
          disabled={checkingBridge}
          className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingBridge ? 'animate-spin' : ''}`} />
          {L('Verificar conexão', 'Verificar conexión', 'Check connection')}
        </button>
      </div>

      {/* Template Library Modal */}
      {templateModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-slate-900">
                  {L(
                    'Biblioteca de Templates Turbo-Static',
                    'Biblioteca de Plantillas Turbo-Static',
                    'Turbo-Static Template Library'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono uppercase">
                  {templateModal.source}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label={L('Fechar', 'Cerrar', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {templateModal.loading ? (
                <div className="py-10 text-center text-slate-500">
                  {L('Carregando templates...', 'Cargando plantillas...', 'Loading templates...')}
                </div>
              ) : templateModal.items.length === 0 ? (
                <div className="py-10 text-center text-slate-500">
                  {L(
                    'Nenhum template encontrado para esta categoria.',
                    'No se encontraron plantillas para esta categoría.',
                    'No templates found for this category.'
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
                    {templateModal.items.map((tpl) => {
                      const active = templateModal.selectedId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() =>
                            setTemplateModal((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    selectedId: tpl.id,
                                    customName: tpl.name,
                                  }
                                : null
                            )
                          }
                          className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-100'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-bold text-slate-900">{tpl.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                            <span>{tpl.category || tpl.type}</span>
                            <span className="font-mono text-[10px]">{tpl.id}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">
                      {L(
                        'Nome do novo ativo',
                        'Nombre del nuevo activo',
                        'New asset name'
                      )}
                    </span>
                    <input
                      type="text"
                      value={templateModal.customName}
                      onChange={(e) =>
                        setTemplateModal((prev) =>
                          prev ? { ...prev, customName: e.target.value } : null
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </label>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTemplateModal(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {L('Cancelar', 'Cancelar', 'Cancel')}
                </button>
                <button
                  type="button"
                  disabled={!templateModal.selectedId || !templateModal.customName.trim() || templateModal.cloning}
                  onClick={() => void handleCloneTemplate()}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {templateModal.cloning
                    ? L('Clonando...', 'Clonando...', 'Cloning...')
                    : L('Clonar Template', 'Clonar Plantilla', 'Clone Template')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Turbo-Static SSO Visual Builder Embed Modal */}
      {ssoModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-slate-900">{t.sites.embedActive}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px]">
                  TTL {ssoModal.ttlSeconds}s | {ssoModal.remoteSynced ? 'Turbo-Static SSO' : 'Sandbox Preview'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSsoModal(null)}
                className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                {t.sites.closeBuilder}
              </button>
            </div>
            <div className="flex-1 bg-slate-50 flex flex-col items-center justify-center p-4 text-xs text-slate-600">
              {ssoModal.remoteSynced ? (
                isSafeTurboEmbedUrl(ssoModal.redirectUrl) ? (
                  <iframe
                    title="Turbo-Static Visual Builder"
                    src={ssoModal.redirectUrl}
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    className="w-full h-full border border-slate-200 rounded-lg bg-white"
                  />
                ) : (
                  <div
                    role="alert"
                    className="max-w-lg text-center space-y-2 bg-rose-50 border border-rose-200 rounded-xl p-6 text-rose-800"
                  >
                    <div className="font-bold">
                      {L(
                        'URL de embed bloqueada por política de segurança',
                        'URL de inserción bloqueada por política de seguridad',
                        'Embed URL blocked by security policy'
                      )}
                    </div>
                    <p className="text-rose-700">
                      {L(
                        'Apenas origens confiáveis HTTP/HTTPS do Turbo-Static são permitidas no editor embutido.',
                        'Solo se permiten orígenes HTTP/HTTPS confiables de Turbo-Static en el editor integrado.',
                        'Only trusted HTTP/HTTPS Turbo-Static origins are permitted in the embedded builder.'
                      )}
                    </p>
                  </div>
                )
              ) : (
                <div className="max-w-lg text-center space-y-3 bg-white border border-slate-200 rounded-xl p-6">
                  <Globe className="w-8 h-8 text-blue-600 mx-auto" />
                  <div className="font-bold text-slate-900">
                    {L(
                      'Editor Turbo-Static pronto (?embed=crm&hide_chrome=1)',
                      'Editor Turbo-Static listo (?embed=crm&hide_chrome=1)',
                      'Turbo-Static Builder Ready (?embed=crm&hide_chrome=1)'
                    )}
                  </div>
                  <div className="font-mono text-[11px] bg-slate-100 p-2 rounded break-all">
                    {ssoModal.redirectUrl}
                  </div>
                  <p className="text-slate-500">
                    {L(
                      `Sessão JWT SSO de curta duração emitida (TTL ${ssoModal.ttlSeconds}s). Configure TURBO_STATIC_BASE_URL e TURBO_STATIC_CONTROL_KEY para streaming ao vivo.`,
                      `Sesión JWT SSO de corta duración emitida (TTL ${ssoModal.ttlSeconds}s). Configure TURBO_STATIC_BASE_URL y TURBO_STATIC_CONTROL_KEY para transmisión en vivo.`,
                      `Signed short-lived SSO session issued (TTL ${ssoModal.ttlSeconds}s). Configure TURBO_STATIC_BASE_URL and TURBO_STATIC_CONTROL_KEY for live visual canvas streaming.`
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeKind && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newSiteName.trim()) return;
              const res = await apiFetch(`${apiBase}/list`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ siteKind: activeKind, name: newSiteName.trim() }),
              });
              if (res.ok) {
                setNewSiteName('');
                showToast('ok', L(`Criado: ${kindLabel(activeKind)}`, `Creado: ${kindLabel(activeKind)}`, `Created ${activeKind}`));
                void loadCurrent(activeTab);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newSiteName}
              onChange={(e) => setNewSiteName(e.target.value)}
              placeholder={L(
                `Nome do novo ${kindLabel(activeKind)}`,
                `Nombre del nuevo ${kindLabel(activeKind)}`,
                `New ${activeKind} name`
              )}
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="button"
              onClick={() => void openTemplateLibrary(activeKind)}
              className="px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-blue-100"
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              {L('Usar Template', 'Usar Plantilla', 'Use Template')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {(activeKind === 'funnel'
                ? t.sites.newFunnel
                : activeKind === 'website'
                  ? t.sites.newWebsite
                  : activeKind === 'store'
                    ? t.sites.newStore
                    : t.sites.newWebinar
              ).replace(/^\+\s*/, '')}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sites.map((s) => {
              const isEditing = editingSiteId === s.id;
              const isConfirmDelete = confirmDeleteSiteId === s.id;
              return (
                <div
                  key={s.id}
                  onClick={() => !isEditing && activeKind === 'funnel' && setSelectedFunnelId(s.id)}
                  className={`bg-white border rounded-xl p-4 text-xs space-y-2.5 ${
                    activeKind === 'funnel' && selectedFunnel?.id === s.id
                      ? 'border-blue-600 ring-1 ring-blue-100'
                      : 'border-slate-200'
                  } ${!isEditing && activeKind === 'funnel' ? 'cursor-pointer' : ''}`}
                >
                  {isEditing ? (
                    <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editSiteDraft.name}
                        onChange={(e) => setEditSiteDraft({ ...editSiteDraft, name: e.target.value })}
                        placeholder={L('Nome', 'Nombre', 'Name')}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                      />
                      <input
                        type="text"
                        value={editSiteDraft.domain}
                        onChange={(e) => setEditSiteDraft({ ...editSiteDraft, domain: e.target.value })}
                        placeholder={L('Domínio', 'Dominio', 'Domain')}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                      />
                      <input
                        type="text"
                        value={editSiteDraft.seoTitle}
                        onChange={(e) => setEditSiteDraft({ ...editSiteDraft, seoTitle: e.target.value })}
                        placeholder={L('Título SEO', 'Título SEO', 'SEO Title')}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingSiteId(null)}
                          className="px-2.5 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                        >
                          {L('Cancelar', 'Cancelar', 'Cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveSiteEdit(s.id)}
                          className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {t.common.save}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{s.name}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">{s.domain}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            s.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {s.status === 'published' ? t.sites.published : t.sites.draft}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-600">
                        <span>{s.views} {L('visitas', 'vistas', 'views')}</span>
                        <span>{s.optIns} opt-ins</span>
                        <span className="font-semibold text-emerald-700">
                          ${(s.revenueCents / 100).toFixed(0)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void handleOpenBuilder(s.turboSiteId, `${s.siteKind}-editor`)}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-blue-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {t.sites.openBuilder}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = s.status === 'published' ? 'draft' : 'published';
                            const res = await apiFetch(`${apiBase}/list/${s.id}`, {
                              method: 'PATCH',
                              headers,
                              body: JSON.stringify({ status: nextStatus }),
                            });
                            if (res.ok) {
                              showToast(
                                'ok',
                                nextStatus === 'published'
                                  ? L('Site publicado', 'Sitio publicado', 'Site published')
                                  : L('Movido para rascunho', 'Movido a borrador', 'Moved to draft')
                              );
                              void loadCurrent(activeTab);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            s.status === 'published'
                              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {s.status === 'published'
                            ? L('Despublicar', 'Despublicar', 'Unpublish')
                            : t.sites.publish}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSiteId(s.id);
                            setEditSiteDraft({
                              name: s.name,
                              domain: s.domain,
                              seoTitle: s.seoTitle || '',
                            });
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          aria-label={L('Editar', 'Editar', 'Edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isConfirmDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void deleteSite(s.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSiteId(null)}
                              className="px-2 py-1 rounded border border-slate-200 text-[10px] cursor-pointer"
                            >
                              {L('Não', 'No', 'No')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSiteId(s.id)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* 6 Exact Inner GHL Funnel Tabs */}
          {activeKind === 'funnel' && selectedFunnel && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>{selectedFunnel.name}</span>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {FUNNEL_INNER_TABS.map((it) => (
                    <button
                      key={it}
                      type="button"
                      onClick={() => setFunnelInnerTab(it)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        funnelInnerTab === it
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {t.funnelInnerTabs[it]}
                    </button>
                  ))}
                </div>
              </div>

              {funnelInnerTab === 'steps' && (
                <div className="space-y-3">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newStepName.trim()) return;
                      const res = await apiFetch(`${apiBase}/list/${selectedFunnel.id}/steps`, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({
                          name: newStepName.trim(),
                          path: newStepPath.trim() || `/${newStepName.trim().toLowerCase().replace(/\s+/g, '-')}`,
                        }),
                      });
                      if (res.ok) {
                        setNewStepName('');
                        setNewStepPath('');
                        showToast('ok', L('Etapa adicionada', 'Paso añadido', 'Step added'));
                        void loadCurrent('funnels');
                      }
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="text"
                      value={newStepName}
                      onChange={(e) => setNewStepName(e.target.value)}
                      placeholder={L('Nome da etapa', 'Nombre del paso', 'Step name')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      type="text"
                      value={newStepPath}
                      onChange={(e) => setNewStepPath(e.target.value)}
                      placeholder="/step-path"
                      className="w-40 px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      {t.sites.addStep}
                    </button>
                  </form>

                  <div className="space-y-3">
                    {selectedFunnel.steps.map((step) => {
                      const isEditingStep = editingStepId === step.id;
                      const isDeletingStep = confirmDeleteStepId === step.id;
                      return (
                        <div key={step.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
                          {isEditingStep ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editStepDraft.name}
                                onChange={(e) =>
                                  setEditStepDraft({ ...editStepDraft, name: e.target.value })
                                }
                                className="px-2.5 py-1 rounded border border-slate-200"
                              />
                              <input
                                type="text"
                                value={editStepDraft.path}
                                onChange={(e) =>
                                  setEditStepDraft({ ...editStepDraft, path: e.target.value })
                                }
                                className="w-36 px-2.5 py-1 rounded border border-slate-200 font-mono"
                              />
                              <select
                                value={editStepDraft.kind}
                                onChange={(e) =>
                                  setEditStepDraft({ ...editStepDraft, kind: e.target.value })
                                }
                                className="px-2 py-1 rounded border border-slate-200 bg-white"
                              >
                                <option value="optin">optin</option>
                                <option value="sales">sales</option>
                                <option value="upsell">upsell</option>
                                <option value="downsell">downsell</option>
                                <option value="thank_you">thank_you</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => void saveStepEdit(selectedFunnel.id, step.id)}
                                className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                              >
                                {t.common.save}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStepId(null)}
                                className="px-2.5 py-1 rounded border border-slate-200 cursor-pointer"
                              >
                                {L('Cancelar', 'Cancelar', 'Cancel')}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {step.name}{' '}
                                <span className="font-mono text-slate-400 font-normal">{step.path}</span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                                  {step.kind}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStepId(step.id);
                                    setEditStepDraft({
                                      name: step.name,
                                      path: step.path,
                                      kind: step.kind,
                                    });
                                  }}
                                  className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                                  aria-label={L('Editar', 'Editar', 'Edit')}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {isDeletingStep ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void deleteStep(selectedFunnel.id, step.id)}
                                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      {L('Confirmar', 'Confirmar', 'Confirm')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStepId(null)}
                                      className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                                    >
                                      {L('Não', 'No', 'No')}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStepId(step.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    aria-label={t.common.delete}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {step.variants.map((v) => (
                              <div
                                key={v.id}
                                className={`p-2.5 rounded border flex items-center justify-between gap-2 ${
                                  v.isWinner ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'
                                }`}
                              >
                                <div>
                                  <div className="font-semibold text-slate-900 flex items-center gap-1">
                                    {v.isWinner && <Trophy className="w-3.5 h-3.5 text-emerald-600" />}
                                    {v.name} ({v.trafficPercent}%)
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {v.views} {L('visitas', 'vistas', 'views')} | {v.optIns} opt-ins | {v.sales} {L('vendas', 'ventas', 'sales')}
                                  </div>
                                </div>
                                {!v.isWinner && step.variants.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await apiFetch(
                                        `${apiBase}/list/${selectedFunnel.id}/steps/${step.id}/winner`,
                                        {
                                          method: 'POST',
                                          headers,
                                          body: JSON.stringify({ variantId: v.id }),
                                        }
                                      );
                                      if (res.ok) {
                                        showToast(
                                          'ok',
                                          L(
                                            `${v.name} definida como vencedora (100% tráfego)`,
                                            `${v.name} declarada ganadora (100% tráfico)`,
                                            `${v.name} declared winner (100% traffic)`
                                          )
                                        );
                                        void loadCurrent('funnels');
                                      }
                                    }}
                                    className="px-2 py-1 rounded bg-slate-900 text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    {t.sites.declareWinner}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {funnelInnerTab === 'stats' && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">{L('Visitas', 'Vistas', 'Views')}</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.views}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">{L('Visitas Únicas', 'Vistas Únicas', 'Unique Views')}</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.uniqueViews}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Opt-Ins</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.optIns}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">{L('Vendas', 'Ventas', 'Sales')}</div>
                    <div className="text-lg font-bold text-emerald-700">{selectedFunnel.salesCount}</div>
                  </div>
                </div>
              )}

              {funnelInnerTab === 'sales' && (
                <div className="p-4 rounded-lg bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {L('Receita Atribuída ao Funil', 'Ingresos Atribuidos al Embudo', 'Attributed Funnel Revenue')}
                    </div>
                    <div className="text-slate-500">
                      {selectedFunnel.salesCount} {L('transações sincronizadas', 'transacciones sincronizadas', 'total transactions synced')}
                    </div>
                  </div>
                  <div className="text-xl font-bold text-emerald-700">
                    ${(selectedFunnel.revenueCents / 100).toFixed(2)}
                  </div>
                </div>
              )}

              {funnelInnerTab === 'settings' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-700">
                      {L('Domínio', 'Dominio', 'Domain')}
                    </div>
                    <div className="font-mono mt-1">{selectedFunnel.domain}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-700">
                      {L('Título SEO', 'Título SEO', 'SEO Title')}
                    </div>
                    <div className="mt-1">{selectedFunnel.seoTitle || selectedFunnel.name}</div>
                  </div>
                </div>
              )}

              {funnelInnerTab === 'publishing' && (
                <div className="p-4 rounded-lg bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {L('Status de Publicação Edge', 'Estado de Publicación Edge', 'Edge Publishing Status')}
                    </div>
                    <div className="text-slate-500">
                      Turbo-Static ID: <span className="font-mono">{selectedFunnel.turboSiteId}</span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-bold uppercase text-[10px]">
                    {selectedFunnel.status}
                  </span>
                </div>
              )}

              {funnelInnerTab === 'security' && (
                <div className="p-4 rounded-lg bg-slate-50 space-y-1 text-slate-600">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-600" />
                    <span>
                      {L(
                        'Isolamento SSO e Frame-Ancestors Ativo',
                        'Aislamiento SSO y Frame-Ancestors Activo',
                        'Frame-Ancestors & SSO Isolation Enforced'
                      )}
                    </span>
                  </div>
                  <p>
                    {L(
                      'JWT SSO de curta duração (TTL 60s), isolamento estrito por locationId e CSP frame-ancestors restrito às origens autorizadas do CRM.',
                      'JWT SSO de corta duración (TTL 60s), aislamiento estricto por locationId y CSP frame-ancestors restringido a los orígenes autorizados del CRM.',
                      'Short-lived JWT SSO (TTL 60s), strict tenant scoping by locationId, and CSP frame-ancestors restricted to authorized CRM origins.'
                    )}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && (
        <SitesAnalyticsTab locale={locale} totals={analyticsTotals} sites={analyticsSites} />
      )}
      {activeTab === 'blogs' && (
        <SitesBlogsTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          posts={blogs}
          onRefresh={() => void loadCurrent('blogs')}
          showToast={showToast}
        />
      )}
      {activeTab === 'wordpress' && <SitesWordpressTab wpSites={wpSites} />}
      {activeTab === 'client_portal' && (
        <SitesClientPortalTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          config={portalConfig}
          onUpdated={setPortalConfig}
          showToast={showToast}
        />
      )}
      {(activeTab === 'forms' || activeTab === 'surveys' || activeTab === 'quizzes') && (
        <SitesCapturesTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          kind={activeTab === 'forms' ? 'form' : activeTab === 'surveys' ? 'survey' : 'quiz'}
          assets={captureAssets}
          submissions={captureSubs}
          onRefresh={() => void loadCurrent(activeTab)}
          onOpenBuilder={(id, view) => void handleOpenBuilder(id, view)}
          onOpenTemplates={() =>
            void openTemplateLibrary(
              activeTab === 'forms' ? 'form' : activeTab === 'surveys' ? 'survey' : 'quiz'
            )
          }
          showToast={showToast}
        />
      )}
      {activeTab === 'chat_widget' && (
        <SitesChatWidgetTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          widget={chatWidget}
          onUpdated={setChatWidget}
          showToast={showToast}
        />
      )}
      {activeTab === 'qr_codes' && (
        <SitesQrCodesTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          qrCodes={qrCodes}
          onRefresh={() => void loadCurrent('qr_codes')}
          showToast={showToast}
        />
      )}
      {activeTab === 'settings' && (
        <SitesSettingsTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          domains={domains}
          redirects={redirects}
          onRefresh={() => void loadCurrent('settings')}
          showToast={showToast}
        />
      )}
    </div>
  );
};
