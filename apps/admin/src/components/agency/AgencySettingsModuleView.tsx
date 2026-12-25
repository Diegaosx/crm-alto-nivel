import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AgencySettingsKey,
  CrmAgencySettingsState,
  CrmPrivateTokenView,
  Locale,
  getCrmS12Translations,
} from '@kore-base/shared';
import { Check, Download, KeyRound, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { apiFetch, getErrorMessage, isAbortError } from '../../api';

interface AgencySettingsModuleViewProps {
  token: string;
  agencyId: string;
  locale: Locale;
  settingKey: AgencySettingsKey;
}

export const AgencySettingsModuleView: React.FC<AgencySettingsModuleViewProps> = ({
  token,
  agencyId,
  locale,
  settingKey,
}) => {
  const t = useMemo(() => getCrmS12Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [settings, setSettings] = useState<CrmAgencySettingsState | null>(null);
  const [stripeKey, setStripeKey] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingLinkTitle, setEditingLinkTitle] = useState('');
  const [editingLinkUrl, setEditingLinkUrl] = useState('');
  const [confirmDeleteLinkId, setConfirmDeleteLinkId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [editingAnnTitle, setEditingAnnTitle] = useState('');
  const [editingAnnBody, setEditingAnnBody] = useState('');
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);
  const [tokens, setTokens] = useState<CrmPrivateTokenView[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [editingTokenId, setEditingTokenId] = useState<string | null>(null);
  const [editingTokenName, setEditingTokenName] = useState('');
  const [confirmRevokeTokenId, setConfirmRevokeTokenId] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const apiBase = `/api/v1/agencies/${encodeURIComponent(agencyId)}/settings`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiFetch(apiBase, { headers, signal: controller.signal });
        if (!res.ok) {
          throw new Error(
            L(
              'Falha ao carregar configurações da agência.',
              'Error al cargar ajustes de la agencia.',
              'Failed to load agency settings.'
            )
          );
        }
        setSettings(((await res.json()) as { settings: CrmAgencySettingsState }).settings);
        if (settingKey === 'private_integrations' || settingKey === 'api_keys') {
          const tRes = await apiFetch(`${apiBase}/private-tokens`, {
            headers,
            signal: controller.signal,
          });
          if (!tRes.ok) {
            throw new Error(
              L(
                'Falha ao carregar tokens privados.',
                'Error al cargar tokens privados.',
                'Failed to load private tokens.'
              )
            );
          }
          setTokens(((await tRes.json()) as { tokens: CrmPrivateTokenView[] }).tokens);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          getErrorMessage(
            err,
            L(
              'Erro de rede ao carregar configurações da agência.',
              'Error de red al cargar ajustes de la agencia.',
              'Network error while loading agency settings.'
            )
          )
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [apiBase, headers, settingKey, reloadTick]);

  if (loadError && !settings) {
    return (
      <div
        role="alert"
        className="bg-rose-50 border border-rose-200 rounded-xl p-5 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-3"
      >
        <span className="font-medium">{loadError}</span>
        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
        >
          {L('Tentar novamente', 'Reintentar', 'Retry')}
        </button>
      </div>
    );
  }

  if (!settings) {
    return loading ? (
      <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-500">
        {L('Carregando configurações...', 'Cargando ajustes...', 'Loading settings...')}
      </div>
    ) : null;
  }

  const saveSettings = async (patch: Partial<CrmAgencySettingsState>) => {
    try {
      const res = await apiFetch(apiBase, {
        method: 'PUT',
        headers,
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setSettings(((await res.json()) as { settings: CrmAgencySettingsState }).settings);
        showToast('ok', L('Configurações da agência salvas', 'Ajustes de la agencia guardados', 'Agency settings saved'));
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(
          'error',
          err.error ||
            L(
              'Falha ao salvar configurações da agência.',
              'Error al guardar ajustes de la agencia.',
              'Failed to save agency settings.'
            )
        );
      }
    } catch (err) {
      showToast(
        'error',
        getErrorMessage(
          err,
          L(
            'Erro de rede ao salvar configurações.',
            'Error de red al guardar ajustes.',
            'Network error while saving settings.'
          )
        )
      );
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {loadError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-rose-800 flex items-center justify-between gap-3"
        >
          <span className="font-medium">{loadError}</span>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
          >
            {L('Tentar novamente', 'Reintentar', 'Retry')}
          </button>
        </div>
      )}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg font-semibold shadow-lg ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {settingKey === 'company' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">
            {L('Empresa da Agência e Branding White-Label', 'Empresa de la Agencia y Branding White-Label', 'Agency Company & White-Label Branding')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={settings.companyName}
              onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
              placeholder={L('Nome da Empresa', 'Nombre de la Empresa', 'Company Name')}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              value={settings.whiteLabelDomain}
              onChange={(e) => setSettings({ ...settings, whiteLabelDomain: e.target.value })}
              placeholder={L('Domínio White-Label', 'Dominio White-Label', 'White-Label Domain')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
            />
          </div>
          <textarea
            rows={3}
            value={settings.customCss}
            onChange={(e) => setSettings({ ...settings, customCss: e.target.value })}
            placeholder={L('CSS Personalizado', 'CSS Personalizado', 'Custom CSS')}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
          />
          <button
            type="button"
            onClick={() => void saveSettings(settings)}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.labels.saveChanges}
          </button>
        </div>
      )}

      {settingKey === 'stripe' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">
            {L('Stripe Connect (Cobrança SaaS e Rebilling)', 'Stripe Connect (Facturación SaaS y Rebilling)', 'Stripe Connect (SaaS Billing & Rebilling)')}
          </div>
          <div className="text-slate-600">
            {L('Status', 'Estado', 'Status')}: {settings.stripeConnected ? `${L('Conectado', 'Conectado', 'Connected')} (${settings.stripeAccountMasked})` : L('Não conectado', 'No conectado', 'Not connected')}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              placeholder="sk_live_..."
              value={stripeKey}
              onChange={(e) => setStripeKey(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1 font-mono"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/stripe/connect`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ apiKey: stripeKey }),
                });
                if (res.ok) {
                  setSettings(((await res.json()) as { settings: CrmAgencySettingsState }).settings);
                  setStripeKey('');
                  showToast('ok', L('Stripe Connect criptografado e salvo', 'Stripe Connect cifrado y guardado', 'Stripe Connect encrypted and saved'));
                }
              }}
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.connectStripe}
            </button>
          </div>
        </div>
      )}

      {settingKey === 'compliance' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">{L('Conformidade (HIPAA / LGPD / GDPR)', 'Cumplimiento (HIPAA / LGPD / GDPR)', 'Compliance (HIPAA / LGPD / GDPR)')}</div>
          {(['complianceHipaa', 'complianceLgpd', 'complianceGdpr'] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings[k]}
                onChange={(e) => setSettings({ ...settings, [k]: e.target.checked })}
              />
              <span className="uppercase">{k.replace('compliance', '')}</span>
            </label>
          ))}
          <button
            type="button"
            onClick={() => void saveSettings(settings)}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.labels.saveChanges}
          </button>
        </div>
      )}

      {settingKey === 'custom_menu_links' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder={L('Título do link', 'Título del enlace', 'Link title')}
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1 font-mono"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/custom-menu-links`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ title: linkTitle, url: linkUrl, openMode: 'new_tab', visibility: 'all' }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { link: CrmAgencySettingsState['customMenuLinks'][number] };
                  setSettings({ ...settings, customMenuLinks: [...settings.customMenuLinks, d.link] });
                  setLinkTitle('');
                  setLinkUrl('');
                  showToast('ok', L('Link personalizado adicionado', 'Enlace personalizado agregado', 'Custom menu link added'));
                } else {
                  showToast('error', L('Informe uma URL http(s) válida', 'Se requiere una URL http(s) válida', 'Valid http(s) URL required'));
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {t.labels.addLink}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {settings.customMenuLinks.map((l) => (
              <div key={l.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                {editingLinkId === l.id ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editingLinkTitle}
                      onChange={(e) => setEditingLinkTitle(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300"
                    />
                    <input
                      type="text"
                      value={editingLinkUrl}
                      onChange={(e) => setEditingLinkUrl(e.target.value)}
                      className="flex-1 min-w-[160px] px-2 py-1 rounded border border-slate-300 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/custom-menu-links/${l.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ title: editingLinkTitle.trim(), url: editingLinkUrl.trim() }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { link: CrmAgencySettingsState['customMenuLinks'][number] };
                          setSettings({
                            ...settings,
                            customMenuLinks: settings.customMenuLinks.map((x) => (x.id === l.id ? d.link : x)),
                          });
                          setEditingLinkId(null);
                          showToast('ok', L('Link atualizado', 'Enlace actualizado', 'Link updated'));
                        } else {
                          showToast('error', L('URL http(s) inválida', 'URL http(s) inválida', 'Invalid http(s) URL'));
                        }
                      }}
                      className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingLinkId(null)}
                      className="p-1.5 rounded border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="font-semibold text-slate-900">{l.title}</div>
                    <div className="font-mono text-[11px] text-blue-600">{l.url}</div>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-slate-100">{l.openMode}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLinkId(l.id);
                      setEditingLinkTitle(l.title);
                      setEditingLinkUrl(l.url);
                    }}
                    className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  {confirmDeleteLinkId === l.id ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch(`${apiBase}/custom-menu-links/${l.id}`, {
                            method: 'DELETE',
                            headers,
                          });
                          if (res.ok) {
                            setSettings({
                              ...settings,
                              customMenuLinks: settings.customMenuLinks.filter((x) => x.id !== l.id),
                            });
                            setConfirmDeleteLinkId(null);
                            showToast('ok', L('Link excluído', 'Enlace eliminado', 'Link deleted'));
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        {L('Confirmar', 'Confirmar', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLinkId(null)}
                        className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                      >
                        {L('Cancelar', 'Cancelar', 'Cancel')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLinkId(l.id)}
                      className="p-1 rounded border border-slate-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingKey === 'announcements' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <input
              type="text"
              placeholder={L('Título do anúncio', 'Título del anuncio', 'Announcement title')}
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <textarea
              rows={2}
              placeholder={L('Corpo da mensagem', 'Cuerpo del mensaje', 'Message body')}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!annTitle.trim() || !annBody.trim()) return;
                const res = await apiFetch(`${apiBase}/announcements`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ title: annTitle, body: annBody, placement: 'changelog' }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { announcement: CrmAgencySettingsState['announcements'][number] };
                  setSettings({ ...settings, announcements: [d.announcement, ...settings.announcements] });
                  setAnnTitle('');
                  setAnnBody('');
                  showToast('ok', L('Anúncio publicado', 'Anuncio publicado', 'Announcement published'));
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.createAnnouncement}
            </button>
          </div>
          <div className="space-y-2">
            {settings.announcements.map((a) => (
              <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                {editingAnnId === a.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingAnnTitle}
                      onChange={(e) => setEditingAnnTitle(e.target.value)}
                      className="w-full px-2.5 py-1 rounded border border-slate-300"
                    />
                    <textarea
                      rows={2}
                      value={editingAnnBody}
                      onChange={(e) => setEditingAnnBody(e.target.value)}
                      className="w-full px-2.5 py-1 rounded border border-slate-300"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editingAnnTitle.trim()) return;
                          const res = await apiFetch(`${apiBase}/announcements/${a.id}`, {
                            method: 'PATCH',
                            headers,
                            body: JSON.stringify({ title: editingAnnTitle.trim(), body: editingAnnBody.trim() }),
                          });
                          if (res.ok) {
                            const d = (await res.json()) as { announcement: CrmAgencySettingsState['announcements'][number] };
                            setSettings({
                              ...settings,
                              announcements: settings.announcements.map((x) => (x.id === a.id ? d.announcement : x)),
                            });
                            setEditingAnnId(null);
                            showToast('ok', L('Anúncio atualizado', 'Anuncio actualizado', 'Announcement updated'));
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        {L('Salvar', 'Guardar', 'Save')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAnnId(null)}
                        className="px-2.5 py-1 rounded border border-slate-200 cursor-pointer"
                      >
                        {L('Cancelar', 'Cancelar', 'Cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{a.title}</div>
                      <p className="text-slate-600 mt-1">{a.body}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAnnId(a.id);
                          setEditingAnnTitle(a.title);
                          setEditingAnnBody(a.body);
                        }}
                        className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmDeleteAnnId === a.id ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch(`${apiBase}/announcements/${a.id}`, {
                                method: 'DELETE',
                                headers,
                              });
                              if (res.ok) {
                                setSettings({
                                  ...settings,
                                  announcements: settings.announcements.filter((x) => x.id !== a.id),
                                });
                                setConfirmDeleteAnnId(null);
                                showToast('ok', L('Anúncio excluído', 'Anuncio eliminado', 'Announcement deleted'));
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAnnId(null)}
                            className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                          >
                            {L('Cancelar', 'Cancelar', 'Cancel')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAnnId(a.id)}
                          className="p-1 rounded border border-slate-200 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(settingKey === 'private_integrations' || settingKey === 'api_keys') && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2">
            <input
              type="text"
              placeholder={L('Nome da chave da agência', 'Nombre de la clave de agencia', 'Agency key name')}
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newTokenName.trim()) return;
                const res = await apiFetch(`${apiBase}/private-tokens`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newTokenName, scopes: ['locations.write', 'turbostatic.manage'] }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { token: CrmPrivateTokenView; rawSecret: string };
                  setTokens([d.token, ...tokens]);
                  setRevealedSecret(d.rawSecret);
                  setNewTokenName('');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" /> {t.labels.createToken}
            </button>
          </div>
          {revealedSecret && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-mono text-[11px] break-all">
              {L('Segredo da Agência (exibido uma única vez):', 'Secreto de la Agencia (mostrado una sola vez):', 'Agency Secret (shown once):')} <strong>{revealedSecret}</strong>
            </div>
          )}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {tokens.map((tk) => (
              <div key={tk.id} className="px-4 py-3 flex items-center justify-between gap-2">
                {editingTokenId === tk.id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editingTokenName}
                      onChange={(e) => setEditingTokenName(e.target.value)}
                      className="flex-1 max-w-xs px-2 py-1 rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!editingTokenName.trim()) return;
                        const res = await apiFetch(`${apiBase}/private-tokens/${tk.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ name: editingTokenName.trim() }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { token: CrmPrivateTokenView };
                          setTokens(tokens.map((x) => (x.id === tk.id ? d.token : x)));
                          setEditingTokenId(null);
                          showToast('ok', L('Chave atualizada', 'Clave actualizada', 'Key updated'));
                        }
                      }}
                      className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTokenId(null)}
                      className="p-1 rounded border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <span className="font-semibold text-slate-900">{tk.name}</span>
                    <span className="ml-2 font-mono text-slate-500">{tk.prefix}...</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5 shrink-0">
                  {!tk.revoked && editingTokenId !== tk.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTokenId(tk.id);
                        setEditingTokenName(tk.name);
                      }}
                      className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {tk.revoked ? (
                    <span className="text-rose-600 font-semibold">{L('Revogado', 'Revocado', 'Revoked')}</span>
                  ) : confirmRevokeTokenId === tk.id ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch(`${apiBase}/private-tokens/${tk.id}`, {
                            method: 'DELETE',
                            headers,
                          });
                          if (res.ok) {
                            setTokens(tokens.map((x) => (x.id === tk.id ? { ...x, revoked: true } : x)));
                            setConfirmRevokeTokenId(null);
                            showToast('ok', L('Chave revogada', 'Clave revocada', 'Key revoked'));
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        {L('Confirmar', 'Confirmar', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeTokenId(null)}
                        className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                      >
                        {L('Cancelar', 'Cancelar', 'Cancel')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeTokenId(tk.id)}
                      className="text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      {t.labels.revoke}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingKey === 'security' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> {L('Política Global de Segurança (Kore-Base)', 'Política Global de Seguridad (Kore-Base)', 'Global Security Policy (Kore-Base)')}
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.requireAdmin2fa}
              onChange={(e) => setSettings({ ...settings, requireAdmin2fa: e.target.checked })}
            />
            <span>{L('Exigir 2FA / TOTP para todos os administradores da agência', 'Exigir 2FA / TOTP para todos los administradores de la agencia', 'Require 2FA / TOTP for all agency administrators')}</span>
          </label>
          <input
            type="text"
            value={settings.ipAllowlist}
            onChange={(e) => setSettings({ ...settings, ipAllowlist: e.target.value })}
            placeholder={L('Lista de IPs permitidos (separados por vírgula)', 'Lista de IPs permitidas (separadas por coma)', 'IP Allowlist (comma separated)')}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
          />
          <button
            type="button"
            onClick={() => void saveSettings(settings)}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.labels.saveChanges}
          </button>
        </div>
      )}

      {settingKey === 'audit_logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <div className="font-bold text-sm text-slate-900">{L('Logs de Auditoria da Agência', 'Registros de Auditoría de la Agencia', 'Agency Audit Logs')}</div>
            <p className="text-slate-600">{L('Baixe a trilha completa e imutável de auditoria do Kore-Base em CSV higienizado.', 'Descarga la pista completa e inmutable de auditoría de Kore-Base en CSV sanitizado.', 'Download full immutable Kore-Base audit trail as sanitized CSV.')}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await apiFetch(`${apiBase}/audit-logs/export.csv`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) return;
              const csv = await res.text();
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'agency-audit-logs.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.labels.exportLogs}
          </button>
        </div>
      )}

      {settingKey === 'system_emails' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {settings.systemEmailTemplates.map((tpl) => (
            <div key={tpl.key} className="px-4 py-3 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">{tpl.label}</div>
                <div className="text-[11px] text-slate-500">{tpl.subject}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">{L('Ativo', 'Activo', 'Enabled')}</span>
            </div>
          ))}
        </div>
      )}

      {settingKey === 'reviews_in_conversation' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <div className="font-bold text-sm text-slate-900">{L('Avaliações em Conversas', 'Reseñas en Conversaciones', 'Reviews in Conversation')}</div>
            <p className="text-slate-600">{L('Espelhe avaliações recebidas do Google e Facebook nas threads de Conversas das sub-contas.', 'Refleja las reseñas entrantes de Google y Facebook en los hilos de Conversaciones de las subcuentas.', 'Mirror incoming Google & Facebook reviews into sub-account Conversation threads.')}</p>
          </div>
          <input
            type="checkbox"
            checked={settings.reviewsInConversations}
            onChange={(e) => void saveSettings({ reviewsInConversations: e.target.checked })}
            className="w-4 h-4 cursor-pointer"
          />
        </div>
      )}

      {!['company', 'stripe', 'compliance', 'custom_menu_links', 'announcements', 'private_integrations', 'api_keys', 'security', 'audit_logs', 'system_emails', 'reviews_in_conversation'].includes(settingKey) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="font-bold text-sm text-slate-900 capitalize">{settingKey.replace(/_/g, ' ')}</div>
          <p className="text-slate-600">
            {L(
              `Configuração da agência ativa (Telefone: ${settings.phoneProvider} | E-mail: ${settings.emailProvider} | Máx. Workflows Simultâneos: ${settings.maxConcurrentWorkflows}).`,
              `Configuración de agencia activa (Teléfono: ${settings.phoneProvider} | Correo: ${settings.emailProvider} | Máx. Workflows Simultáneos: ${settings.maxConcurrentWorkflows}).`,
              `Agency configuration active (Phone: ${settings.phoneProvider} | Email: ${settings.emailProvider} | Max Concurrent Workflows: ${settings.maxConcurrentWorkflows}).`,
            )}
          </p>
        </div>
      )}
    </div>
  );
};
