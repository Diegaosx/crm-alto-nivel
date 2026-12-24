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
  SITES_TABS,
  SitesTabKey,
  getCrmS10Translations,
} from '@kore-base/shared';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Layers,
  Plus,
  Shield,
  Trophy,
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

const TAB_TO_PATH: Record<SitesTabKey, string> = {
  funnels: '/funnels-websites/funnels',
  websites: '/funnels-websites/websites',
  stores: '/funnels-websites/stores',
  webinars: '/funnels-websites/webinars',
  analytics: '/analytics',
  blogs: '/blogs',
  wordpress: '/wordpress',
  client_portal: '/funnels-websites/client-portal/dashboard',
  forms: '/form-builder/main',
  surveys: '/survey-builder/main',
  quizzes: '/quiz-builder/main',
  chat_widget: '/funnels-websites/chat-widget',
  qr_codes: '/qr-codes',
  settings: '/settings/domain',
};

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

export const SitesModuleView: React.FC<SitesModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
  forceTab,
}) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const [activeTab, setActiveTab] = useState<SitesTabKey>(() => forceTab ?? resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [sites, setSites] = useState<CrmSiteAsset[]>([]);
  const [newSiteName, setNewSiteName] = useState('');
  const [selectedFunnelId, setSelectedFunnelId] = useState<string | null>(null);
  const [funnelInnerTab, setFunnelInnerTab] = useState<FunnelInnerTab>('steps');
  const [newStepName, setNewStepName] = useState('');
  const [newStepPath, setNewStepPath] = useState('');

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
      showToast('error', 'Could not launch Turbo-Static builder');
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

  const handleSelectTab = (tab: SitesTabKey) => {
    setActiveTab(tab);
    onNavigateSubPath(TAB_TO_PATH[tab]);
  };

  const activeKind = SITE_TAB_TO_KIND[activeTab];
  const selectedFunnel = sites.find((s) => s.id === selectedFunnelId) ?? sites[0] ?? null;

  return (
    <div className="space-y-4">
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
                <iframe
                  title="Turbo-Static Visual Builder"
                  src={ssoModal.redirectUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms"
                  className="w-full h-full border border-slate-200 rounded-lg bg-white"
                />
              ) : (
                <div className="max-w-lg text-center space-y-3 bg-white border border-slate-200 rounded-xl p-6">
                  <Globe className="w-8 h-8 text-blue-600 mx-auto" />
                  <div className="font-bold text-slate-900">
                    Turbo-Static Builder Ready (?embed=crm&hide_chrome=1)
                  </div>
                  <div className="font-mono text-[11px] bg-slate-100 p-2 rounded break-all">
                    {ssoModal.redirectUrl}
                  </div>
                  <p className="text-slate-500">
                    Signed short-lived SSO session issued (TTL {ssoModal.ttlSeconds}s). Connect TURBO_STATIC_BASE_URL for live visual canvas streaming.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 14 Exact Top Sub-Nav Tabs (13 + Settings) */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto">
        {SITES_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleSelectTab(tab)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              activeTab === tab
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.sitesTabs[tab]}
          </button>
        ))}
      </div>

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
                showToast('ok', `Created ${activeKind}`);
                void loadCurrent(activeTab);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
          >
            <input
              type="text"
              value={newSiteName}
              onChange={(e) => setNewSiteName(e.target.value)}
              placeholder={`New ${activeKind} name`}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {activeKind === 'funnel'
                ? t.sites.newFunnel
                : activeKind === 'website'
                  ? t.sites.newWebsite
                  : activeKind === 'store'
                    ? t.sites.newStore
                    : t.sites.newWebinar}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sites.map((s) => (
              <div
                key={s.id}
                onClick={() => activeKind === 'funnel' && setSelectedFunnelId(s.id)}
                className={`bg-white border rounded-xl p-4 text-xs space-y-2.5 ${
                  activeKind === 'funnel' && selectedFunnel?.id === s.id
                    ? 'border-blue-600 ring-1 ring-blue-100'
                    : 'border-slate-200'
                } ${activeKind === 'funnel' ? 'cursor-pointer' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{s.domain}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      s.status === 'published'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {s.status === 'published' ? t.sites.published : t.sites.draft}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span>{s.views} views</span>
                  <span>{s.optIns} opt-ins</span>
                  <span className="font-semibold text-emerald-700">
                    ${(s.revenueCents / 100).toFixed(0)}
                  </span>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenBuilder(s.turboSiteId, `${s.siteKind}-editor`);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-blue-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t.sites.openBuilder}
                  </button>
                  {s.status !== 'published' && (
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const res = await apiFetch(`${apiBase}/list/${s.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ status: 'published' }),
                        });
                        if (res.ok) {
                          showToast('ok', 'Site published');
                          void loadCurrent(activeTab);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      {t.sites.publish}
                    </button>
                  )}
                </div>
              </div>
            ))}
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
                        showToast('ok', 'Step added');
                        void loadCurrent('funnels');
                      }
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="text"
                      value={newStepName}
                      onChange={(e) => setNewStepName(e.target.value)}
                      placeholder="Step name"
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
                    {selectedFunnel.steps.map((step) => (
                      <div key={step.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">
                            {step.name}{' '}
                            <span className="font-mono text-slate-400 font-normal">{step.path}</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                            {step.kind}
                          </span>
                        </div>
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
                                  {v.views} views | {v.optIns} opt-ins | {v.sales} sales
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
                                      showToast('ok', `${v.name} declared winner (100% traffic)`);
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
                    ))}
                  </div>
                </div>
              )}

              {funnelInnerTab === 'stats' && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Views</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.views}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Unique Views</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.uniqueViews}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Opt-Ins</div>
                    <div className="text-lg font-bold text-slate-900">{selectedFunnel.optIns}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <div className="text-slate-500">Sales</div>
                    <div className="text-lg font-bold text-emerald-700">{selectedFunnel.salesCount}</div>
                  </div>
                </div>
              )}

              {funnelInnerTab === 'sales' && (
                <div className="p-4 rounded-lg bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">Attributed Funnel Revenue</div>
                    <div className="text-slate-500">{selectedFunnel.salesCount} total transactions synced</div>
                  </div>
                  <div className="text-xl font-bold text-emerald-700">
                    ${(selectedFunnel.revenueCents / 100).toFixed(2)}
                  </div>
                </div>
              )}

              {funnelInnerTab === 'settings' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-700">Domain</div>
                    <div className="font-mono mt-1">{selectedFunnel.domain}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-700">SEO Title</div>
                    <div className="mt-1">{selectedFunnel.seoTitle || selectedFunnel.name}</div>
                  </div>
                </div>
              )}

              {funnelInnerTab === 'publishing' && (
                <div className="p-4 rounded-lg bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">Edge Publishing Status</div>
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
                    <span>Frame-Ancestors & SSO Isolation Enforced</span>
                  </div>
                  <p>
                    Short-lived JWT SSO (TTL 60s), strict tenant scoping by locationId, and CSP frame-ancestors restricted to authorized CRM origins.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && (
        <SitesAnalyticsTab totals={analyticsTotals} sites={analyticsSites} />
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
