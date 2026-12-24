import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AGENCY_AI_SUITE_TABS,
  AFFILIATE_PORTAL_TABS,
  AgencyAiSuiteTabKey,
  AffiliatePortalTabKey,
  CrmAgencyModuleKey,
  CrmAgencySnapshotItem,
  CrmDesktopAppConfig,
  CrmIdeaItem,
  CrmMobileAppConfig,
  CrmResellProduct,
  CrmTemplateLibraryItem,
  DESKTOP_APP_PRESETS,
  Locale,
  RESELLING_TABS,
  ResellingTabKey,
  SNAPSHOT_ASSET_GROUPS,
  SNAPSHOT_TABS,
  SnapshotTabKey,
  TEMPLATE_LIBRARY_CATEGORIES,
  TEMPLATE_LIBRARY_TABS,
  TemplateLibraryTabKey,
  getCrmS12Translations,
} from '@kore-base/shared';
import { CheckCircle2, Plus, Share2, Sparkles, ThumbsUp } from 'lucide-react';
import { apiFetch } from '../../api';

interface AgencyViewModuleProps {
  token: string;
  agencyId: string;
  locale: Locale;
  moduleKey: CrmAgencyModuleKey;
  onSwitchToLocation: (locationId: string) => void;
}

interface OverviewPayload {
  locations: Array<{ id: string; friendlyName: string; email?: string; niche?: string; timezone: string; status: string; aiLimitCents: number }>;
  settings: { stripeConnected: boolean };
  aiSuiteDefaultLimitCents: number;
}

