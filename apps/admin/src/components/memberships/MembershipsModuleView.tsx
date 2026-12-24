import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COURSES_SUB_TABS,
  CoursesSubTabKey,
  CrmCommunityGroup,
  CrmCourseDashboardKpis,
  CrmCourseOffer,
  CrmCourseProduct,
  CrmCredentialRecord,
  CrmGokollabListing,
  CrmPortalState,
  Locale,
  MEMBERSHIPS_TABS,
  MembershipsTabKey,
  getCrmS11Translations,
} from '@kore-base/shared';
import { Award, CheckCircle2, Globe, KeyRound, Plus, Sparkles, Trophy, Users } from 'lucide-react';
import { apiFetch } from '../../api';

interface MembershipsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const TAB_TO_PATH: Record<MembershipsTabKey, string> = {
  client_portal: '/memberships/client-portal/client-portal-ai',
  courses: '/memberships/courses/dashboard-v2',
  communities: '/memberships/communities/groups',
  credentials: '/memberships/certificates',
  gokollab: '/memberships/gokollab',
};

function resolveTab(subPath: string): MembershipsTabKey {
  if (subPath.startsWith('/memberships/courses')) return 'courses';
  if (subPath.startsWith('/memberships/communities')) return 'communities';
  if (subPath.startsWith('/memberships/certificates')) return 'credentials';
  if (subPath.startsWith('/memberships/gokollab')) return 'gokollab';
  return 'client_portal';
}

