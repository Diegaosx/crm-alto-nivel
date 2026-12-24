import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmAdCampaign,
  CrmAffiliateCampaign,
  CrmAffiliatePayout,
  CrmAffiliateRecord,
  CrmBrandBoard,
  CrmCountdownTimer,
  CrmEmailCampaign,
  CrmEmailStats,
  CrmEmailTemplate,
  CrmMarketingSnippet,
  CrmMarketingTriggerLink,
  CrmProspectAudit,
  CrmSocialPost,
  EMAIL_SUB_TABS,
  EmailSubTab,
  Locale,
  MARKETING_TABS,
  MarketingTabKey,
  getCrmS10Translations,
} from '@kore-base/shared';
import { CheckCircle2, Clock, Link2, Mail, Share2 } from 'lucide-react';
import { apiFetch } from '../../api';
import {
  AdManagerTab,
  AffiliateManagerTab,
  BrandBoardsTab,
  ProspectingTab,
} from './MarketingTabsSecondary';

interface MarketingModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const TAB_TO_PATH: Record<MarketingTabKey, string> = {
  social_planner: '/marketing/social-planner',
  emails: '/marketing/emails/statistics',
  snippets: '/marketing/templates',
  countdown_timers: '/marketing/countdown-timer',
  trigger_links: '/marketing/trigger-links',
  affiliate_manager: '/marketing/affiliate-manager',
  brand_boards: '/marketing/brand-boards',
  ad_manager: '/marketing/ad-manager/home',
  prospecting: '/marketing/prospecting',
};

function resolveTab(subPath: string): MarketingTabKey {
  if (subPath.startsWith('/marketing/emails')) return 'emails';
  if (subPath.startsWith('/marketing/templates')) return 'snippets';
  if (subPath.startsWith('/marketing/countdown-timer')) return 'countdown_timers';
  if (subPath.startsWith('/marketing/trigger-links')) return 'trigger_links';
  if (subPath.startsWith('/marketing/affiliate-manager')) return 'affiliate_manager';
  if (subPath.startsWith('/marketing/brand-boards')) return 'brand_boards';
  if (subPath.startsWith('/marketing/ad-manager')) return 'ad_manager';
  if (subPath.startsWith('/marketing/prospecting')) return 'prospecting';
  return 'social_planner';
}

