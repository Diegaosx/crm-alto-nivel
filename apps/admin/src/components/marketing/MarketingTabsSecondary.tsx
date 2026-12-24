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
import { Copy, Edit3, Globe, Palette, Search, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';

export interface AffiliateSettings {
  defaultCookieDays: number;
  autoApprove: boolean;
  payoutMinCents: number;
}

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

function useInlineConfirm(locale: Locale) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const L = (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en);
  const renderDelete = (id: string, onConfirm: () => Promise<void>, label: string) =>
    confirmId === id ? (
      <span className="inline-flex items-center gap-1 text-[10px]">
        <button
          type="button"
          onClick={() => {
            setConfirmId(null);
            void onConfirm();
          }}
          className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
        >
          {L('Sim', 'Sí', 'Yes')}
        </button>
        <button
          type="button"
          onClick={() => setConfirmId(null)}
          className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
        >
          {L('Não', 'No', 'No')}
        </button>
      </span>
    ) : (
      <button
        type="button"
        onClick={() => setConfirmId(id)}
        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
        aria-label={label}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    );
  return { renderDelete };
}

export const AffiliateManagerTab: React.FC<
  SharedProps & {
    activeSubPath?: string;
    campaigns: CrmAffiliateCampaign[];
    affiliates: CrmAffiliateRecord[];
    payouts: CrmAffiliatePayout[];
    settings: AffiliateSettings;
    onRefresh: () => void;
  }
