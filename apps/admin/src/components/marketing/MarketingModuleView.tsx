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
  CrmSocialAccount,
  CrmSocialPost,
  EMAIL_SUB_TABS,
  EmailSubTab,
  Locale,
  MarketingTabKey,
  SOCIAL_PLATFORMS,
  SocialPlatform,
  getCrmS10Translations,
} from '@kore-base/shared';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Link2,
  List,
  Mail,
  Plus,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../api';
import {
  AdManagerTab,
  AffiliateManagerTab,
  AffiliateSettings,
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

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  google_business: 'Google Business',
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
};

type SocialViewMode = 'list' | 'calendar' | 'drafts' | 'approval';

export const MarketingModuleView: React.FC<MarketingModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
}) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = useCallback(
    (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en),
    [locale]
  );

  const [activeTab, setActiveTab] = useState<MarketingTabKey>(() => resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Social Planner
  const [socialPosts, setSocialPosts] = useState<CrmSocialPost[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<CrmSocialAccount[]>([]);
  const [socialView, setSocialView] = useState<SocialViewMode>('list');
  const [newPostCaption, setNewPostCaption] = useState('');
  const [newPostPlatforms, setNewPostPlatforms] = useState<SocialPlatform[]>(['instagram', 'linkedin']);
  const [newPostDate, setNewPostDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [newPostFirstComment, setNewPostFirstComment] = useState('');
  const [newPostApproval, setNewPostApproval] = useState<CrmSocialPost['approvalStatus']>('draft');
  const [newPostWatermark, setNewPostWatermark] = useState(false);
  const [showSocialBulk, setShowSocialBulk] = useState(false);
  const [socialCsv, setSocialCsv] = useState('');
  const [editingPost, setEditingPost] = useState<CrmSocialPost | null>(null);
  const [newAccPlatform, setNewAccPlatform] = useState<SocialPlatform>('tiktok');
  const [newAccHandle, setNewAccHandle] = useState('');

  // Emails
  const [emailSub, setEmailSub] = useState<EmailSubTab>('statistics');
  const [emailStats, setEmailStats] = useState<CrmEmailStats | null>(null);
  const [emailCampaigns, setEmailCampaigns] = useState<CrmEmailCampaign[]>([]);
  const [emailTemplates, setEmailTemplates] = useState<CrmEmailTemplate[]>([]);
  const [newCampName, setNewCampName] = useState('');
  const [newCampSubject, setNewCampSubject] = useState('');
  const [newCampSubjectB, setNewCampSubjectB] = useState('');
  const [editingCamp, setEditingCamp] = useState<CrmEmailCampaign | null>(null);
  const [newTplName, setNewTplName] = useState('');
  const [newTplMode, setNewTplMode] = useState<'visual' | 'html'>('visual');
  const [editingTpl, setEditingTpl] = useState<CrmEmailTemplate | null>(null);

  // Snippets
  const [snippets, setSnippets] = useState<CrmMarketingSnippet[]>([]);
  const [newSnipName, setNewSnipName] = useState('');
  const [newSnipBody, setNewSnipBody] = useState('');
  const [newSnipFolder, setNewSnipFolder] = useState('General');
  const [newSnipType, setNewSnipType] = useState<'text' | 'email'>('text');
  const [editingSnip, setEditingSnip] = useState<CrmMarketingSnippet | null>(null);

  // Timers
  const [timers, setTimers] = useState<CrmCountdownTimer[]>([]);
  const [newTimerName, setNewTimerName] = useState('');
  const [newTimerDur, setNewTimerDur] = useState('48h');
  const [newTimerType, setNewTimerType] = useState<CrmCountdownTimer['type']>('evergreen');
  const [newTimerColor, setNewTimerColor] = useState('#2563eb');
  const [editingTimer, setEditingTimer] = useState<CrmCountdownTimer | null>(null);

  // Trigger Links
  const [links, setLinks] = useState<CrmMarketingTriggerLink[]>([]);
  const [newLinkName, setNewLinkName] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkFolder, setNewLinkFolder] = useState('General');
  const [editingLink, setEditingLink] = useState<CrmMarketingTriggerLink | null>(null);

  // Secondary tabs state
  const [affCampaigns, setAffCampaigns] = useState<CrmAffiliateCampaign[]>([]);
  const [affiliates, setAffiliates] = useState<CrmAffiliateRecord[]>([]);
  const [payouts, setPayouts] = useState<CrmAffiliatePayout[]>([]);
  const [affSettings, setAffSettings] = useState<AffiliateSettings>({
    defaultCookieDays: 60,
    autoApprove: false,
    payoutMinCents: 5000,
  });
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
    setConfirmDeleteId(null);
  }, [activeSubPath]);

  const loadCurrent = useCallback(
    async (tab: MarketingTabKey) => {
      if (tab === 'social_planner') {
        const res = await apiFetch(`${apiBase}/social`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            posts: CrmSocialPost[];
            accounts?: CrmSocialAccount[];
          };
          setSocialPosts(d.posts || []);
          setSocialAccounts(d.accounts || []);
        }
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
            settings?: AffiliateSettings;
          };
          setAffCampaigns(d.campaigns || []);
          setAffiliates(d.affiliates || []);
          setPayouts(d.payouts || []);
          if (d.settings) setAffSettings(d.settings);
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

  const togglePlatform = (p: SocialPlatform) => {
    setNewPostPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const filteredSocialPosts = useMemo(() => {
    if (socialView === 'drafts') return socialPosts.filter((p) => p.status === 'draft');
    if (socialView === 'approval') return socialPosts.filter((p) => p.approvalStatus === 'pending');
    return socialPosts;
  }, [socialPosts, socialView]);

  const renderDeleteConfirm = (id: string, onConfirm: () => Promise<void>) =>
    confirmDeleteId === id ? (
      <span className="inline-flex items-center gap-1 text-[10px]">
        <span className="text-rose-600 font-semibold">{L('Excluir?', '¿Eliminar?', 'Delete?')}</span>
        <button
          type="button"
          onClick={() => {
            setConfirmDeleteId(null);
            void onConfirm();
          }}
          className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
        >
          {L('Sim', 'Sí', 'Yes')}
        </button>
        <button
          type="button"
          onClick={() => setConfirmDeleteId(null)}
          className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
        >
          {L('Não', 'No', 'No')}
        </button>
      </span>
    ) : (
      <button
        type="button"
        onClick={() => setConfirmDeleteId(id)}
        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
        aria-label={t.common.delete}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    );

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

      {activeTab === 'social_planner' && (
        <div className="space-y-4 text-xs">
          {/* Connected Social Accounts */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900">
                {L('Contas Conectadas (7 Redes)', 'Cuentas Conectadas (7 Redes)', 'Connected Accounts (7 Networks)')}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newAccHandle.trim()) return;
                  const res = await apiFetch(`${apiBase}/social/accounts`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                      platform: newAccPlatform,
                      handle: newAccHandle.trim(),
                      displayName: `${PLATFORM_LABELS[newAccPlatform]} (${newAccHandle.trim()})`,
                    }),
                  });
                  if (res.ok) {
                    setNewAccHandle('');
                    showToast('ok', L('Conta conectada', 'Cuenta conectada', 'Account connected'));
                    void loadCurrent('social_planner');
                  }
                }}
                className="flex gap-1.5"
              >
                <select
                  value={newAccPlatform}
                  onChange={(e) => setNewAccPlatform(e.target.value as SocialPlatform)}
                  className="px-2 py-1 rounded border border-slate-200 bg-white"
                >
                  {SOCIAL_PLATFORMS.map((p) => (
                    <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newAccHandle}
                  onChange={(e) => setNewAccHandle(e.target.value)}
                  placeholder="@handle"
                  className="w-28 px-2 py-1 rounded border border-slate-200"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {L('Conectar', 'Conectar', 'Connect')}
                </button>
              </form>
            </div>
            <div className="flex flex-wrap gap-2">
              {socialAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 ${
                    acc.status === 'connected'
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <span className="font-semibold">{PLATFORM_LABELS[acc.platform]}</span>
                  <span className="font-mono text-[10px]">{acc.handle}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = acc.status === 'connected' ? 'disconnected' : 'connected';
                      const res = await apiFetch(`${apiBase}/social/accounts/${acc.id}`, {
                        method: 'PATCH',
                        headers,
                        body: JSON.stringify({ status: next }),
                      });
                      if (res.ok) {
                        showToast('ok', next === 'connected' ? L('Conta ativa', 'Cuenta activa', 'Account active') : L('Conta desconectada', 'Cuenta desconectada', 'Account disconnected'));
                        void loadCurrent('social_planner');
                      }
                    }}
                    className="text-[10px] underline cursor-pointer"
                  >
                    {acc.status === 'connected' ? L('Desconectar', 'Desconectar', 'Disconnect') : L('Ativar', 'Activar', 'Enable')}
                  </button>
                  {renderDeleteConfirm(`acc_${acc.id}`, async () => {
                    const res = await apiFetch(`${apiBase}/social/accounts/${acc.id}`, {
                      method: 'DELETE',
                      headers,
                    });
                    if (res.ok) {
                      showToast('ok', L('Conta removida', 'Cuenta eliminada', 'Account removed'));
                      void loadCurrent('social_planner');
                    }
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Composer + Per-Network Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newPostCaption.trim()) return;
                const res = await apiFetch(`${apiBase}/social`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    caption: newPostCaption.trim(),
                    platforms: newPostPlatforms,
                    scheduledFor: new Date(newPostDate).toISOString(),
                    firstComment: newPostFirstComment.trim(),
                    approvalStatus: newPostApproval,
                    watermarkEnabled: newPostWatermark,
                    status: newPostApproval === 'draft' ? 'draft' : 'scheduled',
                  }),
                });
                if (res.ok) {
                  setNewPostCaption('');
                  setNewPostFirstComment('');
                  showToast('ok', L('Publicação salva', 'Publicación guardada', 'Post saved'));
                  void loadCurrent('social_planner');
                }
              }}
              className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap gap-1.5">
                {SOCIAL_PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                      newPostPlatforms.includes(p)
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {PLATFORM_LABELS[p]}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={newPostCaption}
                onChange={(e) => setNewPostCaption(e.target.value)}
                placeholder={L('Escreva a legenda da publicação...', 'Escribe el texto de la publicación...', 'Write social post caption...')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="datetime-local"
                  value={newPostDate}
                  onChange={(e) => setNewPostDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={newPostFirstComment}
                  onChange={(e) => setNewPostFirstComment(e.target.value)}
                  placeholder={L('Primeiro comentário', 'Primer comentario', 'First comment')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                />
                <select
                  value={newPostApproval}
                  onChange={(e) => setNewPostApproval(e.target.value as CrmSocialPost['approvalStatus'])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="draft">{L('Rascunho', 'Borrador', 'Draft')}</option>
                  <option value="pending">{L('Aguardando Aprovação', 'Pendiente de Aprobación', 'Pending Approval')}</option>
                  <option value="approved">{L('Aprovado', 'Aprobado', 'Approved')}</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPostWatermark}
                    onChange={(e) => setNewPostWatermark(e.target.checked)}
                  />
                  <span>{L('Marca d’água', 'Marca de agua', 'Watermark')}</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSocialBulk((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {L('Importar CSV', 'Importar CSV', 'Bulk CSV')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                  >
                    {t.marketing.newPost}
                  </button>
                </div>
              </div>
              {showSocialBulk && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <textarea
                    rows={3}
                    value={socialCsv}
                    onChange={(e) => setSocialCsv(e.target.value)}
                    placeholder="caption,instagram|linkedin,2026-12-30T14:00:00Z,first comment"
                    className="w-full p-2 rounded border border-slate-200 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const rows = socialCsv
                        .split(/\r?\n/)
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .map((line) => {
                          const [caption, platforms, scheduledFor, firstComment] = line.split(',').map((s) => s.trim());
                          return { caption, platforms, scheduledFor, firstComment };
                        });
                      const res = await apiFetch(`${apiBase}/social/bulk`, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({ rows }),
                      });
                      if (res.ok) {
                        const d = (await res.json()) as { created: CrmSocialPost[]; skipped: number };
                        showToast('ok', `${d.created.length} ${L('importados', 'importados', 'imported')}, ${d.skipped} ${L('ignorados', 'omitidos', 'skipped')}`);
                        setSocialCsv('');
                        setShowSocialBulk(false);
                        void loadCurrent('social_planner');
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    {L('Processar CSV', 'Procesar CSV', 'Run CSV Import')}
                  </button>
                </div>
              )}
            </form>

            {/* Live Network Preview */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                {L('Pré-visualização', 'Vista Previa', 'Live Preview')} ({newPostPlatforms.map((p) => PLATFORM_LABELS[p]).join(', ')})
              </div>
              <div className="border border-slate-100 rounded-lg p-3 bg-slate-50 space-y-2">
                <div className="font-bold text-slate-900">Kore Partner</div>
                <p className="text-slate-700 whitespace-pre-wrap">
                  {newPostCaption || L('Sua legenda aparecerá aqui...', 'Tu texto aparecerá aquí...', 'Your caption preview will appear here...')}
                </p>
                {newPostFirstComment && (
                  <div className="text-[11px] text-slate-500 border-t border-slate-200 pt-1.5">
                    {L('1º comentário:', '1er comentario:', '1st comment:')} {newPostFirstComment}
                  </div>
                )}
                <div className="text-[10px] text-slate-400">
                  {new Date(newPostDate).toLocaleString()} {newPostWatermark ? '• Watermark' : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Views Switcher: List / Calendar / Drafts / Approval Queue */}
          <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1">
            {([
              ['list', List, L('Lista', 'Lista', 'List')],
              ['calendar', Calendar, L('Calendário', 'Calendario', 'Calendar')],
              ['drafts', Edit3, L('Rascunhos', 'Borradores', 'Drafts')],
              ['approval', CheckCircle2, L('Fila de Aprovação', 'Cola de Aprobación', 'Approval Queue')],
            ] as const).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSocialView(key)}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${
                  socialView === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {socialView === 'calendar' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {filteredSocialPosts.map((post) => (
                <div key={post.id} className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <div className="text-[10px] font-bold text-blue-600">
                    {new Date(post.scheduledFor).toLocaleDateString()} {new Date(post.scheduledFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="font-semibold text-slate-900 line-clamp-2">{post.caption}</div>
                  <div className="text-[10px] text-slate-500">{post.platforms.map((p) => PLATFORM_LABELS[p]).join(', ')}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {filteredSocialPosts.length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  {L('Nenhuma publicação nesta visualização.', 'No hay publicaciones en esta vista.', 'No posts in this view.')}
                </div>
              ) : (
                filteredSocialPosts.map((post) =>
                  editingPost?.id === post.id ? (
                    <div key={post.id} className="p-4 space-y-2 bg-slate-50">
                      <textarea
                        rows={2}
                        value={editingPost.caption}
                        onChange={(e) => setEditingPost({ ...editingPost, caption: e.target.value })}
                        className="w-full px-3 py-1.5 rounded border border-slate-200 bg-white"
                      />
                      <div className="flex flex-wrap gap-2 items-center">
                        <select
                          value={editingPost.status}
                          onChange={(e) => setEditingPost({ ...editingPost, status: e.target.value as CrmSocialPost['status'] })}
                          className="px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="draft">{L('Rascunho', 'Borrador', 'Draft')}</option>
                          <option value="scheduled">{L('Agendado', 'Programado', 'Scheduled')}</option>
                          <option value="published">{L('Publicado', 'Publicado', 'Published')}</option>
                        </select>
                        <select
                          value={editingPost.approvalStatus}
                          onChange={(e) => setEditingPost({ ...editingPost, approvalStatus: e.target.value as CrmSocialPost['approvalStatus'] })}
                          className="px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="draft">{L('Rascunho', 'Borrador', 'Draft')}</option>
                          <option value="pending">{L('Pendente', 'Pendiente', 'Pending')}</option>
                          <option value="approved">{L('Aprovado', 'Aprobado', 'Approved')}</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiFetch(`${apiBase}/social/${post.id}`, {
                              method: 'PATCH',
                              headers,
                              body: JSON.stringify(editingPost),
                            });
                            if (res.ok) {
                              setEditingPost(null);
                              showToast('ok', L('Publicação atualizada', 'Publicación actualizada', 'Post updated'));
                              void loadCurrent('social_planner');
                            }
                          }}
                          className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                        >
                          {t.common.save}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPost(null)}
                          className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={post.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                          <Share2 className="w-3 h-3" />
                          {post.platforms.map((p) => PLATFORM_LABELS[p]).join(', ')}
                          <span className="font-normal text-slate-400">
                            • {new Date(post.scheduledFor).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-slate-800 mt-1">{post.caption}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                          {post.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                          {post.approvalStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingPost(post)}
                          className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                          aria-label={L('Editar', 'Editar', 'Edit')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {renderDeleteConfirm(post.id, async () => {
                          const res = await apiFetch(`${apiBase}/social/${post.id}`, {
                            method: 'DELETE',
                            headers,
                          });
                          if (res.ok) {
                            showToast('ok', L('Publicação excluída', 'Publicación eliminada', 'Post deleted'));
                            void loadCurrent('social_planner');
                          }
                        })}
                      </div>
                    </div>
                  )
                )
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'emails' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-2 flex gap-1">
            {EMAIL_SUB_TABS.map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setEmailSub(tb)}
                className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${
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
                [L('Enviados', 'Enviados', 'Sent'), emailStats.sent],
                [L('Entregues', 'Entregados', 'Delivered'), emailStats.delivered],
                [L('Abertos', 'Abiertos', 'Opened'), emailStats.opened],
                [L('Cliques', 'Clics', 'Clicked'), emailStats.clicked],
                [L('Rejeitados', 'Rebotados', 'Bounced'), emailStats.bounced],
                [L('Descadastros', 'Bajas', 'Unsubscribed'), emailStats.unsubscribed],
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
                    body: JSON.stringify({
                      name: newCampName.trim(),
                      subject: newCampSubject.trim(),
                      subjectB: newCampSubjectB.trim(),
                    }),
                  });
                  if (res.ok) {
                    setNewCampName('');
                    setNewCampSubject('');
                    setNewCampSubjectB('');
                    showToast('ok', L('Campanha criada', 'Campaña creada', 'Email campaign created'));
                    void loadCurrent('emails');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={newCampName}
                  onChange={(e) => setNewCampName(e.target.value)}
                  placeholder={L('Nome da campanha', 'Nombre de campaña', 'Campaign name')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={newCampSubject}
                  onChange={(e) => setNewCampSubject(e.target.value)}
                  placeholder={L('Assunto (A)', 'Asunto (A)', 'Subject line (A)')}
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={newCampSubjectB}
                  onChange={(e) => setNewCampSubjectB(e.target.value)}
                  placeholder={L('Assunto (B opcional)', 'Asunto (B opcional)', 'Subject B (optional)')}
                  className="w-40 px-3 py-1.5 rounded-lg border border-slate-200"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                >
                  {t.marketing.newCampaign}
                </button>
              </form>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {emailCampaigns.map((c) =>
                  editingCamp?.id === c.id ? (
                    <div key={c.id} className="p-4 flex flex-wrap gap-2 items-center bg-slate-50">
                      <input
                        type="text"
                        value={editingCamp.name}
                        onChange={(e) => setEditingCamp({ ...editingCamp, name: e.target.value })}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                      />
                      <input
                        type="text"
                        value={editingCamp.subject}
                        onChange={(e) => setEditingCamp({ ...editingCamp, subject: e.target.value })}
                        className="flex-1 min-w-[160px] px-2.5 py-1 rounded border border-slate-200 bg-white"
                      />
                      <select
                        value={editingCamp.status}
                        onChange={(e) => setEditingCamp({ ...editingCamp, status: e.target.value as CrmEmailCampaign['status'] })}
                        className="px-2 py-1 rounded border border-slate-200 bg-white"
                      >
                        <option value="draft">{L('Rascunho', 'Borrador', 'Draft')}</option>
                        <option value="scheduled">{L('Agendada', 'Programada', 'Scheduled')}</option>
                        <option value="sent">{L('Enviada', 'Enviada', 'Sent')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch(`${apiBase}/emails/campaigns/${c.id}`, {
                            method: 'PATCH',
                            headers,
                            body: JSON.stringify(editingCamp),
                          });
                          if (res.ok) {
                            setEditingCamp(null);
                            showToast('ok', L('Campanha atualizada', 'Campaña actualizada', 'Campaign updated'));
                            void loadCurrent('emails');
                          }
                        }}
                        className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCamp(null)}
                        className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  ) : (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-blue-600" />
                          {c.name}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {c.subject} | {c.sentCount} {L('enviados', 'enviados', 'sent')} | {c.openRate}% open
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold uppercase text-[10px]">
                          {c.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingCamp(c)}
                          className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                          aria-label={L('Editar', 'Editar', 'Edit')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {renderDeleteConfirm(c.id, async () => {
                          const res = await apiFetch(`${apiBase}/emails/campaigns/${c.id}`, {
                            method: 'DELETE',
                            headers,
                          });
                          if (res.ok) {
                            showToast('ok', L('Campanha excluída', 'Campaña eliminada', 'Campaign deleted'));
                            void loadCurrent('emails');
                          }
                        })}
                      </div>
                    </div>
                  )
                )}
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
                    body: JSON.stringify({
                      name: newTplName.trim(),
                      subject: newTplName.trim(),
                      mode: newTplMode,
                    }),
                  });
                  if (res.ok) {
                    setNewTplName('');
                    showToast('ok', L('Template criado', 'Plantilla creada', 'Email template created'));
                    void loadCurrent('emails');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder={L('Nome do template', 'Nombre de plantilla', 'Template name')}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200"
                />
                <select
                  value={newTplMode}
                  onChange={(e) => setNewTplMode(e.target.value as 'visual' | 'html')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="visual">Visual</option>
                  <option value="html">HTML</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                >
                  {t.marketing.newTemplate}
                </button>
              </form>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {emailTemplates.map((tpl) =>
                  editingTpl?.id === tpl.id ? (
                    <div key={tpl.id} className="bg-slate-50 border border-blue-200 rounded-xl p-4 space-y-2">
                      <input
                        type="text"
                        value={editingTpl.name}
                        onChange={(e) => setEditingTpl({ ...editingTpl, name: e.target.value })}
                        className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white"
                      />
                      <input
                        type="text"
                        value={editingTpl.subject}
                        onChange={(e) => setEditingTpl({ ...editingTpl, subject: e.target.value })}
                        className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiFetch(`${apiBase}/emails/templates/${tpl.id}`, {
                              method: 'PATCH',
                              headers,
                              body: JSON.stringify(editingTpl),
                            });
                            if (res.ok) {
                              setEditingTpl(null);
                              showToast('ok', L('Template atualizado', 'Plantilla actualizada', 'Template updated'));
                              void loadCurrent('emails');
                            }
                          }}
                          className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                        >
                          {t.common.save}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTpl(null)}
                          className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900">{tpl.name}</div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTpl(tpl)}
                            className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                            aria-label={L('Editar', 'Editar', 'Edit')}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {renderDeleteConfirm(tpl.id, async () => {
                            const res = await apiFetch(`${apiBase}/emails/templates/${tpl.id}`, {
                              method: 'DELETE',
                              headers,
                            });
                            if (res.ok) {
                              showToast('ok', L('Template excluído', 'Plantilla eliminada', 'Template deleted'));
                              void loadCurrent('emails');
                            }
                          })}
                        </div>
                      </div>
                      <div className="text-slate-500">{tpl.subject}</div>
                      <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                        {tpl.mode}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'snippets' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newSnipName.trim() || !newSnipBody.trim()) return;
              const res = await apiFetch(`${apiBase}/snippets`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  name: newSnipName.trim(),
                  body: newSnipBody.trim(),
                  folder: newSnipFolder.trim(),
                  type: newSnipType,
                }),
              });
              if (res.ok) {
                setNewSnipName('');
                setNewSnipBody('');
                showToast('ok', L('Snippet criado', 'Snippet creado', 'Snippet created'));
                void loadCurrent('snippets');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newSnipName}
              onChange={(e) => setNewSnipName(e.target.value)}
              placeholder={L('Nome do snippet', 'Nombre del snippet', 'Snippet name')}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={newSnipBody}
              onChange={(e) => setNewSnipBody(e.target.value)}
              placeholder={L('Conteúdo ({{location.website}})', 'Contenido ({{location.website}})', 'Body (supports {{location.website}})')}
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={newSnipFolder}
              onChange={(e) => setNewSnipFolder(e.target.value)}
              placeholder={L('Pasta', 'Carpeta', 'Folder')}
              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200"
            />
            <select
              value={newSnipType}
              onChange={(e) => setNewSnipType(e.target.value as 'text' | 'email')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="text">SMS / Text</option>
              <option value="email">Email</option>
            </select>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.marketing.newSnippet}
            </button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {snippets.map((s) =>
              editingSnip?.id === s.id ? (
                <div key={s.id} className="p-4 space-y-2 bg-slate-50">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={editingSnip.name}
                      onChange={(e) => setEditingSnip({ ...editingSnip, name: e.target.value })}
                      className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={editingSnip.folder}
                      onChange={(e) => setEditingSnip({ ...editingSnip, folder: e.target.value })}
                      className="w-28 px-2.5 py-1 rounded border border-slate-200 bg-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={editingSnip.body}
                    onChange={(e) => setEditingSnip({ ...editingSnip, body: e.target.value })}
                    className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/snippets/${s.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify(editingSnip),
                        });
                        if (res.ok) {
                          setEditingSnip(null);
                          showToast('ok', L('Snippet atualizado', 'Snippet actualizado', 'Snippet updated'));
                          void loadCurrent('snippets');
                        }
                      }}
                      className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      {t.common.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSnip(null)}
                      className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <div key={s.id} className="p-4 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      {s.name}{' '}
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] uppercase">
                        {s.type}
                      </span>
                      <span className="ml-1.5 text-[10px] font-normal text-slate-400">{s.folder}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{s.body}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingSnip(s)}
                      className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                      aria-label={L('Editar', 'Editar', 'Edit')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {renderDeleteConfirm(s.id, async () => {
                      const res = await apiFetch(`${apiBase}/snippets/${s.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) {
                        showToast('ok', L('Snippet excluído', 'Snippet eliminado', 'Snippet deleted'));
                        void loadCurrent('snippets');
                      }
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {activeTab === 'countdown_timers' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTimerName.trim()) return;
              const res = await apiFetch(`${apiBase}/timers`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  name: newTimerName.trim(),
                  endDateOrDuration: newTimerDur,
                  type: newTimerType,
                  primaryColor: newTimerColor,
                }),
              });
              if (res.ok) {
                setNewTimerName('');
                showToast('ok', L('Timer criado', 'Temporizador creado', 'Timer created'));
                void loadCurrent('countdown_timers');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center"
          >
            <input
              type="text"
              value={newTimerName}
              onChange={(e) => setNewTimerName(e.target.value)}
              placeholder={L('Nome do timer', 'Nombre del temporizador', 'Timer name')}
              className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <select
              value={newTimerType}
              onChange={(e) => setNewTimerType(e.target.value as CrmCountdownTimer['type'])}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="evergreen">Evergreen</option>
              <option value="fixed">Fixed</option>
              <option value="recurring">Recurring</option>
            </select>
            <input
              type="text"
              value={newTimerDur}
              onChange={(e) => setNewTimerDur(e.target.value)}
              placeholder="48h / ISO"
              className="w-32 px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="color"
              value={newTimerColor}
              onChange={(e) => setNewTimerColor(e.target.value)}
              className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.marketing.newTimer}
            </button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {timers.map((tm) =>
              editingTimer?.id === tm.id ? (
                <div key={tm.id} className="bg-slate-50 border border-blue-200 rounded-xl p-4 space-y-2">
                  <input
                    type="text"
                    value={editingTimer.name}
                    onChange={(e) => setEditingTimer({ ...editingTimer, name: e.target.value })}
                    className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editingTimer.endDateOrDuration}
                      onChange={(e) => setEditingTimer({ ...editingTimer, endDateOrDuration: e.target.value })}
                      className="flex-1 px-2.5 py-1 rounded border border-slate-200 bg-white"
                    />
                    <input
                      type="color"
                      value={editingTimer.primaryColor}
                      onChange={(e) => setEditingTimer({ ...editingTimer, primaryColor: e.target.value })}
                      className="h-7 w-10 rounded border border-slate-200"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/timers/${tm.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify(editingTimer),
                        });
                        if (res.ok) {
                          setEditingTimer(null);
                          showToast('ok', L('Timer atualizado', 'Temporizador actualizado', 'Timer updated'));
                          void loadCurrent('countdown_timers');
                        }
                      }}
                      className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      {t.common.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTimer(null)}
                      className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <div key={tm.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" style={{ color: tm.primaryColor }} />
                      {tm.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                        {tm.type}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingTimer(tm)}
                        className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                        aria-label={L('Editar', 'Editar', 'Edit')}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {renderDeleteConfirm(tm.id, async () => {
                        const res = await apiFetch(`${apiBase}/timers/${tm.id}`, {
                          method: 'DELETE',
                          headers,
                        });
                        if (res.ok) {
                          showToast('ok', L('Timer excluído', 'Temporizador eliminado', 'Timer deleted'));
                          void loadCurrent('countdown_timers');
                        }
                      })}
                    </div>
                  </div>
                  <div className="text-slate-500">{tm.endDateOrDuration} | {tm.expiredAction}</div>
                  <pre className="p-2 rounded bg-slate-950 text-emerald-300 text-[10px] overflow-x-auto">
                    {tm.embedCode}
                  </pre>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {activeTab === 'trigger_links' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newLinkName.trim() || !newLinkUrl.trim()) return;
              const res = await apiFetch(`${apiBase}/trigger-links`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  name: newLinkName.trim(),
                  targetUrl: newLinkUrl.trim(),
                  folder: newLinkFolder.trim(),
                }),
              });
              if (!res.ok) {
                showToast('error', L('URL inválida (use http/https)', 'URL inválida (use http/https)', 'Invalid URL protocol'));
                return;
              }
              setNewLinkName('');
              setNewLinkUrl('');
              showToast('ok', L('Link criado', 'Enlace creado', 'Trigger link created'));
              void loadCurrent('trigger_links');
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newLinkName}
              onChange={(e) => setNewLinkName(e.target.value)}
              placeholder={L('Nome do link', 'Nombre del enlace', 'Link name')}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={newLinkUrl}
              onChange={(e) => setNewLinkUrl(e.target.value)}
              placeholder="https://example.com/promo"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={newLinkFolder}
              onChange={(e) => setNewLinkFolder(e.target.value)}
              placeholder={L('Pasta', 'Carpeta', 'Folder')}
              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.marketing.newLink}
            </button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {links.map((lk) =>
              editingLink?.id === lk.id ? (
                <div key={lk.id} className="p-4 flex flex-wrap gap-2 items-center bg-slate-50">
                  <input
                    type="text"
                    value={editingLink.name}
                    onChange={(e) => setEditingLink({ ...editingLink, name: e.target.value })}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    value={editingLink.targetUrl}
                    onChange={(e) => setEditingLink({ ...editingLink, targetUrl: e.target.value })}
                    className="flex-1 min-w-[180px] px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/trigger-links/${lk.id}`, {
                        method: 'PATCH',
                        headers,
                        body: JSON.stringify(editingLink),
                      });
                      if (!res.ok) {
                        showToast('error', L('URL inválida', 'URL inválida', 'Invalid URL protocol'));
                        return;
                      }
                      setEditingLink(null);
                      showToast('ok', L('Link atualizado', 'Enlace actualizado', 'Trigger link updated'));
                      void loadCurrent('trigger_links');
                    }}
                    className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingLink(null)}
                    className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              ) : (
                <div key={lk.id} className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-blue-600" />
                      {lk.name}
                    </div>
                    <div className="text-slate-500">{lk.targetUrl}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-700">{lk.clicks} clicks</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(`{{trigger_link.${lk.linkKey}}}`);
                        showToast('ok', L('Chave copiada', 'Clave copiada', 'Merge key copied'));
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={L('Copiar chave', 'Copiar clave', 'Copy key')}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingLink(lk)}
                      className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                      aria-label={L('Editar', 'Editar', 'Edit')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {renderDeleteConfirm(lk.id, async () => {
                      const res = await apiFetch(`${apiBase}/trigger-links/${lk.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) {
                        showToast('ok', L('Link excluído', 'Enlace eliminado', 'Trigger link deleted'));
                        void loadCurrent('trigger_links');
                      }
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {activeTab === 'affiliate_manager' && (
        <AffiliateManagerTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          activeSubPath={activeSubPath}
          campaigns={affCampaigns}
          affiliates={affiliates}
          payouts={payouts}
          settings={affSettings}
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
