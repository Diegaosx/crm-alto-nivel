import React, { useCallback, useEffect, useState } from 'react';
import { Locale, getCrmS05Translations } from '@kore-base/shared';
import { AlertCircle, CalendarDays, CheckCircle2, Clock, Globe, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../api';

interface PublicBookingWidgetViewProps {
  slug: string;
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
}

interface PublicCalendarPayload {
  calendar: {
    id: string;
    name: string;
    slug: string;
    type: string;
    description: string;
    color: string;
    durationMinutes: number;
    timezone: string;
    collectPayment: boolean;
    priceCents: number;
    currency: string;
    customization: {
      style: 'neo' | 'classic';
      primaryColor: string;
      buttonLabel: string;
    };
  };
  date: string;
  slots: string[];
}

export function PublicBookingWidgetView({
  slug,
  locale,
  onLocaleChange,
}: PublicBookingWidgetViewProps) {
  const t = getCrmS05Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;

  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [data, setData] = useState<PublicCalendarPayload | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [bookedInfo, setBookedInfo] = useState<{
    title: string;
    startTime: string;
    meetingUrl: string;
  } | null>(null);

  const fetchCalendar = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setNotFound(false);
      setSelectedSlot('');
      try {
        const res = await apiFetch(
          `/api/public/booking/${encodeURIComponent(slug)}?date=${encodeURIComponent(date)}`,
          { signal }
        );
        if (res.status === 404) {
          setNotFound(true);
          setData(null);
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            body.error ||
              L(
                'Não foi possível carregar os horários disponíveis.',
                'No se pudieron cargar los horarios disponibles.',
                'Unable to load available slots.'
              )
          );
        }
        const payload = (await res.json()) as PublicCalendarPayload;
        setData(payload);
        if (payload.slots.length > 0) {
          setSelectedSlot(payload.slots[0]);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : L(
                'Falha ao carregar agenda.',
                'Error al cargar la agenda.',
                'Failed to load calendar.'
              )
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [slug, date, locale]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchCalendar(controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchCalendar, reloadNonce]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !name.trim() || !email.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/public/booking/${encodeURIComponent(slug)}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          slot: selectedSlot,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          notes: notes.trim(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          body.error ||
            L(
              'Não foi possível concluir o agendamento.',
              'No se pudo completar la reserva.',
              'Could not complete booking.'
            )
        );
      }
      const body = (await res.json()) as {
        appointment: { title: string; startTime: string; meetingUrl: string };
      };
      setBookedInfo(body.appointment);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L(
              'Erro de conexão ao confirmar agendamento.',
              'Error de conexión al confirmar la reserva.',
              'Network error while confirming booking.'
            )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const accent = data?.calendar.customization?.primaryColor || data?.calendar.color || '#2563eb';

  return (
    <div className="min-h-dvh w-full bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accent }}
            />
            <h1 className="text-sm font-semibold text-slate-900 truncate">
              {data?.calendar.name || t.calendars.publicWidget.title}
            </h1>
          </div>
          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Language">
            {(['pt-BR', 'es', 'en'] as Locale[]).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => onLocaleChange(loc)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                  locale === loc
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {loc === 'pt-BR' ? 'PT' : loc.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {notFound ? (
            <div className="py-10 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
              <h2 className="text-base font-semibold text-slate-900">
                {L(
                  'Agenda não encontrada',
                  'Calendario no encontrado',
                  'Booking calendar not found'
                )}
              </h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {L(
                  'O link de agendamento informado não existe ou não está mais ativo.',
                  'El enlace de reserva indicado no existe o ya no está activo.',
                  'The requested booking link does not exist or is no longer active.'
                )}
              </p>
            </div>
          ) : bookedInfo ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-semibold text-slate-900">
                {t.calendars.publicWidget.successTitle}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {t.calendars.publicWidget.successMsg}
              </p>
              <div className="inline-block text-left bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-700 space-y-1">
                <div>
                  <strong>{bookedInfo.title}</strong>
                </div>
                <div>{new Date(bookedInfo.startTime).toUTCString()}</div>
                {bookedInfo.meetingUrl && (
                  <div className="text-blue-600 break-all">{bookedInfo.meetingUrl}</div>
                )}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBookedInfo(null);
                    setName('');
                    setEmail('');
                    setPhone('');
                    setNotes('');
                    setReloadNonce((n) => n + 1);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: accent }}
                >
                  {L('Fazer novo agendamento', 'Programar otra cita', 'Book another appointment')}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              <div className="md:col-span-2 space-y-3 border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-5">
                <h2 className="text-base font-semibold text-slate-900">
                  {data?.calendar.name || slug}
                </h2>
                {data?.calendar.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {data.calendar.description}
                  </p>
                )}
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{data?.calendar.durationMinutes ?? 30} min</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-slate-400" />
                    <span>{data?.calendar.timezone || 'UTC'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    <span>{date}</span>
                  </div>
                </div>
                {data?.calendar.collectPayment && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                    {(data.calendar.priceCents / 100).toFixed(2)} {data.calendar.currency}
                  </div>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="md:col-span-3 space-y-3.5">
                {error && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2"
                  >
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {L('Tentar novamente', 'Reintentar', 'Retry')}
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.calendars.publicWidget.selectDate}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.calendars.publicWidget.selectSlot}
                  </label>
                  {loading ? (
                    <div className="text-xs text-slate-500 py-3">{t.common.loading}</div>
                  ) : !data || data.slots.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3 border border-dashed border-slate-300 rounded-lg text-center">
                      {L(
                        'Nenhum horário disponível para esta data.',
                        'No hay horarios disponibles para esta fecha.',
                        'No available slots for this date.'
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto pr-1">
                      {data.slots.map((slot) => {
                        const active = selectedSlot === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setSelectedSlot(slot)}
                            className={`px-2 py-1.5 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                              active
                                ? 'text-white border-transparent'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                            style={active ? { backgroundColor: accent } : undefined}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.calendars.publicWidget.nameLabel}
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.calendars.publicWidget.emailLabel}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.calendars.publicWidget.phoneLabel}
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {L('Observações', 'Notas', 'Notes')}
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !selectedSlot}
                    className="w-full sm:w-auto px-5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                  >
                    {submitting
                      ? t.common.loading
                      : data?.calendar.customization?.buttonLabel ||
                        t.calendars.publicWidget.confirmBtn}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
