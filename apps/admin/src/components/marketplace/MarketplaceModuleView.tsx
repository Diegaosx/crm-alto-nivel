import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmInstalledApp,
  CrmMarketplaceApp,
  CrmMarketplaceTicket,
  Locale,
  MARKETPLACE_FILTER_GROUPS,
  MarketplaceFilterGroup,
  MarketplaceTabKey,
  getCrmS11Translations,
} from '@kore-base/shared';
import { Check, CheckCircle2, ChevronDown, ChevronRight, Pencil, ShieldCheck, Star, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../api';

interface MarketplaceModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

function resolveTab(subPath: string): MarketplaceTabKey {
  if (subPath.startsWith('/integration/installed') || subPath.startsWith('/marketplace/installed')) {
    return 'installed';
  }
  if (subPath.startsWith('/integration/reselling') || subPath.startsWith('/marketplace/reselling')) {
    return 'reselling';
  }
  if (subPath.startsWith('/integration/ai-agents') || subPath.startsWith('/marketplace/ai-agents')) {
    return 'ai_agents';
  }
  if (subPath.startsWith('/integration/earnings') || subPath.startsWith('/marketplace/earnings')) {
    return 'earnings';
  }
  if (subPath.startsWith('/integration/tickets') || subPath.startsWith('/marketplace/tickets')) {
    return 'tickets';
  }
  if (subPath.startsWith('/integration/templates') || subPath.startsWith('/marketplace/templates')) {
    return 'templates';
  }
  return 'all_apps';
}

export const MarketplaceModuleView: React.FC<MarketplaceModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [activeTab, setActiveTab] = useState<MarketplaceTabKey>(() => resolveTab(activeSubPath));
  const [apps, setApps] = useState<CrmMarketplaceApp[]>([]);
  const [installed, setInstalled] = useState<CrmInstalledApp[]>([]);
  const [tickets, setTickets] = useState<CrmMarketplaceTicket[]>([]);
  const [search, setSearch] = useState('');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [openGroups, setOpenGroups] = useState<Record<MarketplaceFilterGroup, boolean>>({
    collections: true,
    categories: true,
    appContains: false,
    businessNiche: false,
    builtBy: false,
    pricing: true,
    whoCanInstall: false,
  });
  const [ticketAppName, setTicketAppName] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [editingTicketSubject, setEditingTicketSubject] = useState('');
  const [editingTicketStatus, setEditingTicketStatus] = useState<'open' | 'resolved'>('open');
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(null);
  const [confirmRevokeAppId, setConfirmRevokeAppId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/marketplace`;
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

  const loadData = useCallback(async () => {
    const q = new URLSearchParams();
    if (search.trim()) q.set('search', search.trim());
    if (pricingFilter !== 'all') q.set('pricing', pricingFilter);
    if (categoryFilter !== 'all') q.set('category', categoryFilter);
    if (activeTab === 'ai_agents') q.set('appType', 'ai_agent');
    if (activeTab === 'templates') q.set('appType', 'template');

    const [appsRes, instRes, tktRes] = await Promise.all([
      apiFetch(`${apiBase}/apps?${q.toString()}`, { headers }),
      apiFetch(`${apiBase}/installed`, { headers }),
      apiFetch(`${apiBase}/tickets`, { headers }),
    ]);
    if (appsRes.ok) setApps(((await appsRes.json()) as { apps: CrmMarketplaceApp[] }).apps);
    if (instRes.ok) setInstalled(((await instRes.json()) as { installed: CrmInstalledApp[] }).installed);
    if (tktRes.ok) setTickets(((await tktRes.json()) as { tickets: CrmMarketplaceTicket[] }).tickets);
  }, [apiBase, headers, search, pricingFilter, categoryFilter, activeTab]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const installedIds = useMemo(() => new Set(installed.map((i) => i.appId)), [installed]);

  const handleInstall = async (app: CrmMarketplaceApp, markup = 0) => {
    const res = await apiFetch(`${apiBase}/apps/${app.id}/install`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ resellMarkupPercent: markup }),
    });
    if (res.ok) {
      const d = (await res.json()) as { installed: CrmInstalledApp; pkce?: { codeChallenge: string } };
      setInstalled((prev) => [d.installed, ...prev.filter((x) => x.appId !== app.id)]);
      showToast('ok', L(`Instalado ${app.name} (PKCE ${d.pkce?.codeChallenge.slice(0, 8)}...)`, `Instalado ${app.name} (PKCE ${d.pkce?.codeChallenge.slice(0, 8)}...)`, `Installed ${app.name} (PKCE ${d.pkce?.codeChallenge.slice(0, 8)}...)`));
    } else {
      showToast('error', L('Falha ao instalar aplicativo', 'Error al instalar la aplicación', 'Failed to install app'));
    }
  };

  const handleRevoke = async (appId: string) => {
    const res = await apiFetch(`${apiBase}/apps/${appId}`, { method: 'DELETE', headers });
    if (res.ok) {
      setInstalled((prev) => prev.filter((x) => x.appId !== appId));
      setConfirmRevokeAppId(null);
      showToast('ok', L('Aplicativo revogado e segredo PKCE removido', 'Aplicación revocada y secreto PKCE eliminado', 'App revoked and PKCE secret purged'));
    }
  };

  const showCatalog = activeTab === 'all_apps' || activeTab === 'ai_agents' || activeTab === 'templates';

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg text-xs font-semibold shadow-lg ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* CATALOG WITH 7 ACCORDION SIDEBAR FILTERS */}
      {showCatalog && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 h-fit">
            <input
              type="text"
              placeholder={t.labels.searchApps}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
            />
            {MARKETPLACE_FILTER_GROUPS.map((group) => {
              const isOpen = openGroups[group];
              return (
                <div key={group} className="border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }))
                    }
                    className="w-full flex items-center justify-between font-semibold text-slate-700 cursor-pointer"
                  >
                    <span>{t.marketplaceFilters[group]}</span>
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {isOpen && group === 'pricing' && (
                    <div className="mt-2 space-y-1">
                      {(['all', 'free', 'paid'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPricingFilter(p)}
                          className={`block w-full text-left px-2 py-1 rounded capitalize cursor-pointer ${
                            pricingFilter === p
                              ? 'bg-blue-50 text-blue-700 font-semibold'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  )}
                  {isOpen && group === 'categories' && (
                    <div className="mt-2 space-y-1">
                      {['all', 'Communication', 'Payments', 'Automation', 'Analytics', 'AI'].map(
                        (cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setCategoryFilter(cat)}
                            className={`block w-full text-left px-2 py-1 rounded cursor-pointer ${
                              categoryFilter === cat
                                ? 'bg-blue-50 text-blue-700 font-semibold'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {cat === 'all' ? 'All Categories' : cat}
                          </button>
                        )
                      )}
                    </div>
                  )}
                  {isOpen && group !== 'pricing' && group !== 'categories' && (
                    <div className="mt-1.5 text-[11px] text-slate-400">{L('Todas as opções ativas', 'Todas las opciones activas', 'All options active')}</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3 h-fit">
            {apps.map((app) => {
              const isInstalled = installedIds.has(app.id);
              return (
                <div
                  key={app.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{app.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {app.developer} | {app.category}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold whitespace-nowrap">
                        {app.pricing === 'free'
                          ? 'Free'
                          : `$${(app.monthlyPriceCents / 100).toFixed(0)}/mo`}
                      </span>
                    </div>
                    <p className="text-slate-600">{app.description}</p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {app.rating}
                      </span>
                      <span>{app.installsCount.toLocaleString()} installs</span>
                      {app.whiteLabel && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-600">
                          <ShieldCheck className="w-3 h-3" />
                          White-Label
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-[11px] text-slate-400 font-mono">
                      OAuth 2.0 PKCE
                    </span>
                    {isInstalled ? (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(app.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 cursor-pointer"
                      >
                        {t.labels.uninstallApp}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleInstall(app, 20)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                      >
                        {t.labels.installApp}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* INSTALLED */}
      {activeTab === 'installed' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          {installed.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No apps installed yet.</div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">App</th>
                  <th className="px-4 py-2">PKCE Challenge</th>
                  <th className="px-4 py-2">Scopes</th>
                  <th className="px-4 py-2">Markup</th>
                  <th className="px-4 py-2">{L('Ação', 'Acción', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {installed.map((inst) => (
                  <tr key={inst.appId}>
                    <td className="px-4 py-2 font-semibold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {inst.appName}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                      {inst.codeChallenge.slice(0, 14)}...
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px]">{inst.scopes.join(', ')}</td>
                    <td className="px-4 py-2 font-mono">{inst.resellMarkupPercent}%</td>
                    <td className="px-4 py-2">
                      {confirmRevokeAppId === inst.appId ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleRevoke(inst.appId)}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeAppId(null)}
                            className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                          >
                            {L('Cancelar', 'Cancelar', 'Cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeAppId(inst.appId)}
                          className="text-rose-600 font-semibold hover:underline cursor-pointer"
                        >
                          {t.labels.uninstallApp}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* RESELLING */}
      {activeTab === 'reselling' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="font-bold text-sm text-slate-900">{L('Revenda de Apps White-Label', 'Reventa de Apps White-Label', 'White-Label App Reselling')}</div>
          <p className="text-slate-600">
            {L(
              'Configure percentuais de markup para instalações em sub-contas com credenciais OAuth 2.0 PKCE criptografadas.',
              'Configura porcentajes de margen para instalaciones en subcuentas con credenciales OAuth 2.0 PKCE cifradas.',
              'Configure markup percentages for sub-account installs with encrypted OAuth 2.0 PKCE credentials.',
            )}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {apps
              .filter((a) => a.whiteLabel)
              .map((a) => (
                <div key={a.id} className="border border-slate-200 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{a.name}</div>
                    <div className="text-slate-500">{L('Markup padrão: 20%', 'Margen predeterminado: 20%', 'Default markup: 20%')}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInstall(a, 25)}
                    className="px-3 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    Enable 25%
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* EARNINGS */}
      {activeTab === 'earnings' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-slate-500">Gross Resale Revenue</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              ${(installed.length * 49).toFixed(2)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-slate-500">{L('Instalações Ativas em Sub-contas', 'Instalaciones Activas en Subcuentas', 'Active Sub-Account Installs')}</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">{installed.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-slate-500">{L('Margem Líquida de Parceiro', 'Margen Neto de Socio', 'Net Partner Margin')}</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">
              ${(installed.length * 14.7).toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* TICKETS */}
      {activeTab === 'tickets' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              placeholder={L('Nome do aplicativo', 'Nombre de la aplicación', 'App name')}
              value={ticketAppName}
              onChange={(e) => setTicketAppName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder={L('Assunto do chamado', 'Asunto del ticket', 'Ticket subject')}
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 w-72"
            />
            <button
              type="button"
              onClick={async () => {
                if (!ticketAppName.trim() || !ticketSubject.trim()) return;
                const res = await apiFetch(`${apiBase}/tickets`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ appName: ticketAppName, subject: ticketSubject }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { ticket: CrmMarketplaceTicket };
                  setTickets([d.ticket, ...tickets]);
                  setTicketAppName('');
                  setTicketSubject('');
                  showToast('ok', L('Chamado de suporte aberto', 'Ticket de soporte abierto', 'Support ticket opened'));
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {L('Abrir Chamado', 'Abrir Ticket', 'Open Ticket')}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">App</th>
                  <th className="px-4 py-2">{L('Assunto', 'Asunto', 'Subject')}</th>
                  <th className="px-4 py-2">{L('Status', 'Estado', 'Status')}</th>
                  <th className="px-4 py-2">{L('Criado em', 'Creado el', 'Created')}</th>
                  <th className="px-4 py-2 text-right">{L('Ações', 'Acciones', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((tk) => (
                  <tr key={tk.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{tk.appName}</td>
                    <td className="px-4 py-2">
                      {editingTicketId === tk.id ? (
                        <input
                          type="text"
                          value={editingTicketSubject}
                          onChange={(e) => setEditingTicketSubject(e.target.value)}
                          className="w-full px-2 py-1 rounded border border-slate-300"
                        />
                      ) : (
                        tk.subject
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {editingTicketId === tk.id ? (
                        <select
                          value={editingTicketStatus}
                          onChange={(e) => setEditingTicketStatus(e.target.value as 'open' | 'resolved')}
                          className="px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          <option value="open">{L('Aberto', 'Abierto', 'Open')}</option>
                          <option value="resolved">{L('Resolvido', 'Resuelto', 'Resolved')}</option>
                        </select>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            tk.status === 'resolved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {tk.status}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {new Date(tk.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {editingTicketId === tk.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!editingTicketSubject.trim()) return;
                                const res = await apiFetch(`${apiBase}/tickets/${tk.id}`, {
                                  method: 'PATCH',
                                  headers,
                                  body: JSON.stringify({
                                    subject: editingTicketSubject.trim(),
                                    status: editingTicketStatus,
                                  }),
                                });
                                if (res.ok) {
                                  const d = (await res.json()) as { ticket: CrmMarketplaceTicket };
                                  setTickets(tickets.map((x) => (x.id === tk.id ? d.ticket : x)));
                                  setEditingTicketId(null);
                                  showToast('ok', L('Chamado atualizado', 'Ticket actualizado', 'Ticket updated'));
                                }
                              }}
                              className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTicketId(null)}
                              className="p-1 rounded border border-slate-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTicketId(tk.id);
                              setEditingTicketSubject(tk.subject);
                              setEditingTicketStatus(tk.status);
                            }}
                            className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                        {confirmDeleteTicketId === tk.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/tickets/${tk.id}`, {
                                  method: 'DELETE',
                                  headers,
                                });
                                if (res.ok) {
                                  setTickets(tickets.filter((x) => x.id !== tk.id));
                                  setConfirmDeleteTicketId(null);
                                  showToast('ok', L('Chamado excluído', 'Ticket eliminado', 'Ticket deleted'));
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTicketId(null)}
                              className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                            >
                              {L('Cancelar', 'Cancelar', 'Cancel')}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTicketId(tk.id)}
                            className="p-1 rounded border border-slate-200 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
