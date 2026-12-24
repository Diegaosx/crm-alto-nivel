import React, { useEffect, useMemo, useState } from 'react';
import {
  AFFILIATE_SUB_TABS,
  AffiliateSubTab,
  BRAND_BOARD_TABS,
  BrandBoardTab,
  CrmAdCampaign,
  CrmAffiliateCampaign,
  CrmAffiliatePayout,
  CrmAffiliateRecord,
  CrmBrandBoard,
  CrmProspectAudit,
  Locale,
  getCrmS10Translations,
} from '@kore-base/shared';
import { Copy, Globe, Palette, Search, Sparkles } from 'lucide-react';
import { apiFetch } from '../../api';

interface SharedProps {
  apiBase: string;
  headers: Record<string, string>;
  locale: Locale;
  showToast: (kind: 'ok' | 'error', text: string) => void;
}

function resolveAffiliateSubTab(subPath?: string): AffiliateSubTab {
  if (!subPath) return 'campaigns';
  if (subPath.endsWith('/affiliates')) return 'affiliates';
  if (subPath.endsWith('/payouts')) return 'payouts';
  if (subPath.endsWith('/media')) return 'media';
  if (subPath.endsWith('/settings')) return 'settings';
  return 'campaigns';
}

export const AffiliateManagerTab: React.FC<
  SharedProps & {
    activeSubPath?: string;
    campaigns: CrmAffiliateCampaign[];
    affiliates: CrmAffiliateRecord[];
    payouts: CrmAffiliatePayout[];
    onRefresh: () => void;
  }