export const MarketingModuleView: React.FC<MarketingModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const [activeTab, setActiveTab] = useState<MarketingTabKey>(() => resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [socialPosts, setSocialPosts] = useState<CrmSocialPost[]>([]);
  const [newPostCaption, setNewPostCaption] = useState('');

  const [emailSub, setEmailSub] = useState<EmailSubTab>('statistics');
  const [emailStats, setEmailStats] = useState<CrmEmailStats | null>(null);
  const [emailCampaigns, setEmailCampaigns] = useState<CrmEmailCampaign[]>([]);
  const [emailTemplates, setEmailTemplates] = useState<CrmEmailTemplate[]>([]);
  const [newCampName, setNewCampName] = useState('');
  const [newCampSubject, setNewCampSubject] = useState('');
  const [newTplName, setNewTplName] = useState('');

  const [snippets, setSnippets] = useState<CrmMarketingSnippet[]>([]);
  const [newSnipName, setNewSnipName] = useState('');
  const [newSnipBody, setNewSnipBody] = useState('');

  const [timers, setTimers] = useState<CrmCountdownTimer[]>([]);
  const [newTimerName, setNewTimerName] = useState('');
  const [newTimerDur, setNewTimerDur] = useState('48h');

  const [links, setLinks] = useState<CrmMarketingTriggerLink[]>([]);
  const [newLinkName, setNewLinkName] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  const [affCampaigns, setAffCampaigns] = useState<CrmAffiliateCampaign[]>([]);
  const [affiliates, setAffiliates] = useState<CrmAffiliateRecord[]>([]);
  const [payouts, setPayouts] = useState<CrmAffiliatePayout[]>([]);

  const [brandBoard, setBrandBoard] = useState<CrmBrandBoard | null>(null);
  const [adCampaigns, setAdCampaigns] = useState<CrmAdCampaign[]>([]);
  const [audits, setAudits] = useState<CrmProspectAudit[]>([]);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/marketing`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    setActiveTab(resolveTab(activeSubPath));
  }, [activeSubPath]);

  const loadCurrent = useCallback(
    async (tab: MarketingTabKey) => {
      if (tab === 'social_planner') {
        const res = await apiFetch(`${apiBase}/social`, { headers });
        if (res.ok) setSocialPosts(((await res.json()) as { posts: CrmSocialPost[] }).posts || []);
      } else if (tab === 'emails') {
        const res = await apiFetch(`${apiBase}/emails`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            stats: CrmEmailStats;
            campaigns: CrmEmailCampaign[];
            templates: CrmEmailTemplate[];
          };
          setEmailStats(d.stats);
          setEmailCampaigns(d.campaigns || []);
          setEmailTemplates(d.templates || []);
        }
      } else if (tab === 'snippets') {
        const res = await apiFetch(`${apiBase}/snippets`, { headers });
        if (res.ok) setSnippets(((await res.json()) as { snippets: CrmMarketingSnippet[] }).snippets || []);
      } else if (tab === 'countdown_timers') {
        const res = await apiFetch(`${apiBase}/timers`, { headers });
        if (res.ok) setTimers(((await res.json()) as { timers: CrmCountdownTimer[] }).timers || []);
      } else if (tab === 'trigger_links') {
        const res = await apiFetch(`${apiBase}/trigger-links`, { headers });
        if (res.ok) setLinks(((await res.json()) as { links: CrmMarketingTriggerLink[] }).links || []);
      } else if (tab === 'affiliate_manager') {
        const res = await apiFetch(`${apiBase}/affiliates`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            campaigns: CrmAffiliateCampaign[];
            affiliates: CrmAffiliateRecord[];
            payouts: CrmAffiliatePayout[];
          };
          setAffCampaigns(d.campaigns || []);
          setAffiliates(d.affiliates || []);
          setPayouts(d.payouts || []);
        }
      } else if (tab === 'brand_boards') {
        const res = await apiFetch(`${apiBase}/brand-board`, { headers });
        if (res.ok) setBrandBoard(((await res.json()) as { brandBoard: CrmBrandBoard }).brandBoard);
      } else if (tab === 'ad_manager') {
        const res = await apiFetch(`${apiBase}/ads`, { headers });
        if (res.ok) setAdCampaigns(((await res.json()) as { campaigns: CrmAdCampaign[] }).campaigns || []);
      } else if (tab === 'prospecting') {
        const res = await apiFetch(`${apiBase}/prospecting`, { headers });
        if (res.ok) setAudits(((await res.json()) as { audits: CrmProspectAudit[] }).audits || []);
      }
    },
    [apiBase, headers]
  );

  useEffect(() => {
    void loadCurrent(activeTab);
  }, [activeTab, loadCurrent]);

  const handleSelectTab = (tab: MarketingTabKey) => {
    setActiveTab(tab);
    onNavigateSubPath(TAB_TO_PATH[tab]);
  };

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

      {/* 9 Exact Top Sub-Nav Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto">
        {MARKETING_TABS.map((tab) => (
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
            {t.marketingTabs[tab]}
          </button>
        ))}
      </div>

      {activeTab === 'social_planner' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPostCaption.trim()) return;
              const res = await apiFetch(`${apiBase}/social`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  caption: newPostCaption.trim(),
                  platforms: ['instagram', 'linkedin'],
                }),
              });
              if (res.ok) {
                setNewPostCaption('');
                showToast('ok', 'Post scheduled');
                void loadCurrent('social_planner');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newPostCaption}
              onChange={(e) => setNewPostCaption(e.target.value)}
              placeholder="Write social post caption..."
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              {t.marketing.newPost}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {socialPosts.map((post) => (
              <div key={post.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                    <Share2 className="w-3 h-3" />
                    {post.platforms.join(', ')}
                  </div>
                  <p className="text-xs text-slate-800 mt-1">{post.caption}</p>
                </div>
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                  {post.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'emails' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-2 flex gap-1">
            {EMAIL_SUB_TABS.map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setEmailSub(tb)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  emailSub === tb ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tb}
              </button>
            ))}
          </div>

          {emailSub === 'statistics' && emailStats && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                ['Sent', emailStats.sent],
                ['Delivered', emailStats.delivered],
                ['Opened', emailStats.opened],
                ['Clicked', emailStats.clicked],
                ['Bounced', emailStats.bounced],
                ['Unsubscribed', emailStats.unsubscribed],
                ['Spam', emailStats.spamComplaints],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                  <div className="text-xl font-bold text-slate-900 mt-1">{val}</div>
                </div>
              ))}
            </div>
          )}

          {emailSub === 'campaigns' && (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCampName.trim() || !newCampSubject.trim()) return;
                  const res = await apiFetch(`${apiBase}/emails/campaigns`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name: newCampName.trim(), subject: newCampSubject.trim() }),
                  });
                  if (res.ok) {
                    setNewCampName('');
                    setNewCampSubject('');
                    showToast('ok', 'Email campaign created');
                    void loadCurrent('emails');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={newCampName}
                  onChange={(e) => setNewCampName(e.target.value)}
                  placeholder="Campaign name"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={newCampSubject}
                  onChange={(e) => setNewCampSubject(e.target.value)}
                  placeholder="Subject line"
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.marketing.newCampaign}
                </button>
              </form>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {emailCampaigns.map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-blue-600" />
                        {c.name}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {c.subject} | {c.sentCount} sent | {c.openRate}% open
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

          {emailSub === 'templates' && (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTplName.trim()) return;
                  const res = await apiFetch(`${apiBase}/emails/templates`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name: newTplName.trim(), subject: newTplName.trim() }),
                  });
                  if (res.ok) {
                    setNewTplName('');
                    showToast('ok', 'Email template created');
                    void loadCurrent('emails');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
              >
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder="Template name"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.marketing.newTemplate}
                </button>
              </form>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {emailTemplates.map((tpl) => (
                  <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-4 text-xs">
                    <div className="font-bold text-slate-900">{tpl.name}</div>
                    <div className="text-slate-500 mt-1">{tpl.subject}</div>
                    <span className="inline-block mt-2 px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                      {tpl.mode}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'snippets' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newSnipName.trim() || !newSnipBody.trim()) return;
              const res = await apiFetch(`${apiBase}/snippets`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newSnipName.trim(), body: newSnipBody.trim() }),
              });
              if (res.ok) {
                setNewSnipName('');
                setNewSnipBody('');
                showToast('ok', 'Snippet created');
                void loadCurrent('snippets');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newSnipName}
              onChange={(e) => setNewSnipName(e.target.value)}
              placeholder="Snippet name"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={newSnipBody}
              onChange={(e) => setNewSnipBody(e.target.value)}
              placeholder="Body (supports {{location.website}})"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              {t.marketing.newSnippet}
            </button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {snippets.map((s) => (
              <div key={s.id} className="p-4 text-xs">
                <div className="font-bold text-slate-900">
                  {s.name}{' '}
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] uppercase">
                    {s.type}
                  </span>
                </div>
                <p className="text-slate-600 mt-1">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'countdown_timers' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTimerName.trim()) return;
              const res = await apiFetch(`${apiBase}/timers`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newTimerName.trim(), endDateOrDuration: newTimerDur }),
              });
              if (res.ok) {
                setNewTimerName('');
                showToast('ok', 'Timer created');
                void loadCurrent('countdown_timers');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newTimerName}
              onChange={(e) => setNewTimerName(e.target.value)}
              placeholder="Timer name"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={newTimerDur}
              onChange={(e) => setNewTimerDur(e.target.value)}
              placeholder="48h or ISO date"
              className="w-36 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              {t.marketing.newTimer}
            </button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {timers.map((tm) => (
              <div key={tm.id} className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    {tm.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                    {tm.type}
                  </span>
                </div>
                <div className="text-slate-500">{tm.endDateOrDuration} | {tm.expiredAction}</div>
                <pre className="p-2 rounded bg-slate-950 text-emerald-300 text-[10px] overflow-x-auto">
                  {tm.embedCode}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'trigger_links' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newLinkName.trim() || !newLinkUrl.trim()) return;
              const res = await apiFetch(`${apiBase}/trigger-links`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newLinkName.trim(), targetUrl: newLinkUrl.trim() }),
              });
              if (!res.ok) {
                showToast('error', 'Invalid URL protocol');
                return;
              }
              setNewLinkName('');
              setNewLinkUrl('');
              showToast('ok', 'Trigger link created');
              void loadCurrent('trigger_links');
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newLinkName}
              onChange={(e) => setNewLinkName(e.target.value)}
              placeholder="Link name"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={newLinkUrl}
              onChange={(e) => setNewLinkUrl(e.target.value)}
              placeholder="https://example.com/promo"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              {t.marketing.newLink}
            </button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {links.map((lk) => (
              <div key={lk.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-blue-600" />
                    {lk.name}
                  </div>
                  <div className="text-slate-500">{lk.targetUrl}</div>
                </div>
                <span className="font-mono text-slate-700">{lk.clicks} clicks</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'affiliate_manager' && (
        <AffiliateManagerTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          campaigns={affCampaigns}
          affiliates={affiliates}
          payouts={payouts}
          onRefresh={() => void loadCurrent('affiliate_manager')}
          showToast={showToast}
        />
      )}

      {activeTab === 'brand_boards' && (
        <BrandBoardsTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          board={brandBoard}
          onUpdated={setBrandBoard}
          showToast={showToast}
        />
      )}

      {activeTab === 'ad_manager' && (
        <AdManagerTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          campaigns={adCampaigns}
          onRefresh={() => void loadCurrent('ad_manager')}
          showToast={showToast}
        />
      )}

      {activeTab === 'prospecting' && (
        <ProspectingTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          audits={audits}
          onRefresh={() => void loadCurrent('prospecting')}
          showToast={showToast}
        />
      )}
    </div>
  );
};
