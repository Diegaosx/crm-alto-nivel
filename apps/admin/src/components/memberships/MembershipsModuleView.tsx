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
  MembershipsTabKey,
  getCrmS11Translations,
} from '@kore-base/shared';
import { Award, CheckCircle2, Globe, KeyRound, Pencil, Plus, Sparkles, Trash2, Trophy, Users, X, Check } from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';

interface MembershipsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

function resolveTab(subPath: string): MembershipsTabKey {
  if (subPath.startsWith('/memberships/courses')) return 'courses';
  if (subPath.startsWith('/memberships/communities')) return 'communities';
  if (subPath.startsWith('/memberships/certificates')) return 'credentials';
  if (subPath.startsWith('/memberships/gokollab')) return 'gokollab';
  return 'client_portal';
}

function resolveCoursesSubTab(subPath: string): CoursesSubTabKey {
  if (subPath.startsWith('/memberships/courses/products')) return 'products';
  if (subPath.startsWith('/memberships/courses/offers')) return 'offers';
  if (subPath.startsWith('/memberships/courses/analytics')) return 'analytics';
  if (subPath.startsWith('/memberships/courses/settings')) return 'settings';
  return 'dashboard';
}

export const MembershipsModuleView: React.FC<MembershipsModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [activeTab, setActiveTab] = useState<MembershipsTabKey>(() => resolveTab(activeSubPath));
  const [coursesSub, setCoursesSub] = useState<CoursesSubTabKey>(() =>
    resolveCoursesSubTab(activeSubPath)
  );
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [portal, setPortal] = useState<CrmPortalState | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');

  const [courseKpis, setCourseKpis] = useState<CrmCourseDashboardKpis | null>(null);
  const [courses, setCourses] = useState<CrmCourseProduct[]>([]);
  const [offers, setOffers] = useState<CrmCourseOffer[]>([]);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingCourseTitle, setEditingCourseTitle] = useState('');
  const [editingCourseTheme, setEditingCourseTheme] = useState<'neo' | 'classic' | 'marathon'>('neo');
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);

  const [groups, setGroups] = useState<CrmCommunityGroup[]>([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [editingGroupPrivacy, setEditingGroupPrivacy] = useState<'public' | 'private' | 'paid'>('private');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const [credentials, setCredentials] = useState<CrmCredentialRecord[]>([]);
  const [credTitle, setCredTitle] = useState('');
  const [credRecipient, setCredRecipient] = useState('');
  const [credEmail, setCredEmail] = useState('');
  const [editingCredId, setEditingCredId] = useState<string | null>(null);
  const [editingCredTitle, setEditingCredTitle] = useState('');
  const [editingCredRecipient, setEditingCredRecipient] = useState('');
  const [editingCredEmail, setEditingCredEmail] = useState('');
  const [confirmDeleteCredId, setConfirmDeleteCredId] = useState<string | null>(null);

  const [gokollab, setGokollab] = useState<CrmGokollabListing[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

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
    if (activeSubPath.startsWith('/memberships/courses')) {
      setCoursesSub(resolveCoursesSubTab(activeSubPath));
    }
  }, [activeSubPath]);

  const loadCurrent = useCallback(
    async (tab: MembershipsTabKey, signal?: AbortSignal) => {
      try {
        if (tab === 'client_portal') {
          const res = await apiFetch(`${apiBase}/portal`, { headers, signal });
          if (!res.ok) throw new Error(L('Falha ao carregar portal do cliente.', 'Error al cargar portal del cliente.', 'Failed to load client portal.'));
          const data = (await res.json()) as { portal: CrmPortalState };
          if (!signal?.aborted) setPortal(data.portal);
        } else if (tab === 'courses') {
          const res = await apiFetch(`${apiBase}/courses`, { headers, signal });
          if (!res.ok) throw new Error(L('Falha ao carregar cursos.', 'Error al cargar cursos.', 'Failed to load courses.'));
          const d = (await res.json()) as {
            kpis: CrmCourseDashboardKpis;
            courses: CrmCourseProduct[];
            offers: CrmCourseOffer[];
          };
          if (!signal?.aborted) {
            setCourseKpis(d.kpis);
            setCourses(d.courses || []);
            setOffers(d.offers || []);
          }
        } else if (tab === 'communities') {
          const res = await apiFetch(`${apiBase}/communities`, { headers, signal });
          if (!res.ok) throw new Error(L('Falha ao carregar comunidades.', 'Error al cargar comunidades.', 'Failed to load communities.'));
          const d = (await res.json()) as { groups: CrmCommunityGroup[] };
          if (!signal?.aborted) setGroups(d.groups || []);
        } else if (tab === 'credentials') {
          const res = await apiFetch(`${apiBase}/credentials`, { headers, signal });
          if (!res.ok) throw new Error(L('Falha ao carregar certificados.', 'Error al cargar certificados.', 'Failed to load credentials.'));
          const d = (await res.json()) as { credentials: CrmCredentialRecord[] };
          if (!signal?.aborted) setCredentials(d.credentials || []);
        } else if (tab === 'gokollab') {
          const res = await apiFetch(`${apiBase}/gokollab`, { headers, signal });
          if (!res.ok) throw new Error(L('Falha ao carregar marketplace.', 'Error al cargar marketplace.', 'Failed to load marketplace.'));
          const d = (await res.json()) as { listings: CrmGokollabListing[] };
          if (!signal?.aborted) setGokollab(d.listings || []);
        }
        if (!signal?.aborted) setLoadError(null);
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            L(
              'Erro de rede ao carregar módulo de membros.',
              'Error de red al cargar el módulo de membresías.',
              'Network error while loading memberships module.'
            )
          )
        );
      }
    },
    [apiBase, headers, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCurrent(activeTab, controller.signal);
    return () => controller.abort();
  }, [activeTab, loadCurrent]);

  const fmtMoney = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  return (
    <div className="space-y-4">
      {loadError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span className="font-medium">{loadError}</span>
          <button
            type="button"
            onClick={() => void loadCurrent(activeTab)}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
          >
            {L('Tentar novamente', 'Reintentar', 'Retry')}
          </button>
        </div>
      )}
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
                <div className="text-slate-500">{L('Convidados', 'Invitados', 'Invited')}</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{portal.invitedCount}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50">
                <div className="text-slate-500">{L('Usuários', 'Usuarios', 'Users')}</div>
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
                    showToast('ok', L('Link mágico gerado', 'Enlace mágico generado', 'Magic link generated'));
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {t.labels.generateMagicLink}
              </button>
              <button
                type="button"
                onClick={() => showToast('ok', L('E-mail de acesso enfileirado', 'Correo de acceso en cola', 'Login email queued'))}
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
                showToast('ok', L('Convite enviado ao portal', 'Invitación enviada al portal', 'Portal invite sent'));
              } else {
                showToast('error', L('Informe um e-mail válido', 'Introduce un correo válido', 'Enter a valid email'));
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="font-bold text-slate-900">{t.labels.invitePortal}</div>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder={L('cliente@exemplo.com', 'cliente@ejemplo.com', 'client@example.com')}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              {L('Convidar', 'Invitar', 'Invite')}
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
                    {L(
                      'Dados de exemplo ativos para visualização.',
                      'Datos de ejemplo activos para vista previa.',
                      'Sample course data is active for preview.',
                    )}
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
                          showToast('ok', L('Dados de exemplo removidos', 'Datos de ejemplo eliminados', 'Sample data cleared'));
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
                  [L('Receita Gerada', 'Ingresos Generados', 'Revenue Generated'), fmtMoney(courseKpis.revenueGeneratedCents)],
                  [L('Total de Checkouts', 'Total de Checkouts', 'Total Checkouts'), courseKpis.totalCheckouts],
                  [L('Conversões de Upsell', 'Conversiones de Upsell', 'Upsell Conversions'), courseKpis.upsellConversions],
                  [L('Ticket Médio', 'Valor Promedio', 'Average Order Value'), fmtMoney(courseKpis.aovCents)],
                  [L('Ticket por Usuário', 'Valor por Usuario', 'AOV per User'), fmtMoney(courseKpis.aovPerUserCents)],
                  [L('Maior Pedido', 'Pedido Más Alto', 'Highest Order Value'), fmtMoney(courseKpis.highestOrderValueCents)],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                    <div className="text-base font-bold text-slate-900 mt-1">{val}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="font-bold text-slate-900">{L('Funil de Progresso do Curso', 'Embudo de Progreso del Curso', 'Course Progress Funnel')}</div>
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
                    showToast('ok', L('Curso criado', 'Curso creado', 'Course created'));
                    void loadCurrent('courses');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
              >
                <input
                  type="text"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  placeholder={L('Título do curso', 'Título del curso', 'Course title')}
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
                  <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                    {editingCourseId === c.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editingCourseTitle}
                          onChange={(e) => setEditingCourseTitle(e.target.value)}
                          className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-slate-300"
                        />
                        <select
                          value={editingCourseTheme}
                          onChange={(e) => setEditingCourseTheme(e.target.value as 'neo' | 'classic' | 'marathon')}
                          className="px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          <option value="neo">Neo</option>
                          <option value="classic">Classic</option>
                          <option value="marathon">Marathon</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editingCourseTitle.trim()) return;
                            const res = await apiFetch(`${apiBase}/courses/${c.id}`, {
                              method: 'PATCH',
                              headers,
                              body: JSON.stringify({ title: editingCourseTitle.trim(), theme: editingCourseTheme }),
                            });
                            if (res.ok) {
                              const d = (await res.json()) as { course: CrmCourseProduct };
                              setCourses(courses.map((x) => (x.id === c.id ? d.course : x)));
                              setEditingCourseId(null);
                              showToast('ok', L('Curso atualizado', 'Curso actualizado', 'Course updated'));
                            } else {
                              showToast('error', L('Falha ao atualizar curso', 'Error al actualizar curso', 'Failed to update course'));
                            }
                          }}
                          className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          aria-label={L('Salvar', 'Guardar', 'Save')}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCourseId(null)}
                          className="p-1.5 rounded border border-slate-200 cursor-pointer"
                          aria-label={L('Cancelar', 'Cancelar', 'Cancel')}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900">{c.title}</div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 uppercase text-[10px]">
                            {c.theme}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCourseId(c.id);
                              setEditingCourseTitle(c.title);
                              setEditingCourseTheme((c.theme as 'neo' | 'classic' | 'marathon') || 'neo');
                            }}
                            className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            aria-label={L('Editar curso', 'Editar curso', 'Edit course')}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {confirmDeleteCourseId === c.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await apiFetch(`${apiBase}/courses/${c.id}`, {
                                    method: 'DELETE',
                                    headers,
                                  });
                                  if (res.ok) {
                                    setCourses(courses.filter((x) => x.id !== c.id));
                                    setConfirmDeleteCourseId(null);
                                    showToast('ok', L('Curso excluído', 'Curso eliminado', 'Course deleted'));
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {L('Confirmar', 'Confirmar', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCourseId(null)}
                                className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                              >
                                {L('Cancelar', 'Cancelar', 'Cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCourseId(c.id)}
                              className="p-1 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              aria-label={L('Excluir curso', 'Eliminar curso', 'Delete course')}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="text-slate-500">
                      {c.modulesCount} {L('módulos', 'módulos', 'modules')} | {c.lessonsCount} {L('aulas', 'lecciones', 'lessons')} | {c.studentsCount} {L('alunos', 'alumnos', 'students')}
                    </div>
                    <div className="flex justify-between pt-1">
                      <span>{L('Conclusão', 'Finalización', 'Completion')}: {c.completionRate}%</span>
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
              {L(
                'Detalhes do site, sincronização de domínio personalizado, e-mails de boas-vindas/drip e configurações do aplicativo móvel estão vinculados ao seu Portal do Cliente e aos domínios edge do Turbo-Static.',
                'Los detalles del sitio, la sincronización de dominio personalizado, los correos de bienvenida/drip y la configuración de la app móvil están vinculados a tu Portal del Cliente y a los dominios edge de Turbo-Static.',
                'Site details, custom domain sync, welcome/drip emails, and mobile app settings are linked to your Client Portal and Turbo-Static edge domains.',
              )}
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
                showToast('ok', L('Grupo da comunidade criado', 'Grupo de comunidad creado', 'Community group created'));
                void loadCurrent('communities');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2"
          >
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={L('Nome do grupo da comunidade', 'Nombre del grupo de comunidad', 'Community group name')}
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
                {editingGroupId === g.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editingGroupName}
                      onChange={(e) => setEditingGroupName(e.target.value)}
                      className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-slate-300"
                    />
                    <select
                      value={editingGroupPrivacy}
                      onChange={(e) => setEditingGroupPrivacy(e.target.value as 'public' | 'private' | 'paid')}
                      className="px-2 py-1 rounded border border-slate-300 bg-white"
                    >
                      <option value="public">{L('Público', 'Público', 'Public')}</option>
                      <option value="private">{L('Privado', 'Privado', 'Private')}</option>
                      <option value="paid">{L('Pago', 'Pago', 'Paid')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!editingGroupName.trim()) return;
                        const res = await apiFetch(`${apiBase}/communities/${g.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ name: editingGroupName.trim(), privacy: editingGroupPrivacy }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { group: CrmCommunityGroup };
                          setGroups(groups.map((x) => (x.id === g.id ? d.group : x)));
                          setEditingGroupId(null);
                          showToast('ok', L('Grupo atualizado', 'Grupo actualizado', 'Group updated'));
                        }
                      }}
                      className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGroupId(null)}
                      className="p-1.5 rounded border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-blue-600" />
                        {g.name}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {g.membersCount} {L('membros', 'miembros', 'members')} | {g.postsCount} posts | {g.channels.join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-slate-100 uppercase text-[10px] font-bold">
                        {g.privacy}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupId(g.id);
                          setEditingGroupName(g.name);
                          setEditingGroupPrivacy(g.privacy);
                        }}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        aria-label={L('Editar grupo', 'Editar grupo', 'Edit group')}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmDeleteGroupId === g.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch(`${apiBase}/communities/${g.id}`, {
                                method: 'DELETE',
                                headers,
                              });
                              if (res.ok) {
                                setGroups(groups.filter((x) => x.id !== g.id));
                                setConfirmDeleteGroupId(null);
                                showToast('ok', L('Grupo excluído', 'Grupo eliminado', 'Group deleted'));
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGroupId(null)}
                            className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                          >
                            {L('Cancelar', 'Cancelar', 'Cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGroupId(g.id)}
                          className="p-1 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label={L('Excluir grupo', 'Eliminar grupo', 'Delete group')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {g.leaderboard.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                    <div className="font-semibold text-slate-700 flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      {L('Ranking', 'Clasificación', 'Leaderboard')}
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
                showToast('ok', L('Certificado emitido', 'Certificado emitido', 'Certificate issued'));
                void loadCurrent('credentials');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={credTitle}
              onChange={(e) => setCredTitle(e.target.value)}
              placeholder={L('Título do certificado', 'Título del certificado', 'Certificate title')}
              className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={credRecipient}
              onChange={(e) => setCredRecipient(e.target.value)}
              placeholder={L('Nome do aluno', 'Nombre del destinatario', 'Recipient name')}
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="email"
              value={credEmail}
              onChange={(e) => setCredEmail(e.target.value)}
              placeholder={L('E-mail do aluno', 'Correo del destinatario', 'Recipient email')}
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
              <div key={cr.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                {editingCredId === cr.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingCredTitle}
                      onChange={(e) => setEditingCredTitle(e.target.value)}
                      className="w-full px-2.5 py-1 rounded border border-slate-300"
                    />
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={editingCredRecipient}
                        onChange={(e) => setEditingCredRecipient(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded border border-slate-300"
                      />
                      <input
                        type="email"
                        value={editingCredEmail}
                        onChange={(e) => setEditingCredEmail(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded border border-slate-300"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editingCredTitle.trim()) return;
                          const res = await apiFetch(`${apiBase}/credentials/${cr.id}`, {
                            method: 'PATCH',
                            headers,
                            body: JSON.stringify({
                              title: editingCredTitle.trim(),
                              recipientName: editingCredRecipient.trim(),
                              recipientEmail: editingCredEmail.trim(),
                            }),
                          });
                          if (res.ok) {
                            const d = (await res.json()) as { credential: CrmCredentialRecord };
                            setCredentials(credentials.map((x) => (x.id === cr.id ? d.credential : x)));
                            setEditingCredId(null);
                            showToast('ok', L('Certificado atualizado', 'Certificado actualizado', 'Certificate updated'));
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        {L('Salvar', 'Guardar', 'Save')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCredId(null)}
                        className="px-2.5 py-1 rounded border border-slate-200 cursor-pointer"
                      >
                        {L('Cancelar', 'Cancelar', 'Cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-emerald-600" />
                        {cr.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          {cr.verificationCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCredId(cr.id);
                            setEditingCredTitle(cr.title);
                            setEditingCredRecipient(cr.recipientName);
                            setEditingCredEmail(cr.recipientEmail);
                          }}
                          className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          aria-label={L('Editar certificado', 'Editar certificado', 'Edit certificate')}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {confirmDeleteCredId === cr.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/credentials/${cr.id}`, {
                                  method: 'DELETE',
                                  headers,
                                });
                                if (res.ok) {
                                  setCredentials(credentials.filter((x) => x.id !== cr.id));
                                  setConfirmDeleteCredId(null);
                                  showToast('ok', L('Certificado excluído', 'Certificado eliminado', 'Certificate deleted'));
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCredId(null)}
                              className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                            >
                              {L('Cancelar', 'Cancelar', 'Cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCredId(cr.id)}
                            className="p-1 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label={L('Excluir certificado', 'Eliminar certificado', 'Delete certificate')}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-slate-600">
                      {cr.recipientName} ({cr.recipientEmail})
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      /api/public/verify/certificate/{cr.verificationCode}
                    </div>
                  </>
                )}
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
                  {item.category} | {item.type} | {item.subscribers} {L('assinantes', 'suscriptores', 'subscribers')}
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-900">{item.priceLabel}</div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <Globe className="w-3 h-3" />
                  {item.listed ? L('Listado', 'Listado', 'Listed') : L('Rascunho', 'Borrador', 'Draft')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
