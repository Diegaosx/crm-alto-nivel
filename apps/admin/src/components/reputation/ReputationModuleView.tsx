import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmGbpChecklistItem,
  CrmListingItem,
  CrmReputationChecklistItem,
  CrmReputationSettings,
  CrmReviewItem,
  CrmReviewRequest,
  CrmReviewWidget,
  CrmVideoTestimonial,
  Locale,
  REPUTATION_WIDGET_LAYOUTS,
  ReputationTabKey,
  ReputationWidgetLayout,
  getCrmS11Translations,
} from '@kore-base/shared';
import { Check, CheckCircle2, Copy, Pencil, Send, Sparkles, Star, Trash2, Video, X } from 'lucide-react';
import { apiFetch } from '../../api';
import { ReputationSettingsTab } from './ReputationSettingsTab';

interface ReputationModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const TAB_TO_PATH: Record<ReputationTabKey, string> = {
  overview: '/reputation/overview',
  requests: '/reputation/requests',
  reviews: '/reputation/reviews',
  video_testimonials: '/reputation/video-testimonials',
  widgets: '/reputation/widgets',
  listings: '/reputation/listings',
  gbp_optimization: '/reputation/gbp-optimization',
  settings: '/reputation/settings',
};

function resolveTab(subPath: string): ReputationTabKey {
  if (subPath.startsWith('/reputation/requests')) return 'requests';
  if (subPath.startsWith('/reputation/reviews')) return 'reviews';
  if (subPath.startsWith('/reputation/video-testimonials')) return 'video_testimonials';
  if (subPath.startsWith('/reputation/widgets')) return 'widgets';
  if (subPath.startsWith('/reputation/listings')) return 'listings';
  if (subPath.startsWith('/reputation/gbp-optimization')) return 'gbp_optimization';
  if (subPath.startsWith('/reputation/settings')) return 'settings';
  return 'overview';
}

interface ReputationOverviewData {
  invitesSent: number;
  invitesGoal: number;
  reviewsReceived: number;
  avgRating: number;
  sentiment: { positive: number; neutral: number; negative: number };
  responseRate: number;
  checklist: CrmReputationChecklistItem[];
}