export const MembershipsModuleView: React.FC<MembershipsModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const [activeTab, setActiveTab] = useState<MembershipsTabKey>(() => resolveTab(activeSubPath));
  const [coursesSub, setCoursesSub] = useState<CoursesSubTabKey>('dashboard');
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [portal, setPortal] = useState<CrmPortalState | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');

  const [courseKpis, setCourseKpis] = useState<CrmCourseDashboardKpis | null>(null);
  const [courses, setCourses] = useState<CrmCourseProduct[]>([]);
  const [offers, setOffers] = useState<CrmCourseOffer[]>([]);
  const [newCourseTitle, setNewCourseTitle] = useState('');

  const [groups, setGroups] = useState<CrmCommunityGroup[]>([]);
  const [newGroupName, setNewGroupName] = useState('');

  const [credentials, setCredentials] = useState<CrmCredentialRecord[]>([]);
  const [credTitle, setCredTitle] = useState('');
  const [credRecipient, setCredRecipient] = useState('');
  const [credEmail, setCredEmail] = useState('');

  const [gokollab, setGokollab] = useState<CrmGokollabListing[]>([]);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/memberships`;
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
    async (tab: MembershipsTabKey) => {
      if (tab === 'client_portal') {
        const res = await apiFetch(`${apiBase}/portal`, { headers });
        if (res.ok) setPortal(((await res.json()) as { portal: CrmPortalState }).portal);
      } else if (tab === 'courses') {
        const res = await apiFetch(`${apiBase}/courses`, { headers });
        if (res.ok) {
          const d = (await res.json()) as {
            kpis: CrmCourseDashboardKpis;
            courses: CrmCourseProduct[];
            offers: CrmCourseOffer[];
          };
          setCourseKpis(d.kpis);
          setCourses(d.courses || []);
          setOffers(d.offers || []);
        }
      } else if (tab === 'communities') {
        const res = await apiFetch(`${apiBase}/communities`, { headers });
        if (res.ok) setGroups(((await res.json()) as { groups: CrmCommunityGroup[] }).groups || []);
      } else if (tab === 'credentials') {
        const res = await apiFetch(`${apiBase}/credentials`, { headers });
        if (res.ok) {
          setCredentials(((await res.json()) as { credentials: CrmCredentialRecord[] }).credentials || []);
        }
      } else if (tab === 'gokollab') {
        const res = await apiFetch(`${apiBase}/gokollab`, { headers });
        if (res.ok) setGokollab(((await res.json()) as { listings: CrmGokollabListing[] }).listings || []);
      }
    },
    [apiBase, headers]
  );

  useEffect(() => {
    void loadCurrent(activeTab);
  }, [activeTab, loadCurrent]);

  const fmtMoney = (cents: number) => `$${(cents / 100).toFixed(2)}`;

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

      {/* 5 Exact Top Sub-Nav Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto">
        {MEMBERSHIPS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setActiveTab(tab);
              onNavigateSubPath(TAB_TO_PATH[tab]);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              activeTab === tab ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.membershipsTabs[tab]}
          </button>
        ))}
      </div>

      {activeTab === 'client_portal' && portal && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">{portal.brandName}</div>
                <div className="font-mono text-[11px] text-slate-500">{portal.portalUrl}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase">
                {portal.customDomain}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-lg bg-slate-50">
                <div className="text-slate-500">Invited</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{portal.invitedCount}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50">
                <div className="text-slate-500">Users</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{portal.usersCount}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`${apiBase}/portal/magic-link`, { method: 'POST', headers });
                  if (res.ok) {
                    const d = (await res.json()) as { magicLink: string; portal: CrmPortalState };
                    setPortal(d.portal);
                    showToast('ok', 'Magic link generated');
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {t.labels.generateMagicLink}
              </button>
              <button
                type="button"
                onClick={() => showToast('ok', 'Login email queued')}
                className="px-3.5 py-2 rounded-lg border border-slate-200 font-semibold cursor-pointer"
              >
                {t.labels.sendLoginEmail}
              </button>
            </div>

            {portal.lastMagicLink && (
              <div className="p-2.5 rounded bg-slate-950 text-emerald-300 font-mono text-[11px] break-all">
                {portal.lastMagicLink}
              </div>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!inviteEmail.trim()) return;
              const res = await apiFetch(`${apiBase}/portal/invite`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ email: inviteEmail.trim() }),
              });
              if (res.ok) {
                const d = (await res.json()) as { portal: CrmPortalState };
                setPortal(d.portal);
                setInviteEmail('');
                showToast('ok', 'Portal invite sent');
              } else {
                showToast('error', 'Enter a valid email');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="font-bold text-slate-900">{t.labels.invitePortal}</div>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="client@example.com"
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              Invite
            </button>
          </form>
        </div>
      )}

      {activeTab === 'courses' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto">
            {COURSES_SUB_TABS.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setCoursesSub(sub)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  coursesSub === sub ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.coursesSubTabs[sub]}
              </button>
            ))}
          </div>

          {coursesSub === 'dashboard' && courseKpis && (
            <div className="space-y-4">
              {courseKpis.hasSampleData && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-blue-900 font-semibold">
                    Sample course data is active for preview.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCoursesSub('products')}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      {t.labels.createCourse}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/courses/clear-samples`, {
                          method: 'POST',
                          headers,
                        });
                        if (res.ok) {
                          showToast('ok', 'Sample data cleared');
                          void loadCurrent('courses');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-700 font-semibold cursor-pointer"
                    >
                      {t.labels.clearSampleData}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  ['Revenue Generated', fmtMoney(courseKpis.revenueGeneratedCents)],
                  ['Total Checkouts', courseKpis.totalCheckouts],
                  ['Upsell Conversions', courseKpis.upsellConversions],
                  ['Average Order Value', fmtMoney(courseKpis.aovCents)],
                  ['AOV per User', fmtMoney(courseKpis.aovPerUserCents)],
                  ['Highest Order Value', fmtMoney(courseKpis.highestOrderValueCents)],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                    <div className="text-base font-bold text-slate-900 mt-1">{val}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="font-bold text-slate-900">Course Progress Funnel</div>
                {courseKpis.funnelStages.map((stage) => (
                  <div key={stage.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{stage.label}</span>
                      <span className="font-semibold">
                        {stage.count} ({stage.percent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${stage.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(coursesSub === 'products' || coursesSub === 'analytics') && (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCourseTitle.trim()) return;
                  const res = await apiFetch(`${apiBase}/courses`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ title: newCourseTitle.trim(), theme: 'neo' }),
                  });
                  if (res.ok) {
                    setNewCourseTitle('');
                    showToast('ok', 'Course created');
                    void loadCurrent('courses');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
              >
                <input
                  type="text"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  placeholder="Course title"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.labels.createCourse}
                </button>
              </form>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {courses.map((c) => (
                  <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-900">{c.title}</div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                        {c.theme}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {c.modulesCount} modules | {c.lessonsCount} lessons | {c.studentsCount} students
                    </div>
                    <div className="flex justify-between pt-1">
                      <span>Completion: {c.completionRate}%</span>
                      <span className="font-semibold text-emerald-700">{fmtMoney(c.revenueCents)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {coursesSub === 'offers' && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {offers.map((o) => (
                <div key={o.id} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{o.title}</div>
                    <div className="text-slate-500">
                      {o.billingType} | {o.checkoutsCount} checkouts
                      {o.upsellEnabled ? ' | 1-click upsell enabled' : ''}
                    </div>
                  </div>
                  <div className="font-bold text-emerald-700">{fmtMoney(o.priceCents)}</div>
                </div>
              ))}
            </div>
          )}

          {coursesSub === 'settings' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-slate-600">
              Site details, custom domain sync, welcome/drip emails, and mobile app settings are linked to your Client Portal and Turbo-Static edge domains.
            </div>
          )}
        </div>
      )}

      {activeTab === 'communities' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newGroupName.trim()) return;
              const res = await apiFetch(`${apiBase}/communities`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newGroupName.trim(), privacy: 'private' }),
              });
              if (res.ok) {
                setNewGroupName('');
                showToast('ok', 'Community group created');
                void loadCurrent('communities');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
          >
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Community group name"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.newGroup}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.map((g) => (
              <div key={g.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-600" />
                      {g.name}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {g.membersCount} members | {g.postsCount} posts | {g.channels.join(', ')}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 uppercase text-[10px] font-bold">
                    {g.privacy}
                  </span>
                </div>
                {g.leaderboard.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                    <div className="font-semibold text-slate-700 flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      Leaderboard
                    </div>
                    {g.leaderboard.map((row) => (
                      <div key={row.memberName} className="flex justify-between text-[11px]">
                        <span>
                          {row.memberName} (Lvl {row.level})
                        </span>
                        <span className="font-mono font-semibold text-blue-700">{row.points} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'credentials' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!credTitle.trim() || !credRecipient.trim()) return;
              const res = await apiFetch(`${apiBase}/credentials`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  kind: 'certificate',
                  title: credTitle.trim(),
                  recipientName: credRecipient.trim(),
                  recipientEmail: credEmail.trim() || 'student@example.com',
                  courseTitle: credTitle.trim(),
                }),
              });
              if (res.ok) {
                setCredTitle('');
                setCredRecipient('');
                setCredEmail('');
                showToast('ok', 'Certificate issued');
                void loadCurrent('credentials');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={credTitle}
              onChange={(e) => setCredTitle(e.target.value)}
              placeholder="Certificate title"
              className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={credRecipient}
              onChange={(e) => setCredRecipient(e.target.value)}
              placeholder="Recipient name"
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="email"
              value={credEmail}
              onChange={(e) => setCredEmail(e.target.value)}
              placeholder="Recipient email"
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.issueCertificate}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {credentials.map((cr) => (
              <div key={cr.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-emerald-600" />
                    {cr.title}
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {cr.verificationCode}
                  </span>
                </div>
                <div className="text-slate-600">
                  {cr.recipientName} ({cr.recipientEmail})
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  /api/public/verify/certificate/{cr.verificationCode}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'gokollab' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {gokollab.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  {item.title}
                </div>
                <div className="text-slate-500 mt-0.5">
                  {item.category} | {item.type} | {item.subscribers} subscribers
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-900">{item.priceLabel}</div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <Globe className="w-3 h-3" />
                  {item.listed ? 'Listed' : 'Draft'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