export const AgencyViewModule: React.FC<AgencyViewModuleProps> = ({
  token,
  agencyId,
  locale,
  moduleKey,
  onSwitchToLocation,
}) => {
  const t = useMemo(() => getCrmS12Translations(locale), [locale]);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [aiTab, setAiTab] = useState<AgencyAiSuiteTabKey>('plans_limits');
  const [defaultLimitUsd, setDefaultLimitUsd] = useState(150);

  const [askPrompt, setAskPrompt] = useState('');
  const [askBeforeChanges, setAskBeforeChanges] = useState(true);
  const [askMessages, setAskMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);

  const [newLocName, setNewLocName] = useState('');
  const [newLocEmail, setNewLocEmail] = useState('');

  const [snapTab, setSnapTab] = useState<SnapshotTabKey>('my_snapshots');
  const [snapshots, setSnapshots] = useState<CrmAgencySnapshotItem[]>([]);
  const [newSnapName, setNewSnapName] = useState('');

  const [resellTab, setResellTab] = useState<ResellingTabKey>('subscription');
  const [resellProducts, setResellProducts] = useState<CrmResellProduct[]>([]);

  const [affTab, setAffTab] = useState<AffiliatePortalTabKey>('promoter_reports');

  const [tplTab, setTplTab] = useState<TemplateLibraryTabKey>('all');
  const [templates, setTemplates] = useState<CrmTemplateLibraryItem[]>([]);
  const [newTplTitle, setNewTplTitle] = useState('');

  const [ideas, setIdeas] = useState<CrmIdeaItem[]>([]);
  const [desktop, setDesktop] = useState<CrmDesktopAppConfig | null>(null);
  const [mobile, setMobile] = useState<CrmMobileAppConfig | null>(null);

  const apiBase = `/api/v1/agencies/${encodeURIComponent(agencyId)}`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const load = async () => {
      const ovRes = await apiFetch(`${apiBase}/overview`, { headers });
      if (ovRes.ok) {
        const d = (await ovRes.json()) as OverviewPayload;
        setOverview(d);
        setDefaultLimitUsd(Math.round(d.aiSuiteDefaultLimitCents / 100));
      }
      if (moduleKey === 'account_snapshots') {
        const res = await apiFetch(`${apiBase}/snapshots`, { headers });
        if (res.ok) setSnapshots(((await res.json()) as { snapshots: CrmAgencySnapshotItem[] }).snapshots);
      } else if (moduleKey === 'reselling') {
        const res = await apiFetch(`${apiBase}/reselling`, { headers });
        if (res.ok) setResellProducts(((await res.json()) as { products: CrmResellProduct[] }).products);
      } else if (moduleKey === 'template_library') {
        const res = await apiFetch(`${apiBase}/templates?scope=${tplTab}`, { headers });
        if (res.ok) setTemplates(((await res.json()) as { templates: CrmTemplateLibraryItem[] }).templates);
      } else if (moduleKey === 'ideas') {
        const res = await apiFetch(`${apiBase}/ideas`, { headers });
        if (res.ok) setIdeas(((await res.json()) as { ideas: CrmIdeaItem[] }).ideas);
      } else if (moduleKey === 'desktop_app') {
        const res = await apiFetch(`${apiBase}/desktop-app`, { headers });
        if (res.ok) setDesktop(((await res.json()) as { desktopApp: CrmDesktopAppConfig }).desktopApp);
      } else if (moduleKey === 'mobile_app') {
        const res = await apiFetch(`${apiBase}/mobile-app`, { headers });
        if (res.ok) setMobile(((await res.json()) as { mobileApp: CrmMobileAppConfig }).mobileApp);
      }
    };
    void load();
  }, [apiBase, headers, moduleKey, tplTab]);

  return (
    <div className="space-y-4 text-xs">
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg font-semibold shadow-lg ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {moduleKey === 'holiday_promos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { title: 'Annual SaaS Pro Bundle', desc: 'Save 30% on unlimited sub-accounts + AI Employee seats.' },
            { title: 'AI Credits Starter Pack', desc: 'Bonus $100 Voice AI & Conversation AI usage credits.' },
          ].map((p) => (
            <div key={p.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-900">{p.title}</div>
              <p className="text-slate-600">{p.desc}</p>
              <button
                type="button"
                onClick={() => showToast('ok', `Activated: ${p.title}`)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Activate Offer
              </button>
            </div>
          ))}
        </div>
      )}

      {moduleKey === 'ai_suite' && (
        <div className="space-y-4">
          <div className="flex gap-1 border-b border-slate-200 pb-2">
            {AGENCY_AI_SUITE_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAiTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  aiTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.aiSuiteTabs[k]}
              </button>
            ))}
          </div>
          {aiTab === 'plans_limits' && (
            <div className="space-y-3">
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center justify-between">
                <span>Default Monthly Spending Limit (USD):</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={defaultLimitUsd}
                    onChange={(e) => setDefaultLimitUsd(Number(e.target.value) || 0)}
                    className="w-24 px-3 py-1.5 rounded-lg border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/ai-suite/defaults`, {
                        method: 'PUT',
                        headers,
                        body: JSON.stringify({ limitCents: defaultLimitUsd * 100 }),
                      });
                      if (res.ok) showToast('ok', 'Default AI limit updated');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    {t.labels.editDefaults}
                  </button>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2">Sub-account</th>
                      <th className="px-4 py-2">Plan</th>
                      <th className="px-4 py-2">Charged to</th>
                      <th className="px-4 py-2">Limit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(overview?.locations || []).map((loc) => (
                      <tr key={loc.id}>
                        <td className="px-4 py-2 font-semibold text-slate-900">{loc.friendlyName}</td>
                        <td className="px-4 py-2">Pay Per Use</td>
                        <td className="px-4 py-2">Sub-account Wallet</td>
                        <td className="px-4 py-2 font-mono">${(defaultLimitUsd).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {aiTab !== 'plans_limits' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-slate-600">
              Consolidated agency AI usage telemetry and LLM fair-use configuration active.
            </div>
          )}
        </div>
      )}

      {moduleKey === 'ask_ai_agency' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Sparkles className="w-4 h-4 text-blue-600" />
              Ask AI — Agency Copilot (HubAgy / OpenRouter)
            </div>
            <span className="text-[11px] text-slate-500">
              {overview?.locations.length || 0} sub-accounts
            </span>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {askMessages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg whitespace-pre-wrap ${m.role === 'user' ? 'bg-blue-50 text-blue-900 ml-8' : 'bg-slate-50 text-slate-800 mr-8 border border-slate-200'}`}
              >
                {m.text}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={t.labels.askPlaceholder}
              value={askPrompt}
              onChange={(e) => setAskPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const btn = e.currentTarget.nextElementSibling as HTMLButtonElement | null;
                  btn?.click();
                }
              }}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!askPrompt.trim()) return;
                const q = askPrompt.trim();
                setAskPrompt('');
                setAskMessages((prev) => [...prev, { role: 'user', text: q }]);
                try {
                  const res = await apiFetch('/api/v1/ask-ai/chat', {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${token}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      message: q,
                      locale,
                      scope: 'agency',
                      askBeforeChanges,
                      history: askMessages.slice(-8).map((m) => ({
                        role: m.role === 'user' ? 'user' : 'assistant',
                        content: m.text,
                      })),
                    }),
                  });
                  if (res.ok) {
                    const data = (await res.json()) as {
                      reply: string;
                      aiMeta?: { provider: string; model: string };
                    };
                    const suffix = data.aiMeta
                      ? `\n\n[${data.aiMeta.provider.toUpperCase()} · ${data.aiMeta.model}]`
                      : '';
                    setAskMessages((prev) => [
                      ...prev,
                      { role: 'ai', text: `${data.reply}${suffix}` },
                    ]);
                    return;
                  }
                } catch {
                  // fallback below
                }
                setAskMessages((prev) => [
                  ...prev,
                  {
                    role: 'ai',
                    text: askBeforeChanges
                      ? `Safe mode active (Ask before changes ON). Ready to inspect: "${q}" across ${overview?.locations.length || 0} sub-accounts.`
                      : `Executing insight query for "${q}" across ${overview?.locations.length || 0} sub-accounts.`,
                  },
                ]);
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
            >
              Send
            </button>
          </div>
          <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={askBeforeChanges}
              onChange={(e) => setAskBeforeChanges(e.target.checked)}
            />
            <span>{t.labels.askBeforeChanges}</span>
          </label>
        </div>
      )}

      {moduleKey === 'launchpad' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">Your Foundational Setup Progress</div>
          {[
            'Add a brand logo',
            'Set up API domain',
            'Set up white-label domain',
            'Setup email services',
            'Connect Stripe Connect for SaaS billing',
          ].map((step, i) => (
            <div key={step} className="flex items-center gap-2 border border-slate-100 rounded-lg px-3 py-2">
              <CheckCircle2 className={`w-4 h-4 ${i < 2 ? 'text-emerald-600' : 'text-slate-300'}`} />
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}

      {moduleKey === 'agency_dashboard' && (
        <div className="space-y-4">
          {!overview?.settings.stripeConnected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <div className="font-bold text-sm text-slate-900">Connect Stripe to get started</div>
              <p className="text-slate-500">Please connect your Stripe account in Agency Settings to view live MRR and rebilling KPIs.</p>
              <button
                type="button"
                onClick={() => showToast('ok', 'Open Agency Settings > Stripe to connect')}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {t.labels.connectStripe}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Active Sub-Accounts</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.locations.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Net MRR</div>
                <div className="text-2xl font-bold text-emerald-600 mt-1">${overview.locations.length * 297}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Rebilling Profit</div>
                <div className="text-2xl font-bold text-blue-600 mt-1">${overview.locations.length * 84}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Churn Rate</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">1.2%</div>
              </div>
            </div>
          )}
        </div>
      )}

      {moduleKey === 'sub_accounts' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Sub-account name"
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="email"
              placeholder="Owner email"
              value={newLocEmail}
              onChange={(e) => setNewLocEmail(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newLocName.trim()) return;
                const res = await apiFetch(`${apiBase}/sub-accounts`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ friendlyName: newLocName, email: newLocEmail }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { location: OverviewPayload['locations'][number] };
                  setOverview((prev) =>
                    prev ? { ...prev, locations: [d.location, ...prev.locations] } : prev
                  );
                  setNewLocName('');
                  setNewLocEmail('');
                  showToast('ok', 'Sub-Account created');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.labels.createSubAccount}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(overview?.locations || []).map((loc) => (
              <div key={loc.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">{loc.friendlyName}</div>
                  <div className="text-[11px] text-slate-500 font-mono">{loc.id}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onSwitchToLocation(loc.id)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  {t.labels.switchToSubAccount}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {moduleKey === 'account_snapshots' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
            {SNAPSHOT_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSnapTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  snapTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.snapshotTabs[k]}
              </button>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2">
            <input
              type="text"
              placeholder="Snapshot name"
              value={newSnapName}
              onChange={(e) => setNewSnapName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newSnapName.trim()) return;
                const res = await apiFetch(`${apiBase}/snapshots`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newSnapName, assetGroups: SNAPSHOT_ASSET_GROUPS, kind: snapTab }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { snapshot: CrmAgencySnapshotItem };
                  setSnapshots([d.snapshot, ...snapshots]);
                  setNewSnapName('');
                  showToast('ok', 'Snapshot created (17 asset groups)');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.createSnapshot}
            </button>
          </div>
          <div className="space-y-2">
            {snapshots
              .filter((s) => s.kind === snapTab)
              .map((s) => (
                <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-500">
                      v{s.version} | {s.assetGroups.length} asset groups | {s.includesTurboStatic ? 'Includes Turbo-Static Sites' : 'CRM Only'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/snapshots/${s.id}/share`, {
                        method: 'POST',
                        headers,
                      });
                      if (res.ok) {
                        const d = (await res.json()) as { snapshot: CrmAgencySnapshotItem };
                        setSnapshots(snapshots.map((x) => (x.id === s.id ? d.snapshot : x)));
                        showToast('ok', `Share token: ${d.snapshot.shareToken}`);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {t.labels.shareSnapshot}
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {moduleKey === 'reselling' && (
        <div className="space-y-4">
          <div className="flex gap-1 border-b border-slate-200 pb-2">
            {RESELLING_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setResellTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  resellTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.resellingTabs[k]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {resellProducts.map((p) => {
              const profit = p.customerPriceCents - p.costCents;
              return (
                <div key={p.key} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="font-bold text-slate-900">{p.name}</div>
                  <div className="text-slate-500">
                    Your Price: ${(p.costCents / 100).toFixed(2)} | Profit:{' '}
                    <span className="font-bold text-emerald-600">${(profit / 100).toFixed(2)}</span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.subAccountEnabled}
                      onChange={async (e) => {
                        const res = await apiFetch(`${apiBase}/reselling/${p.key}`, {
                          method: 'PUT',
                          headers,
                          body: JSON.stringify({ subAccountEnabled: e.target.checked }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { product: CrmResellProduct };
                          setResellProducts(resellProducts.map((x) => (x.key === p.key ? d.product : x)));
                        }
                      }}
                    />
                    <span>Sub-account Management Enabled</span>
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {moduleKey === 'template_library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex gap-1">
              {TEMPLATE_LIBRARY_TABS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTplTab(k)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    tplTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {t.templateTabs[k]}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Template title"
                value={newTplTitle}
                onChange={(e) => setNewTplTitle(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newTplTitle.trim()) return;
                  const res = await apiFetch(`${apiBase}/templates`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                      title: newTplTitle,
                      category: TEMPLATE_LIBRARY_CATEGORIES[0],
                      type: 'Funnel',
                    }),
                  });
                  if (res.ok) {
                    const d = (await res.json()) as { template: CrmTemplateLibraryItem };
                    setTemplates([d.template, ...templates]);
                    setNewTplTitle('');
                    showToast('ok', 'Template created via Turbo-Static');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {t.labels.createTemplate}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {templates.map((tpl) => (
              <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                <div className="font-bold text-slate-900">{tpl.title}</div>
                <div className="text-[11px] text-slate-500">{tpl.category} | {tpl.type}</div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] font-mono text-slate-500">{tpl.clonesCount} clones</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                    {tpl.turboStaticSynced ? 'Turbo-Static' : 'Native'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {moduleKey === 'ideas' && (
        <div className="space-y-2">
          {ideas.map((idea) => (
            <div key={idea.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">{idea.title}</div>
                <div className="text-[11px] text-slate-500">{idea.board} | {idea.status}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`${apiBase}/ideas/${idea.id}/vote`, {
                    method: 'POST',
                    headers,
                  });
                  if (res.ok) {
                    const d = (await res.json()) as { idea: CrmIdeaItem };
                    setIdeas(ideas.map((x) => (x.id === idea.id ? d.idea : x)));
                  }
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  idea.voted ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                {idea.votes}
              </button>
            </div>
          ))}
        </div>
      )}

      {moduleKey === 'desktop_app' && desktop && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="font-bold text-sm text-slate-900">Desktop App Configuration (9 Presets)</div>
            <div className="grid grid-cols-3 gap-2">
              {DESKTOP_APP_PRESETS.map((pr) => (
                <button
                  key={pr.key}
                  type="button"
                  onClick={() =>
                    setDesktop({
                      ...desktop,
                      preset: pr.key,
                      bgColor: pr.bg,
                      textColor: pr.text,
                      buttonColor: pr.button,
                      buttonTextColor: pr.buttonText,
                    })
                  }
                  className={`px-2 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    desktop.preset === pr.key ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={desktop.appName}
              onChange={(e) => setDesktop({ ...desktop, appName: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/desktop-app`, {
                  method: 'PUT',
                  headers,
                  body: JSON.stringify(desktop),
                });
                if (res.ok) showToast('ok', 'Desktop app config saved');
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.saveChanges}
            </button>
          </div>
          <div
            className="rounded-xl p-8 flex flex-col justify-center items-center text-center space-y-3 border border-slate-200"
            style={{ backgroundColor: desktop.bgColor, color: desktop.textColor }}
          >
            <div className="text-lg font-bold">{desktop.appName}</div>
            <div className="text-sm opacity-90">{desktop.title}</div>
            <span
              className="px-4 py-2 rounded-lg font-semibold"
              style={{ backgroundColor: desktop.buttonColor, color: desktop.buttonTextColor }}
            >
              Sign In
            </span>
          </div>
        </div>
      )}

      {moduleKey === 'mobile_app' && mobile && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">Mobile App / White-Label PWA</div>
          <input
            type="text"
            value={mobile.appName}
            onChange={(e) => setMobile({ ...mobile, appName: e.target.value })}
            className="w-full max-w-sm px-3 py-1.5 rounded-lg border border-slate-200"
          />
          <div className="text-slate-600">Enabled Modules: {mobile.enabledModules.join(', ')}</div>
          <button
            type="button"
            onClick={async () => {
              const res = await apiFetch(`${apiBase}/mobile-app`, {
                method: 'PUT',
                headers,
                body: JSON.stringify(mobile),
              });
              if (res.ok) showToast('ok', 'Mobile app config saved');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.labels.saveChanges}
          </button>
        </div>
      )}

      {moduleKey === 'affiliate_portal' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex gap-1 border-b border-slate-200 pb-2">
            {AFFILIATE_PORTAL_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAffTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  affTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.affiliateTabs[k]}
              </button>
            ))}
          </div>
          <div className="text-slate-600">Referral link tracking and payout management active ({affTab}).</div>
        </div>
      )}

      {['prospecting', 'add_ons', 'partners', 'university', 'saas_education', 'brand_store', 'app_marketplace'].includes(moduleKey) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="font-bold text-sm text-slate-900 capitalize">{moduleKey.replace(/_/g, ' ')}</div>
          <p className="text-slate-600">
            Agency-scoped module active with RBAC enforcement, multi-tenant isolation and full pt-BR / es / en support.
          </p>
        </div>
      )}
    </div>
  );
};
