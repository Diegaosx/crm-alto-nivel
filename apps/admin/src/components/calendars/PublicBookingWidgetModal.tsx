import React, { useEffect, useState } from 'react';
import { Locale, getCrmS05Translations } from '@kore-base/shared';
import { CalendarDays, CheckCircle2, Clock, Globe, X } from 'lucide-react';
import { apiFetch } from '../../api';

interface PublicBookingWidgetModalProps {
  open: boolean;
  slug: string;
  locale: Locale;
  onClose: () => void;
  onBooked?: () => void;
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

export function PublicBookingWidgetModal({
  open,
  slug,
  locale,
  onClose,
  onBooked,
}: PublicBookingWidgetModalProps) {
  const t = getCrmS05Translations(locale);
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicCalendarPayload | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookedInfo, setBookedInfo] = useState<{
    title: string;
    startTime: string;
    meetingUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !slug) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedSlot('');
    void apiFetch(`/api/public/booking/${encodeURIComponent(slug)}?date=${encodeURIComponent(date)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Calendar not found');
        }
        return (await res.json()) as PublicCalendarPayload;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        if (payload.slots.length > 0) setSelectedSlot(payload.slots[0]);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load slots');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, slug, date]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !name.trim() || !email.trim()) return;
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
        throw new Error(body.error || 'Booking failed');
      }
      const body = (await res.json()) as {
        appointment: { title: string; startTime: string; meetingUrl: string };
      };
      setBookedInfo(body.appointment);
      onBooked?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  const accent = data?.calendar.customization.primaryColor || data?.calendar.color || '#2563eb';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accent }}
            />
            <span className="text-sm font-semibold text-slate-900 truncate">
              {t.calendars.publicWidget.title} — /widget/booking/{slug}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[82vh] overflow-y-auto">
          {bookedInfo ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-lg font-semibold text-slate-900">
                {t.calendars.publicWidget.successTitle}
              </h3>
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
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: accent }}
                >
                  {t.common.close}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
              <div className="md:col-span-2 space-y-3 border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-4">
                <h4 className="text-base font-semibold text-slate-900">
                  {data?.calendar.name || slug}
                </h4>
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

              <form onSubmit={(e) => void handleSubmit(e)} className="md:col-span-3 space-y-3">
                {error && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {error}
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
                    <div className="text-xs text-slate-500 py-2">{t.common.loading}</div>
                  ) : !data || data.slots.length === 0 ? (
                    <div className="text-xs text-slate-500 py-2 border border-dashed border-slate-300 rounded-lg text-center">
                      No available slots for this date.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto pr-1">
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
                      {locale === 'pt-BR' ? 'Notas' : locale === 'es' ? 'Notas' : 'Notes'}
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedSlot}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                  >
                    {submitting
                      ? t.common.loading
                      : data?.calendar.customization.buttonLabel ||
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