export const ReputationModuleView: React.FC<ReputationModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const [activeTab, setActiveTab] = useState<ReputationTabKey>(() => resolveTab(activeSubPath));
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [overview, setOverview] = useState<ReputationOverviewData | null>(null);
  const [requests, setRequests] = useState<CrmReviewRequest[]>([]);
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqChannel, setReqChannel] = useState<'sms' | 'email' | 'whatsapp'>('sms');
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [editingReqStatus, setEditingReqStatus] = useState<CrmReviewRequest['status']>('sent');
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);

  const [reviews, setReviews] = useState<CrmReviewItem[]>([]);
  const [aiSummary, setAiSummary] = useState<{ summary: string; avgRating: number; count: number } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingReplyText, setEditingReplyText] = useState('');
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<string | null>(null);

  const [testimonials, setTestimonials] = useState<CrmVideoTestimonial[]>([]);
  const [vtTitle, setVtTitle] = useState('');
  const [vtSubmitter, setVtSubmitter] = useState('');
  const [editingVtId, setEditingVtId] = useState<string | null>(null);
  const [editingVtTitle, setEditingVtTitle] = useState('');
  const [editingVtSubmitter, setEditingVtSubmitter] = useState('');
  const [confirmDeleteVtId, setConfirmDeleteVtId] = useState<string | null>(null);

  const [widgets, setWidgets] = useState<CrmReviewWidget[]>([]);
  const [widgetName, setWidgetName] = useState('');
  const [widgetLayout, setWidgetLayout] = useState<ReputationWidgetLayout>('masonry');
  const [widgetColor, setWidgetColor] = useState('#2563eb');
  const [widgetMinRating, setWidgetMinRating] = useState(4);
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [editingWidgetName, setEditingWidgetName] = useState('');
  const [editingWidgetLayout, setEditingWidgetLayout] = useState<ReputationWidgetLayout>('masonry');
  const [editingWidgetMinRating, setEditingWidgetMinRating] = useState(4);
  const [confirmDeleteWidgetId, setConfirmDeleteWidgetId] = useState<string | null>(null);

  const [listings, setListings] = useState<CrmListingItem[]>([]);
  const [gbpChecklist, setGbpChecklist] = useState<CrmGbpChecklistItem[]>([]);
  const [settings, setSettings] = useState<CrmReputationSettings | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/reputation`;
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

  const loadTab = useCallback(
    async (tab: ReputationTabKey) => {
      if (tab === 'overview') {
        const res = await apiFetch(`${apiBase}/overview`, { headers });
        if (res.ok) setOverview((await res.json()) as ReputationOverviewData);
      } else if (tab === 'requests') {
        const res = await apiFetch(`${apiBase}/requests`, { headers });
        if (res.ok) setRequests(((await res.json()) as { requests: CrmReviewRequest[] }).requests);
      } else if (tab === 'reviews') {
        const res = await apiFetch(`${apiBase}/reviews`, { headers });
        if (res.ok) setReviews(((await res.json()) as { reviews: CrmReviewItem[] }).reviews);
      } else if (tab === 'video_testimonials') {
        const res = await apiFetch(`${apiBase}/video-testimonials`, { headers });
        if (res.ok) {
          setTestimonials(((await res.json()) as { testimonials: CrmVideoTestimonial[] }).testimonials);
        }
      } else if (tab === 'widgets') {
        const res = await apiFetch(`${apiBase}/widgets`, { headers });
        if (res.ok) setWidgets(((await res.json()) as { widgets: CrmReviewWidget[] }).widgets);
      } else if (tab === 'listings') {
        const res = await apiFetch(`${apiBase}/listings`, { headers });
        if (res.ok) setListings(((await res.json()) as { listings: CrmListingItem[] }).listings);
      } else if (tab === 'gbp_optimization') {
        const res = await apiFetch(`${apiBase}/gbp`, { headers });
        if (res.ok) setGbpChecklist(((await res.json()) as { checklist: CrmGbpChecklistItem[] }).checklist);
      } else if (tab === 'settings') {
        const res = await apiFetch(`${apiBase}/settings`, { headers });
        if (res.ok) setSettings(((await res.json()) as { settings: CrmReputationSettings }).settings);
      }
    },
    [apiBase, headers]
  );

  useEffect(() => {
    void loadTab(activeTab);
  }, [activeTab, loadTab]);

  const handleSelectTab = (tab: ReputationTabKey) => {
    setActiveTab(tab);
    onNavigateSubPath(TAB_TO_PATH[tab]);
  };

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

      {/* OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">{L('Convites Enviados', 'Invitaciones Enviadas', 'Invites Sent')}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {overview.invitesSent}{' '}
                <span className="text-xs font-normal text-slate-400">/ {overview.invitesGoal}</span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">{L('Avaliações Recebidas', 'Reseñas Recibidas', 'Reviews Received')}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{overview.reviewsReceived}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">{L('Nota Média', 'Calificación Promedio', 'Average Rating')}</div>
              <div className="text-2xl font-bold text-amber-600 mt-1 flex items-center gap-1">
                {overview.avgRating}
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">{L('Taxa de Resposta', 'Tasa de Respuesta', 'Response Rate')}</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">{overview.responseRate}%</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-900">{L('Checklist de Onboarding (6 etapas)', 'Lista de Onboarding (6 pasos)', 'Onboarding Checklist (6 steps)')}</div>
              <div className="space-y-2">
                {overview.checklist.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border border-slate-100 rounded-lg px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/checklist/${item.key}/toggle`, {
                          method: 'POST',
                          headers,
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { checklist: CrmReputationChecklistItem[] };
                          setOverview({ ...overview, checklist: d.checklist });
                        }
                      }}
                      className="flex items-center gap-2 text-left cursor-pointer"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 ${item.completed ? 'text-emerald-600' : 'text-slate-300'}`}
                      />
                      <span className={item.completed ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>
                        {item.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab(item.targetTab)}
                      className="text-blue-600 font-semibold hover:underline cursor-pointer"
                    >
                      {L('Abrir', 'Abrir', 'Open')}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-900">{L('Análise de Sentimento', 'Análisis de Sentimiento', 'Sentiment Breakdown')}</div>
              {(['positive', 'neutral', 'negative'] as const).map((k) => {
                const count = overview.sentiment[k];
                const total = Math.max(1, overview.reviewsReceived);
                const pct = Math.round((count / total) * 100);
                const barClass =
                  k === 'positive'
                    ? 'bg-emerald-500'
                    : k === 'neutral'
                    ? 'bg-amber-400'
                    : 'bg-rose-500';
                return (
                  <div key={k} className="space-y-1">
                    <div className="flex justify-between capitalize">
                      <span>{k}</span>
                      <span className="font-mono">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* REQUESTS */}
      {activeTab === 'requests' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              placeholder={L('Nome do contato', 'Nombre del contacto', 'Contact name')}
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="email"
              placeholder={L('E-mail', 'Correo', 'Email')}
              value={reqEmail}
              onChange={(e) => setReqEmail(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder={L('Telefone', 'Teléfono', 'Phone')}
              value={reqPhone}
              onChange={(e) => setReqPhone(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <select
              value={reqChannel}
              onChange={(e) => setReqChannel(e.target.value as 'sms' | 'email' | 'whatsapp')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="sms">SMS</option>
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!reqName.trim()) return;
                const res = await apiFetch(`${apiBase}/requests`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    contactName: reqName,
                    contactEmail: reqEmail,
                    contactPhone: reqPhone,
                    channel: reqChannel,
                  }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { request: CrmReviewRequest };
                  setRequests([d.request, ...requests]);
                  setReqName('');
                  setReqEmail('');
                  setReqPhone('');
                  showToast('ok', L('Solicitação enviada', 'Solicitud enviada', 'Review request sent'));
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {t.labels.sendReviewRequest}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">{L('Contato', 'Contacto', 'Contact')}</th>
                  <th className="px-4 py-2">{L('Canal', 'Canal', 'Channel')}</th>
                  <th className="px-4 py-2">{L('Status', 'Estado', 'Status')}</th>
                  <th className="px-4 py-2">{L('Enviado em', 'Enviado el', 'Sent')}</th>
                  <th className="px-4 py-2 text-right">{L('Ações', 'Acciones', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2">
                      <div className="font-semibold text-slate-900">{r.contactName}</div>
                      <div className="text-[11px] text-slate-500">{r.contactEmail || r.contactPhone}</div>
                    </td>
                    <td className="px-4 py-2 uppercase font-mono">{r.channel}</td>
                    <td className="px-4 py-2">
                      {editingReqId === r.id ? (
                        <select
                          value={editingReqStatus}
                          onChange={(e) => setEditingReqStatus(e.target.value as CrmReviewRequest['status'])}
                          className="px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          {(['sent', 'opened', 'clicked', 'reviewed', 'failed'] as const).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                          {r.status}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {new Date(r.sentAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {editingReqId === r.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/requests/${r.id}`, {
                                  method: 'PATCH',
                                  headers,
                                  body: JSON.stringify({ status: editingReqStatus }),
                                });
                                if (res.ok) {
                                  const d = (await res.json()) as { request: CrmReviewRequest };
                                  setRequests(requests.map((x) => (x.id === r.id ? d.request : x)));
                                  setEditingReqId(null);
                                  showToast('ok', L('Solicitação atualizada', 'Solicitud actualizada', 'Request updated'));
                                }
                              }}
                              className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReqId(null)}
                              className="p-1 rounded border border-slate-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReqId(r.id);
                              setEditingReqStatus(r.status);
                            }}
                            className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                        {confirmDeleteReqId === r.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/requests/${r.id}`, {
                                  method: 'DELETE',
                                  headers,
                                });
                                if (res.ok) {
                                  setRequests(requests.filter((x) => x.id !== r.id));
                                  setConfirmDeleteReqId(null);
                                  showToast('ok', L('Solicitação excluída', 'Solicitud eliminada', 'Request deleted'));
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReqId(null)}
                              className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                            >
                              {L('Cancelar', 'Cancelar', 'Cancel')}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReqId(r.id)}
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

      {/* REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-4">
            <div className="font-bold text-sm text-slate-900">{L('Avaliações de Clientes', 'Reseñas de Clientes', 'Customer Reviews')} ({reviews.length})</div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/reviews/ai-summary`, {
                  method: 'POST',
                  headers,
                });
                if (res.ok) {
                  setAiSummary(
                    (await res.json()) as { summary: string; avgRating: number; count: number }
                  );
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.labels.aiSummary}
            </button>
          </div>

          {aiSummary && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-blue-900">
              <div className="font-bold mb-1">
                {L('Resumo IA', 'Resumen IA', 'AI Summary')} ({aiSummary.avgRating}/5 — {aiSummary.count} {L('avaliações', 'reseñas', 'reviews')})
              </div>
              <p>{aiSummary.summary}</p>
            </div>
          )}

          <div className="space-y-3">
            {reviews.map((rev) => (
              <div key={rev.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{rev.authorName}</span>
                    <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {rev.source}
                    </span>
                    <span
                      className={`capitalize text-[10px] px-2 py-0.5 rounded ${
                        rev.sentiment === 'positive'
                          ? 'bg-emerald-50 text-emerald-700'
                          : rev.sentiment === 'negative'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {rev.sentiment}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-500 font-bold">
                    {rev.rating}/5
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  </div>
                </div>
                <p className="text-slate-700">{rev.comment}</p>
                {rev.replyText ? (
                  editingReplyId === rev.id ? (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={editingReplyText}
                        onChange={(e) => setEditingReplyText(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editingReplyText.trim()) return;
                          const res = await apiFetch(`${apiBase}/reviews/${rev.id}/reply`, {
                            method: 'PATCH',
                            headers,
                            body: JSON.stringify({ replyText: editingReplyText.trim() }),
                          });
                          if (res.ok) {
                            const d = (await res.json()) as { review: CrmReviewItem };
                            setReviews(reviews.map((x) => (x.id === rev.id ? d.review : x)));
                            setEditingReplyId(null);
                            showToast('ok', L('Resposta atualizada', 'Respuesta actualizada', 'Reply updated'));
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        {L('Salvar', 'Guardar', 'Save')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingReplyId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                      >
                        {L('Cancelar', 'Cancelar', 'Cancel')}
                      </button>
                    </div>
                  ) : (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-600 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800">{L('Resposta do proprietário: ', 'Respuesta del propietario: ', 'Owner reply: ')}</span>
                        {rev.replyText}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReplyId(rev.id);
                            setEditingReplyText(rev.replyText || '');
                          }}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {confirmDeleteReplyId === rev.id ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`${apiBase}/reviews/${rev.id}/reply`, {
                                  method: 'DELETE',
                                  headers,
                                });
                                if (res.ok) {
                                  const d = (await res.json()) as { review: CrmReviewItem };
                                  setReviews(reviews.map((x) => (x.id === rev.id ? d.review : x)));
                                  setConfirmDeleteReplyId(null);
                                  showToast('ok', L('Resposta excluída', 'Respuesta eliminada', 'Reply deleted'));
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReplyId(null)}
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[10px] cursor-pointer"
                            >
                              {L('Cancelar', 'Cancelar', 'Cancel')}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReplyId(rev.id)}
                            className="p-1 rounded border border-slate-200 bg-white text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder={L('Escreva uma resposta...', 'Escribe una respuesta...', 'Write a reply...')}
                      value={replyDrafts[rev.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts({ ...replyDrafts, [rev.id]: e.target.value })
                      }
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const text = (replyDrafts[rev.id] || '').trim();
                        if (!text) return;
                        const res = await apiFetch(`${apiBase}/reviews/${rev.id}/reply`, {
                          method: 'POST',
                          headers,
                          body: JSON.stringify({ replyText: text }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { review: CrmReviewItem };
                          setReviews(reviews.map((x) => (x.id === rev.id ? d.review : x)));
                          showToast('ok', L('Resposta publicada', 'Respuesta publicada', 'Reply posted'));
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      {L('Responder', 'Responder', 'Reply')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIDEO TESTIMONIALS */}
      {activeTab === 'video_testimonials' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              placeholder={L('Título do depoimento', 'Título del testimonio', 'Testimonial title')}
              value={vtTitle}
              onChange={(e) => setVtTitle(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder={L('Nome do cliente', 'Nombre del cliente', 'Customer name')}
              value={vtSubmitter}
              onChange={(e) => setVtSubmitter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!vtTitle.trim()) return;
                const res = await apiFetch(`${apiBase}/video-testimonials`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ title: vtTitle, submitterName: vtSubmitter || L('Cliente', 'Cliente', 'Customer') }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { testimonial: CrmVideoTestimonial };
                  setTestimonials([d.testimonial, ...testimonials]);
                  setVtTitle('');
                  setVtSubmitter('');
                  showToast('ok', L('Depoimento criado', 'Testimonio creado', 'Video testimonial created'));
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              {L('Criar Link Coletor', 'Crear Enlace Colector', 'Create Collector Link')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {testimonials.map((vt) => (
              <div key={vt.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                {editingVtId === vt.id ? (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={editingVtTitle}
                      onChange={(e) => setEditingVtTitle(e.target.value)}
                      className="flex-1 px-2.5 py-1 rounded border border-slate-300"
                    />
                    <input
                      type="text"
                      value={editingVtSubmitter}
                      onChange={(e) => setEditingVtSubmitter(e.target.value)}
                      className="flex-1 px-2.5 py-1 rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/video-testimonials/${vt.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ title: editingVtTitle.trim(), submitterName: editingVtSubmitter.trim() }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { testimonial: CrmVideoTestimonial };
                          setTestimonials(testimonials.map((x) => (x.id === vt.id ? d.testimonial : x)));
                          setEditingVtId(null);
                          showToast('ok', L('Depoimento atualizado', 'Testimonio actualizado', 'Testimonial updated'));
                        }
                      }}
                      className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingVtId(null)}
                      className="p-1.5 rounded border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{vt.title}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                        {vt.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVtId(vt.id);
                          setEditingVtTitle(vt.title);
                          setEditingVtSubmitter(vt.submitterName);
                        }}
                        className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmDeleteVtId === vt.id ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch(`${apiBase}/video-testimonials/${vt.id}`, {
                                method: 'DELETE',
                                headers,
                              });
                              if (res.ok) {
                                setTestimonials(testimonials.filter((x) => x.id !== vt.id));
                                setConfirmDeleteVtId(null);
                                showToast('ok', L('Depoimento excluído', 'Testimonio eliminado', 'Testimonial deleted'));
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVtId(null)}
                            className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] cursor-pointer"
                          >
                            {L('Cancelar', 'Cancelar', 'Cancel')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVtId(vt.id)}
                          className="p-1 rounded border border-slate-200 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="text-slate-500">
                  {vt.submitterName} | {vt.durationSec}s
                </div>
                <div className="font-mono text-[11px] bg-slate-50 px-2 py-1 rounded border border-slate-200 truncate">
                  /api/public/video-testimonial/{vt.shareSlug}
                </div>
                <div className="flex gap-2">
                  {(['approved', 'pending', 'rejected'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`${apiBase}/video-testimonials/${vt.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ status }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { testimonial: CrmVideoTestimonial };
                          setTestimonials(testimonials.map((x) => (x.id === vt.id ? d.testimonial : x)));
                        }
                      }}
                      className={`px-2 py-1 rounded border capitalize cursor-pointer ${
                        vt.status === status
                          ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WIDGETS (5 EXACT LAYOUTS) */}
      {activeTab === 'widgets' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              placeholder={L('Nome do widget', 'Nombre del widget', 'Widget name')}
              value={widgetName}
              onChange={(e) => setWidgetName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <select
              value={widgetLayout}
              onChange={(e) => setWidgetLayout(e.target.value as ReputationWidgetLayout)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              {REPUTATION_WIDGET_LAYOUTS.map((l) => (
                <option key={l} value={l}>
                  {l.replace('_', ' ')}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={5}
              value={widgetMinRating}
              onChange={(e) => setWidgetMinRating(Number(e.target.value) || 4)}
              className="w-20 px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="color"
              value={widgetColor}
              onChange={(e) => setWidgetColor(e.target.value)}
              className="w-10 h-8 rounded border border-slate-200 cursor-pointer"
            />
            <button
              type="button"
              onClick={async () => {
                if (!widgetName.trim()) return;
                const res = await apiFetch(`${apiBase}/widgets`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    name: widgetName,
                    layout: widgetLayout,
                    minRating: widgetMinRating,
                    accentColor: widgetColor,
                  }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { widget: CrmReviewWidget };
                  setWidgets([d.widget, ...widgets]);
                  setWidgetName('');
                  showToast('ok', L('Widget de avaliações criado', 'Widget de reseñas creado', 'Review widget created'));
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {L('Criar Widget', 'Crear Widget', 'Create Widget')}
            </button>
          </div>

          <div className="space-y-3">
            {widgets.map((w) => (
              <div key={w.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                {editingWidgetId === w.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editingWidgetName}
                      onChange={(e) => setEditingWidgetName(e.target.value)}
                      className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-slate-300"
                    />
                    <select
                      value={editingWidgetLayout}
                      onChange={(e) => setEditingWidgetLayout(e.target.value as ReputationWidgetLayout)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white"
                    >
                      {REPUTATION_WIDGET_LAYOUTS.map((l) => (
                        <option key={l} value={l}>
                          {l.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={editingWidgetMinRating}
                      onChange={(e) => setEditingWidgetMinRating(Number(e.target.value) || 4)}
                      className="w-16 px-2 py-1 rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!editingWidgetName.trim()) return;
                        const res = await apiFetch(`${apiBase}/widgets/${w.id}`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({
                            name: editingWidgetName.trim(),
                            layout: editingWidgetLayout,
                            minRating: editingWidgetMinRating,
                          }),
                        });
                        if (res.ok) {
                          const d = (await res.json()) as { widget: CrmReviewWidget };
                          setWidgets(widgets.map((x) => (x.id === w.id ? d.widget : x)));
                          setEditingWidgetId(null);
                          showToast('ok', L('Widget atualizado', 'Widget actualizado', 'Widget updated'));
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      {L('Salvar', 'Guardar', 'Save')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingWidgetId(null)}
                      className="px-2 py-1 rounded border border-slate-200 cursor-pointer"
                    >
                      {L('Cancelar', 'Cancelar', 'Cancel')}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{w.name}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
                        {w.layout}
                      </span>
                      <span className="text-slate-500">min {w.minRating}+ ★</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(w.embedSnippet);
                          showToast('ok', L('Código copiado', 'Código copiado', 'Embed snippet copied'));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {L('Copiar', 'Copiar', 'Copy')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWidgetId(w.id);
                          setEditingWidgetName(w.name);
                          setEditingWidgetLayout(w.layout);
                          setEditingWidgetMinRating(w.minRating);
                        }}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteWidgetId === w.id ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch(`${apiBase}/widgets/${w.id}`, {
                                method: 'DELETE',
                                headers,
                              });
                              if (res.ok) {
                                setWidgets(widgets.filter((x) => x.id !== w.id));
                                setConfirmDeleteWidgetId(null);
                                showToast('ok', L('Widget excluído', 'Widget eliminado', 'Widget deleted'));
                              }
                            }}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWidgetId(null)}
                            className="px-1.5 py-1 rounded border border-slate-200 text-[10px] cursor-pointer"
                          >
                            {L('Cancelar', 'Cancelar', 'Cancel')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteWidgetId(w.id)}
                          className="p-1.5 rounded border border-slate-200 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto text-[11px]">
                  {w.embedSnippet}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LISTINGS (NAP) */}
      {activeTab === 'listings' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2">{L('Diretório', 'Directorio', 'Directory')}</th>
                <th className="px-4 py-2">{L('Status NAP', 'Estado NAP', 'NAP Status')}</th>
                <th className="px-4 py-2">{L('URL do Perfil', 'URL del Perfil', 'Profile URL')}</th>
                <th className="px-4 py-2">{L('Última Verificação', 'Última Verificación', 'Last Checked')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listings.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2 font-semibold text-slate-900">{item.directory}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        item.napStatus === 'synced'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.napStatus === 'mismatch'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {item.napStatus}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-mono text-blue-600">{item.profileUrl}</td>
                  <td className="px-4 py-2 text-slate-500">
                    {new Date(item.lastCheckedAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* GBP OPTIMIZATION */}
      {activeTab === 'gbp_optimization' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <div className="font-bold text-sm text-slate-900 mb-2">
            Google Business Profile Optimization Checklist
          </div>
          {gbpChecklist.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/gbp/${item.id}/toggle`, {
                  method: 'POST',
                  headers,
                });
                if (res.ok) {
                  const d = (await res.json()) as { checklist: CrmGbpChecklistItem[] };
                  setGbpChecklist(d.checklist);
                }
              }}
              className="w-full flex items-center justify-between border border-slate-100 rounded-lg px-3 py-2 text-left cursor-pointer hover:bg-slate-50"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${item.completed ? 'text-emerald-600' : 'text-slate-300'}`}
                />
                <span className={item.completed ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>
                  {item.title}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">{item.category}</span>
            </button>
          ))}
        </div>
      )}

      {/* SETTINGS (9 INTERNAL SUB-TABS) */}
      {activeTab === 'settings' && (
        <ReputationSettingsTab
          apiBase={apiBase}
          headers={headers}
          locale={locale}
          settings={settings}
          onUpdated={setSettings}
          showToast={showToast}
        />
      )}
    </div>
  );
};