> = ({ apiBase, headers, activeSubPath, campaigns, affiliates, payouts, onRefresh, showToast }) => {
  const [sub, setSub] = useState<AffiliateSubTab>(() => resolveAffiliateSubTab(activeSubPath));
  const [name, setName] = useState('');
  const [target, setTarget] = useState('Signature Lead Funnel');
  const [pct, setPct] = useState(20);

  useEffect(() => {
    setSub(resolveAffiliateSubTab(activeSubPath));
  }, [activeSubPath]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex gap-1 overflow-x-auto">
        {AFFILIATE_SUB_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSub(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              sub === tab ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {sub === 'campaigns' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              const res = await apiFetch(`${apiBase}/affiliates/campaigns`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: name.trim(), funnelOrProduct: target, commissionValue: pct }),
              });
              if (res.ok) {
                setName('');
                showToast('ok', 'Affiliate campaign created');
                onRefresh();
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Campaign name"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Funnel or product"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="number"
              min={1}
              max={90}
              value={pct}
              onChange={(e) => setPct(Number(e.target.value) || 20)}
              className="w-20 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              + Campaign
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {campaigns.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900">{c.name}</div>
                  <div className="text-slate-500">
                    {c.funnelOrProduct} | {c.commissionValue}% ({c.subAffiliatePercent}% sub) | cookie {c.cookieDays}d
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold uppercase text-[10px]">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'affiliates' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
              <tr>
                <th className="px-4 py-2.5">Affiliate</th>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Leads</th>
                <th className="px-4 py-2.5">Sales</th>
                <th className="px-4 py-2.5">Commission Owed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {affiliates.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{a.name}</td>
                  <td className="px-4 py-2.5 font-mono">{a.referralCode}</td>
                  <td className="px-4 py-2.5">{a.leadsCount}</td>
                  <td className="px-4 py-2.5">${(a.salesCents / 100).toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-emerald-700 font-semibold">
                    ${(a.commissionOwedCents / 100).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sub === 'payouts' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {payouts.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-slate-900">{p.affiliateName}</div>
                <div className="text-slate-500">${(p.amountCents / 100).toFixed(2)}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold uppercase text-[10px]">
                {p.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {(sub === 'media' || sub === 'settings') && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-600">
          {sub === 'media'
            ? 'Partner promotional banners and swipe copy are available in the Client Portal.'
            : 'Default cookie window: 60 days | Minimum payout: $50.00 | Manual approval enabled.'}
        </div>
      )}
    </div>
  );
};

export const BrandBoardsTab: React.FC<
  SharedProps & {
    board: CrmBrandBoard | null;
    onUpdated: (b: CrmBrandBoard) => void;
  }
> = ({ apiBase, headers, locale, board, onUpdated, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const [sub, setSub] = useState<BrandBoardTab>('design_kit');
  const [draft, setDraft] = useState<CrmBrandBoard | null>(board);

  React.useEffect(() => {
    setDraft(board);
  }, [board]);

  if (!draft) return null;

  const save = async (syncTurboStatic: boolean) => {
    const res = await apiFetch(`${apiBase}/brand-board`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ ...draft, syncTurboStatic }),
    });
    if (res.ok) {
      const data = (await res.json()) as { brandBoard: CrmBrandBoard };
      onUpdated(data.brandBoard);
      showToast(
        'ok',
        data.brandBoard.turboStaticSynced ? t.marketing.syncedBadge : t.marketing.localBadge
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-blue-600" />
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {BRAND_BOARD_TABS.map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setSub(tb)}
                className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                  sub === tb ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tb === 'design_kit' ? t.marketing.designKit : t.marketing.brandVoice}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 ${
              draft.turboStaticSynced
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            {draft.turboStaticSynced ? t.marketing.syncedBadge : t.marketing.localBadge}
          </span>
          <button
            type="button"
            onClick={() => void save(true)}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            {t.marketing.syncBrandBoard}
          </button>
        </div>
      </div>

      {sub === 'design_kit' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              {locale === 'pt-BR' ? 'Nome da Marca' : locale === 'es' ? 'Nombre de la Marca' : 'Brand Name'}
            </label>
            <input
              type="text"
              value={draft.brandName}
              onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['primaryColor', 'secondaryColor', 'accentColor'] as const).map((k) => (
              <div key={k}>
                <label className="block font-semibold text-slate-600 mb-1 capitalize">
                  {k.replace('Color', '')}
                </label>
                <input
                  type="color"
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                  className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              {locale === 'pt-BR' ? 'Fonte dos Títulos' : locale === 'es' ? 'Fuente de Títulos' : 'Heading Font'}
            </label>
            <input
              type="text"
              value={draft.fontHeading}
              onChange={(e) => setDraft({ ...draft, fontHeading: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              {locale === 'pt-BR' ? 'Fonte do Corpo' : locale === 'es' ? 'Fuente del Cuerpo' : 'Body Font'}
            </label>
            <input
              type="text"
              value={draft.fontBody}
              onChange={(e) => setDraft({ ...draft, fontBody: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              {locale === 'pt-BR' ? 'Tom de Voz' : locale === 'es' ? 'Tono de Voz' : 'Tone of Voice'}
            </label>
            <input
              type="text"
              value={draft.toneOfVoice}
              onChange={(e) => setDraft({ ...draft, toneOfVoice: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              {locale === 'pt-BR' ? 'Persona da Marca' : locale === 'es' ? 'Persona de Marca' : 'Brand Persona'}
            </label>
            <input
              type="text"
              value={draft.persona}
              onChange={(e) => setDraft({ ...draft, persona: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const AdManagerTab: React.FC<
  SharedProps & {
    campaigns: CrmAdCampaign[];
    onRefresh: () => void;
  }
> = ({ apiBase, headers, campaigns, onRefresh, showToast }) => {
  const [platform, setPlatform] = useState<'meta' | 'google'>('meta');
  const [name, setName] = useState('');
  const [budget, setBudget] = useState(50);

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const res = await apiFetch(`${apiBase}/ads`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              platform,
              name: name.trim(),
              dailyBudgetCents: Math.round(budget * 100),
            }),
          });
          if (res.ok) {
            setName('');
            showToast('ok', 'Ad campaign launched');
            onRefresh();
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
      >
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value as 'meta' | 'google')}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
        >
          <option value="meta">Meta Ads</option>
          <option value="google">Google Ads</option>
        </select>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ad campaign name"
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="number"
          min={5}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value) || 20)}
          className="w-24 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="submit"
          className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
        >
          + Ad Campaign
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
            <tr>
              <th className="px-4 py-2.5">Campaign</th>
              <th className="px-4 py-2.5">Platform</th>
              <th className="px-4 py-2.5">Daily Budget</th>
              <th className="px-4 py-2.5">Spend</th>
              <th className="px-4 py-2.5">Leads</th>
              <th className="px-4 py-2.5">ROAS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2.5 font-semibold text-slate-900">{c.name}</td>
                <td className="px-4 py-2.5 uppercase font-mono text-[11px]">{c.platform}</td>
                <td className="px-4 py-2.5">${(c.dailyBudgetCents / 100).toFixed(2)}</td>
                <td className="px-4 py-2.5">${(c.spendCents / 100).toFixed(2)}</td>
                <td className="px-4 py-2.5">{c.leadsCount}</td>
                <td className="px-4 py-2.5 font-semibold text-emerald-700">{c.roas.toFixed(1)}x</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ProspectingTab: React.FC<
  SharedProps & {
    audits: CrmProspectAudit[];
    onRefresh: () => void;
  }
> = ({ apiBase, headers, locale, audits, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const [businessName, setBusinessName] = useState('');
  const [website, setWebsite] = useState('');
  const [city, setCity] = useState('');

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!businessName.trim()) return;
          const res = await apiFetch(`${apiBase}/prospecting`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ businessName: businessName.trim(), website, city }),
          });
          if (res.ok) {
            setBusinessName('');
            setWebsite('');
            setCity('');
            showToast('ok', 'Prospect audit generated');
            onRefresh();
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          placeholder={locale === 'pt-BR' ? 'Nome da empresa' : locale === 'es' ? 'Nombre del negocio' : 'Business name'}
          className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="text"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://client-site.com"
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={locale === 'pt-BR' ? 'Cidade' : locale === 'es' ? 'Ciudad' : 'City'}
          className="w-36 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="submit"
          className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {t.marketing.runAudit}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {audits.map((a) => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">{a.businessName}</div>
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <Search className="w-3 h-3" />
                  {a.city} | {a.website}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                {a.score}/100
              </span>
            </div>
            <ul className="text-xs text-slate-600 list-disc pl-4 space-y-0.5">
              {a.issues.map((i, idx) => (
                <li key={idx}>{i}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(
                  `${window.location.origin}/api/public/audit/${a.shareSlug}`
                );
                showToast('ok', 'Share link copied');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {t.marketing.shareReport}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
