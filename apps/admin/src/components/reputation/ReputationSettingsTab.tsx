import React, { useEffect, useMemo, useState } from 'react';
import {
  CrmReputationSettings,
  Locale,
  REPUTATION_SETTINGS_SUB_TABS,
  ReputationSettingsSubTabKey,
  getCrmS11Translations,
} from '@kore-base/shared';
import { apiFetch } from '../../api';

interface ReputationSettingsTabProps {
  apiBase: string;
  headers: Record<string, string>;
  locale: Locale;
  settings: CrmReputationSettings | null;
  onUpdated: (s: CrmReputationSettings) => void;
  showToast: (kind: 'ok' | 'error', text: string) => void;
}

export const ReputationSettingsTab: React.FC<ReputationSettingsTabProps> = ({
  apiBase,
  headers,
  locale,
  settings,
  onUpdated,
  showToast,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [sub, setSub] = useState<ReputationSettingsSubTabKey>('reviews_ai');
  const [draft, setDraft] = useState<CrmReputationSettings | null>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!draft) return null;

  const handleSave = async () => {
    const res = await apiFetch(`${apiBase}/settings`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(draft),
    });
    if (res.ok) {
      const d = (await res.json()) as { settings: CrmReputationSettings };
      onUpdated(d.settings);
      showToast('ok', L('Configurações de reputação salvas', 'Ajustes de reputación guardados', 'Reputation settings saved'));
    } else {
      showToast('error', L('Falha ao salvar configurações', 'Error al guardar ajustes', 'Failed to save settings'));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 text-xs">
      {/* 9 Exact Internal Settings Sub-Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 space-y-1">
        {REPUTATION_SETTINGS_SUB_TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSub(key)}
            className={`w-full text-left px-3 py-2 rounded-lg font-semibold cursor-pointer ${
              sub === key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.reputationSettingsTabs[key]}
          </button>
        ))}
      </div>

      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        {sub === 'reviews_ai' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'suggestive', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDraft({ ...draft, aiMode: mode })}
                  className={`p-3 rounded-lg border text-left cursor-pointer ${
                    draft.aiMode === mode
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="font-bold uppercase text-[11px]">{mode}</div>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 items-center">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">{L('Tempo de espera (min)', 'Tiempo de espera (min)', 'Wait time (mins)')}</span>
                <input
                  type="number"
                  value={draft.waitTimeMinutes}
                  onChange={(e) =>
                    setDraft({ ...draft, waitTimeMinutes: Number(e.target.value) || 0 })
                  }
                  className="block w-28 px-3 py-1.5 rounded-lg border border-slate-200"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer mt-4">
                <input
                  type="checkbox"
                  checked={draft.dripModeEnabled}
                  onChange={(e) => setDraft({ ...draft, dripModeEnabled: e.target.checked })}
                />
                <span>{L('Responder Avaliações - Modo Drip', 'Responder Reseñas - Modo Drip', 'Respond to Reviews - Drip Mode')}</span>
              </label>
            </div>
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{L('Agentes IA de Avaliações', 'Agentes IA de Reseñas', 'Reviews AI Agents')}</span>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch(`${apiBase}/settings/starter-agents`, {
                      method: 'POST',
                      headers,
                    });
                    if (res.ok) {
                      const d = (await res.json()) as { settings: CrmReputationSettings };
                      onUpdated(d.settings);
                      showToast('ok', L('Agentes iniciais criados', 'Agentes iniciales creados', 'Starter agents created'));
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  {t.labels.createStarterAgents}
                </button>
              </div>
              {draft.aiAgents.length === 0 ? (
                <div className="text-slate-500">{L('Nenhum agente de avaliações configurado ainda.', 'Aún no hay agentes de reseñas configurados.', 'No review agents configured yet.')}</div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {draft.aiAgents.map((a) => (
                    <div key={a.id} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{a.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {a.reviewType} | {a.reviewSource} | {a.tone}
                        </div>
                      </div>
                      <span className="font-mono text-slate-600">{a.responsesCount} {L('respostas', 'respuestas', 'replies')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {sub === 'review_link' && (
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{L('Link Direto de Avaliação', 'Enlace Directo de Reseña', 'Direct Review Link')}</span>
            <input
              type="text"
              value={draft.reviewLink}
              onChange={(e) => setDraft({ ...draft, reviewLink: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
            />
          </label>
        )}

        {sub === 'sms_requests' && (
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{L('Modelo de SMS', 'Plantilla SMS', 'SMS Template')}</span>
            <textarea
              rows={3}
              value={draft.smsTemplate}
              onChange={(e) => setDraft({ ...draft, smsTemplate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
        )}

        {sub === 'email_requests' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">{L('Assunto do E-mail', 'Asunto del Correo', 'Email Subject')}</span>
              <input
                type="text"
                value={draft.emailSubject}
                onChange={(e) => setDraft({ ...draft, emailSubject: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">{L('Corpo do E-mail', 'Cuerpo del Correo', 'Email Body')}</span>
              <textarea
                rows={3}
                value={draft.emailBody}
                onChange={(e) => setDraft({ ...draft, emailBody: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
          </div>
        )}

        {sub === 'whatsapp_requests' && (
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{L('Modelo HSM do WhatsApp', 'Plantilla HSM de WhatsApp', 'WhatsApp HSM Template')}</span>
            <textarea
              rows={3}
              value={draft.whatsappTemplate}
              onChange={(e) => setDraft({ ...draft, whatsappTemplate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
        )}

        {sub === 'reviews_qr' && (
          <div className="space-y-2 text-slate-600">
            <div className="font-semibold text-slate-900">{L('QR Code de Balcão / Mesa', 'QR de Mostrador / Mesa', 'Counter / Table Reviews QR')}</div>
            <div className="font-mono bg-slate-100 px-3 py-2 rounded">/api/public/q/{draft.qrShortCode}</div>
            <p>{L('Sincronizado com o motor dinâmico de QR do Turbo-Static.', 'Sincronizado con el motor dinámico de QR de Turbo-Static.', 'Synced with Turbo-Static dynamic QR engine.')}</p>
          </div>
        )}

        {sub === 'spam_reviews' && (
          <div className="text-slate-600">
            {L(
              'A detecção automática de spam monitora padrões suspeitos e sinaliza avaliações duplicadas ou de bots para moderação.',
              'La detección automática de spam monitorea patrones sospechosos y marca reseñas duplicadas o de bots para moderación.',
              'Automated spam detection monitors suspicious patterns and flags duplicate or bot reviews for moderation.',
            )}
          </div>
        )}

        {sub === 'reviews_in_conversations' && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.mirrorInConversations}
              onChange={(e) => setDraft({ ...draft, mirrorInConversations: e.target.checked })}
            />
            <span>{L('Espelhar novas avaliações de clientes na caixa de Conversas omnichannel', 'Reflejar nuevas reseñas de clientes en la bandeja omnicanal de Conversaciones', 'Mirror new customer reviews inside omnichannel Conversations inbox')}</span>
          </label>
        )}

        {sub === 'integrations' && (
          <div className="space-y-2">
            <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
              <span className="font-semibold">{L('Perfil da Empresa no Google', 'Perfil de Empresa en Google', 'Google Business Profile')}</span>
              <span className={`text-[10px] font-bold uppercase ${draft.googleConnected ? 'text-emerald-700' : 'text-slate-400'}`}>
                {draft.googleConnected ? L('Conectado', 'Conectado', 'Connected') : L('Não conectado', 'No conectado', 'Not Connected')}
              </span>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
              <span className="font-semibold">{L('Páginas do Facebook', 'Páginas de Facebook', 'Facebook Pages')}</span>
              <span className={`text-[10px] font-bold uppercase ${draft.facebookConnected ? 'text-emerald-700' : 'text-slate-400'}`}>
                {draft.facebookConnected ? L('Conectado', 'Conectado', 'Connected') : L('Não conectado', 'No conectado', 'Not Connected')}
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleSave()}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
        >
          {t.labels.save}
        </button>
      </div>
    </div>
  );
};