> = ({ apiBase, headers, locale, activeSubPath, campaigns, affiliates, payouts, settings, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en);
  const { renderDelete } = useInlineConfirm(locale);

  const [sub, setSub] = useState<AffiliateSubTab>(() => resolveAffiliateSubTab(activeSubPath));
  const [name, setName] = useState('');
  const [target, setTarget] = useState('Signature Lead Funnel');
  const [pct, setPct] = useState(20);
  const [editingCamp, setEditingCamp] = useState<CrmAffiliateCampaign | null>(null);

  const [newAffName, setNewAffName] = useState('');
  const [newAffEmail, setNewAffEmail] = useState('');
  const [editingAff, setEditingAff] = useState<CrmAffiliateRecord | null>(null);

  const [settingsDraft, setSettingsDraft] = useState<AffiliateSettings>(settings);

  useEffect(() => {
    setSub(resolveAffiliateSubTab(activeSubPath));
  }, [activeSubPath]);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex gap-1 overflow-x-auto">
        {AFFILIATE_SUB_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSub(tab)}
            className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${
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
                showToast('ok', L('Campanha criada', 'Campaña creada', 'Affiliate campaign created'));
                onRefresh();
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={L('Nome da campanha', 'Nombre de campaña', 'Campaign name')}
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={L('Funil ou produto', 'Embudo o producto', 'Funnel or product')}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="number"
              min={1}
              max={90}
              value={pct}
              onChange={(e) => setPct(Number(e.target.value) || 20)}
              className="w-20 px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              + Campaign
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {campaigns.map((c) =>
              editingCamp?.id === c.id ? (
                <div key={c.id} className="p-4 flex flex-wrap gap-2 items-center bg-slate-50">
                  <input
                    type="text"
                    value={editingCamp.name}
                    onChange={(e) => setEditingCamp({ ...editingCamp, name: e.target.value })}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={editingCamp.commissionValue}
                    onChange={(e) => setEditingCamp({ ...editingCamp, commissionValue: Number(e.target.value) || 20 })}
                    className="w-20 px-2.5 py-1 rounded border border-slate-200 bg-white"
                  />
                  <select
                    value={editingCamp.status}
                    onChange={(e) => setEditingCamp({ ...editingCamp, status: e.target.value as 'active' | 'paused' })}
                    className="px-2 py-1 rounded border border-slate-200 bg-white"
                  >
                    <option value="active">{L('Ativa', 'Activa', 'Active')}</option>
                    <option value="paused">{L('Pausada', 'Pausada', 'Paused')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/affiliates/campaigns/${c.id}`, {
                        method: 'PATCH',
                        headers,
                        body: JSON.stringify(editingCamp),
                      });
                      if (res.ok) {
                        setEditingCamp(null);
                        showToast('ok', L('Campanha atualizada', 'Campaña actualizada', 'Campaign updated'));
                        onRefresh();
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
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-slate-500">
                      {c.funnelOrProduct} | {c.commissionValue}% ({c.subAffiliatePercent}% sub) | cookie {c.cookieDays}d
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
                    {renderDelete(
                      c.id,
                      async () => {
                        const res = await apiFetch(`${apiBase}/affiliates/campaigns/${c.id}`, {
                          method: 'DELETE',
                          headers,
                        });
                        if (res.ok) {
                          showToast('ok', L('Campanha excluída', 'Campaña eliminada', 'Campaign deleted'));
                          onRefresh();
                        }
                      },
                      t.common.delete
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {sub === 'affiliates' && (
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAffName.trim() || !newAffEmail.trim()) return;
              const res = await apiFetch(`${apiBase}/affiliates/members`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ name: newAffName.trim(), email: newAffEmail.trim() }),
              });
              if (res.ok) {
                setNewAffName('');
                setNewAffEmail('');
                showToast('ok', L('Afiliado adicionado', 'Afiliado agregado', 'Affiliate added'));
                onRefresh();
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newAffName}
              onChange={(e) => setNewAffName(e.target.value)}
              placeholder={L('Nome do afiliado', 'Nombre del afiliado', 'Affiliate name')}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="email"
              value={newAffEmail}
              onChange={(e) => setNewAffEmail(e.target.value)}
              placeholder="email@partner.com"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              + Affiliate
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
                <tr>
                  <th className="px-4 py-2.5">Affiliate</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Leads</th>
                  <th className="px-4 py-2.5">Sales</th>
                  <th className="px-4 py-2.5">Commission Owed</th>
                  <th className="px-4 py-2.5">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {affiliates.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {editingAff?.id === a.id ? (
                        <input
                          type="text"
                          value={editingAff.name}
                          onChange={(e) => setEditingAff({ ...editingAff, name: e.target.value })}
                          className="px-2 py-0.5 rounded border border-slate-200"
                        />
                      ) : (
                        a.name
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{a.referralCode}</td>
                    <td className="px-4 py-2.5">{a.leadsCount}</td>
                    <td className="px-4 py-2.5">${(a.salesCents / 100).toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-emerald-700 font-semibold">
                      ${(a.commissionOwedCents / 100).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1">
                        {editingAff?.id === a.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/affiliates/members/${a.id}`, {
                                  method: 'PATCH',
                                  headers,
                                  body: JSON.stringify(editingAff),
                                });
                                if (res.ok) {
                                  setEditingAff(null);
                                  showToast('ok', L('Afiliado atualizado', 'Afiliado actualizado', 'Affiliate updated'));
                                  onRefresh();
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                            >
                              {t.common.save}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingAff(null)}
                              className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingAff(a)}
                              className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                              aria-label={L('Editar', 'Editar', 'Edit')}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {renderDelete(
                              a.id,
                              async () => {
                                const res = await apiFetch(`${apiBase}/affiliates/members/${a.id}`, {
                                  method: 'DELETE',
                                  headers,
                                });
                                if (res.ok) {
                                  showToast('ok', L('Afiliado excluído', 'Afiliado eliminado', 'Affiliate deleted'));
                                  onRefresh();
                                }
                              },
                              t.common.delete
                            )}
                          </>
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

      {sub === 'payouts' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {payouts.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">{p.affiliateName}</div>
                <div className="text-slate-500">${(p.amountCents / 100).toFixed(2)}</div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={p.status}
                  onChange={async (e) => {
                    const res = await apiFetch(`${apiBase}/affiliates/payouts/${p.id}`, {
                      method: 'PATCH',
                      headers,
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    if (res.ok) {
                      showToast('ok', L('Repasse atualizado', 'Pago actualizado', 'Payout updated'));
                      onRefresh();
                    }
                  }}
                  className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold"
                >
                  <option value="pending">{L('Pendente', 'Pendiente', 'Pending')}</option>
                  <option value="approved">{L('Aprovado', 'Aprobado', 'Approved')}</option>
                  <option value="paid">{L('Pago', 'Pagado', 'Paid')}</option>
                </select>
                {renderDelete(
                  p.id,
                  async () => {
                    const res = await apiFetch(`${apiBase}/affiliates/payouts/${p.id}`, {
                      method: 'DELETE',
                      headers,
                    });
                    if (res.ok) {
                      showToast('ok', L('Repasse excluído', 'Pago eliminado', 'Payout deleted'));
                      onRefresh();
                    }
                  },
                  t.common.delete
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'media' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-slate-600">
          {L(
            'Banners promocionais e materiais de apoio ficam disponíveis no Client Portal.',
            'Los banners promocionales y materiales de apoyo están disponibles en el Client Portal.',
            'Partner promotional banners and swipe copy are available in the Client Portal.'
          )}
        </div>
      )}

      {sub === 'settings' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiFetch(`${apiBase}/affiliates/settings`, {
              method: 'PUT',
              headers,
              body: JSON.stringify(settingsDraft),
            });
            if (res.ok) {
              showToast('ok', L('Configurações salvas', 'Configuración guardada', 'Settings saved'));
              onRefresh();
            }
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
        >
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">{L('Cookie (dias)', 'Cookie (días)', 'Cookie Window (days)')}</span>
            <input
              type="number"
              min={1}
              value={settingsDraft.defaultCookieDays}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultCookieDays: Number(e.target.value) || 60 })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">{L('Saque mínimo (centavos)', 'Pago mínimo (centavos)', 'Min Payout (cents)')}</span>
            <input
              type="number"
              min={0}
              value={settingsDraft.payoutMinCents}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, payoutMinCents: Number(e.target.value) || 5000 })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsDraft.autoApprove}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, autoApprove: e.target.checked })}
              />
              <span>{L('Aprovação automática', 'Aprobación automática', 'Auto-approve')}</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.common.save}
            </button>
          </div>
        </form>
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
  const L = (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en);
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
          {draft.lastSyncedAt && (
            <span className="text-[10px] text-slate-400">
              {L('Última sincronização:', 'Última sincronización:', 'Last sync:')} {new Date(draft.lastSyncedAt).toLocaleString()}
            </span>
          )}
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
              {L('Nome da Marca', 'Nombre de la Marca', 'Brand Name')}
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
              {L('Fonte dos Títulos', 'Fuente de Títulos', 'Heading Font')}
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
              {L('Fonte do Corpo', 'Fuente del Cuerpo', 'Body Font')}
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
              {L('Tom de Voz', 'Tono de Voz', 'Tone of Voice')}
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
              {L('Persona da Marca', 'Persona de Marca', 'Brand Persona')}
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
> = ({ apiBase, headers, locale, campaigns, onRefresh, showToast }) => {
  const t = useMemo(() => getCrmS10Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en);
  const { renderDelete } = useInlineConfirm(locale);
  const [platform, setPlatform] = useState<'meta' | 'google'>('meta');
  const [name, setName] = useState('');
  const [budget, setBudget] = useState(50);
  const [editingAd, setEditingAd] = useState<CrmAdCampaign | null>(null);

  return (
    <div className="space-y-4 text-xs">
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
            showToast('ok', L('Campanha de anúncio criada', 'Campaña de anuncios creada', 'Ad campaign launched'));
            onRefresh();
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
      >
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value as 'meta' | 'google')}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
        >
          <option value="meta">Meta Ads</option>
          <option value="google">Google Ads</option>
        </select>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={L('Nome da campanha', 'Nombre de campaña', 'Ad campaign name')}
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200"
        />
        <input
          type="number"
          min={5}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value) || 20)}
          className="w-24 px-3 py-1.5 rounded-lg border border-slate-200"
        />
        <button
          type="submit"
          className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
        >
          + Ad Campaign
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
            <tr>
              <th className="px-4 py-2.5">Campaign</th>
              <th className="px-4 py-2.5">Platform</th>
              <th className="px-4 py-2.5">Daily Budget</th>
              <th className="px-4 py-2.5">Spend</th>
              <th className="px-4 py-2.5">Leads</th>
              <th className="px-4 py-2.5">ROAS</th>
              <th className="px-4 py-2.5">{t.common.status}</th>
              <th className="px-4 py-2.5">{t.common.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2.5 font-semibold text-slate-900">
                  {editingAd?.id === c.id ? (
                    <input
                      type="text"
                      value={editingAd.name}
                      onChange={(e) => setEditingAd({ ...editingAd, name: e.target.value })}
                      className="px-2 py-0.5 rounded border border-slate-200"
                    />
                  ) : (
                    c.name
                  )}
                </td>
                <td className="px-4 py-2.5 uppercase font-mono text-[11px]">{c.platform}</td>
                <td className="px-4 py-2.5">
                  {editingAd?.id === c.id ? (
                    <input
                      type="number"
                      min={5}
                      value={Math.round(editingAd.dailyBudgetCents / 100)}
                      onChange={(e) =>
                        setEditingAd({
                          ...editingAd,
                          dailyBudgetCents: (Number(e.target.value) || 5) * 100,
                        })
                      }
                      className="w-20 px-2 py-0.5 rounded border border-slate-200"
                    />
                  ) : (
                    `$${(c.dailyBudgetCents / 100).toFixed(2)}`
                  )}
                </td>
                <td className="px-4 py-2.5">${(c.spendCents / 100).toFixed(2)}</td>
                <td className="px-4 py-2.5">{c.leadsCount}</td>
                <td className="px-4 py-2.5 font-semibold text-emerald-700">{c.roas.toFixed(1)}x</td>
                <td className="px-4 py-2.5">
                  <select
                    value={c.status}
                    onChange={async (e) => {
                      const res = await apiFetch(`${apiBase}/ads/${c.id}`, {
                        method: 'PATCH',
                        headers,
                        body: JSON.stringify({ status: e.target.value }),
                      });
                      if (res.ok) {
                        showToast('ok', L('Status atualizado', 'Estado actualizado', 'Status updated'));
                        onRefresh();
                      }
                    }}
                    className="px-2 py-0.5 rounded border border-slate-200 bg-white text-[10px] font-semibold uppercase"
                  >
                    <option value="active">active</option>
                    <option value="paused">paused</option>
                    <option value="draft">draft</option>
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1">
                    {editingAd?.id === c.id ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiFetch(`${apiBase}/ads/${c.id}`, {
                              method: 'PATCH',
                              headers,
                              body: JSON.stringify(editingAd),
                            });
                            if (res.ok) {
                              setEditingAd(null);
                              showToast('ok', L('Campanha atualizada', 'Campaña actualizada', 'Ad updated'));
                              onRefresh();
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                        >
                          {t.common.save}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAd(null)}
                          className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingAd(c)}
                          className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                          aria-label={L('Editar', 'Editar', 'Edit')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {renderDelete(
                          c.id,
                          async () => {
                            const res = await apiFetch(`${apiBase}/ads/${c.id}`, {
                              method: 'DELETE',
                              headers,
                            });
                            if (res.ok) {
                              showToast('ok', L('Campanha excluída', 'Campaña eliminada', 'Ad deleted'));
                              onRefresh();
                            }
                          },
                          t.common.delete
                        )}
                      </>
                    )}
                  </div>
                </td>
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
  const L = (pt: string, es: string, en: string) => (locale === 'pt-BR' ? pt : locale === 'es' ? es : en);
  const { renderDelete } = useInlineConfirm(locale);
  const [businessName, setBusinessName] = useState('');
  const [website, setWebsite] = useState('');
  const [city, setCity] = useState('');
  const [editingAudit, setEditingAudit] = useState<CrmProspectAudit | null>(null);

  return (
    <div className="space-y-4 text-xs">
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
            showToast('ok', L('Auditoria gerada', 'Auditoría generada', 'Prospect audit generated'));
            onRefresh();
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          placeholder={L('Nome da empresa', 'Nombre del negocio', 'Business name')}
          className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200"
        />
        <input
          type="text"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://client-site.com"
          className="px-3 py-1.5 rounded-lg border border-slate-200"
        />
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={L('Cidade', 'Ciudad', 'City')}
          className="w-36 px-3 py-1.5 rounded-lg border border-slate-200"
        />
        <button
          type="submit"
          className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {t.marketing.runAudit}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {audits.map((a) =>
          editingAudit?.id === a.id ? (
            <div key={a.id} className="bg-slate-50 border border-blue-200 rounded-xl p-4 space-y-2">
              <input
                type="text"
                value={editingAudit.businessName}
                onChange={(e) => setEditingAudit({ ...editingAudit, businessName: e.target.value })}
                className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editingAudit.city}
                  onChange={(e) => setEditingAudit({ ...editingAudit, city: e.target.value })}
                  className="flex-1 px-2.5 py-1 rounded border border-slate-200 bg-white"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingAudit.score}
                  onChange={(e) => setEditingAudit({ ...editingAudit, score: Number(e.target.value) || 0 })}
                  className="w-20 px-2.5 py-1 rounded border border-slate-200 bg-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch(`${apiBase}/prospecting/${a.id}`, {
                      method: 'PATCH',
                      headers,
                      body: JSON.stringify(editingAudit),
                    });
                    if (res.ok) {
                      setEditingAudit(null);
                      showToast('ok', L('Auditoria atualizada', 'Auditoría actualizada', 'Audit updated'));
                      onRefresh();
                    }
                  }}
                  className="px-3 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                >
                  {t.common.save}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAudit(null)}
                  className="px-3 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{a.businessName}</div>
                  <div className="text-slate-500 flex items-center gap-1">
                    <Search className="w-3 h-3" />
                    {a.city} | {a.website}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold">
                    {a.score}/100
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingAudit(a)}
                    className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                    aria-label={L('Editar', 'Editar', 'Edit')}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {renderDelete(
                    a.id,
                    async () => {
                      const res = await apiFetch(`${apiBase}/prospecting/${a.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) {
                        showToast('ok', L('Auditoria excluída', 'Auditoría eliminada', 'Audit deleted'));
                        onRefresh();
                      }
                    },
                    t.common.delete
                  )}
                </div>
              </div>
              <ul className="text-slate-600 list-disc pl-4 space-y-0.5">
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
                  showToast('ok', L('Link copiado', 'Enlace copiado', 'Share link copied'));
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t.marketing.shareReport}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
};
