import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APPOINTMENT_STATUSES,
  AppointmentStatus,
  CALENDAR_SETTINGS_TABS,
  CALENDAR_TYPES,
  CalendarSettingsTabKey,
  CalendarSyncMode,
  CalendarType,
  CrmAppointment,
  CrmCalendar,
  CrmCalendarConnection,
  CrmCalendarGroup,
  CrmRentalItem,
  CrmServiceItem,
  Locale,
  getCrmS05Translations,
} from '@kore-base/shared';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Download,
  ExternalLink,
  Filter,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { PublicBookingWidgetModal } from './PublicBookingWidgetModal';

interface CalendarsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
  forceTab?: 'view' | 'appointments' | 'settings';
}

type MainTab = 'view' | 'appointments' | 'settings';
type GridMode = 'day' | 'week' | 'month';
type ViewTypeFilter = 'all' | 'appointments' | 'blocked';
type CategoryFilter = 'meetings' | 'services' | 'rentals' | 'all';
type ConfigTab =
  | 'meetingDetails'
  | 'availability'
  | 'formsPayment'
  | 'notifications'
  | 'customizations';

const HOUR_HEIGHT_PX = 56;
const HOURS_24 = Array.from({ length: 24 }, (_, i) => i);

function formatLocalGmtOffset(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `GMT ${sign}${hh}:${mm}`;
}

function formatHourLabel(hour: number, locale: Locale): string {
  if (locale === 'en') {
    if (hour === 0) return '12:00 AM';
    if (hour < 12) return `${String(hour).padStart(2, '0')}:00 AM`;
    if (hour === 12) return '12:00 PM';
    return `${String(hour - 12).padStart(2, '0')}:00 PM`;
  }
  return `${String(hour).padStart(2, '0')}:00`;
}

function formatDateRangeLabel(days: Date[], gridMode: GridMode, locale: Locale): string {
  if (days.length === 0) return '';
  if (gridMode === 'day') {
    return days[0].toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (gridMode === 'month') {
    const mid = days[Math.floor(days.length / 2)] || days[0];
    return mid.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  }
  const first = days[0];
  const last = days[days.length - 1];
  if (first.getMonth() === last.getMonth()) {
    const month = first.toLocaleDateString(locale, { month: 'short' });
    return `${month} ${first.getDate()} – ${last.getDate()}, ${last.getFullYear()}`;
  }
  const m1 = first.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const m2 = last.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${m1} – ${m2}`;
}

function dateKeyLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CalendarsModuleView({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
  forceTab,
}: CalendarsModuleViewProps) {
  const t = getCrmS05Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;

  const activeTab: MainTab = useMemo(() => {
    if (forceTab) return forceTab;
    if (activeSubPath.startsWith('/calendars/appointments')) return 'appointments';
    if (activeSubPath.startsWith('/settings/calendars')) return 'settings';
    return 'view';
  }, [activeSubPath, forceTab]);

  const [gridMode, setGridMode] = useState<GridMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [filterOpen, setFilterOpen] = useState(true);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [viewTypeFilter, setViewTypeFilter] = useState<ViewTypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('meetings');
  const [filterSearch, setFilterSearch] = useState('');
  const [usersOpen, setUsersOpen] = useState(true);
  const [calendarsOpen, setCalendarsOpen] = useState(true);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [selectedOwners, setSelectedOwners] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const timeGridScrollRef = useRef<HTMLDivElement | null>(null);

  const [calendars, setCalendars] = useState<CrmCalendar[]>([]);
  const [groups, setGroups] = useState<CrmCalendarGroup[]>([]);
  const [appointments, setAppointments] = useState<CrmAppointment[]>([]);
  const [services, setServices] = useState<CrmServiceItem[]>([]);
  const [rentals, setRentals] = useState<CrmRentalItem[]>([]);
  const [connections, setConnections] = useState<CrmCalendarConnection[]>([]);

  const [listFilter, setListFilter] = useState<'upcoming' | 'cancelled' | 'all'>('all');
  const [settingsTab, setSettingsTab] = useState<CalendarSettingsTabKey>('meetings');

  const [selectedCalendarIds, setSelectedCalendarIds] = useState<string[]>([]);
  const [selectedAppt, setSelectedAppt] = useState<CrmAppointment | null>(null);

  const [bookModalKind, setBookModalKind] = useState<'appointment' | 'blocked_time' | null>(null);
  const [bookForm, setBookForm] = useState({
    calendarId: '',
    title: '',
    contactName: '',
    contactEmail: '',
    date: new Date().toISOString().slice(0, 10),
    time: '14:00',
    durationMinutes: '30',
    notes: '',
  });

  const [editingCalendar, setEditingCalendar] = useState<CrmCalendar | null>(null);
  const [configTab, setConfigTab] = useState<ConfigTab>('meetingDetails');
  const [createCalOpen, setCreateCalOpen] = useState(false);
  const [newCalType, setNewCalType] = useState<CalendarType>('personal_booking');
  const [newCalName, setNewCalName] = useState('');
  const [confirmDeleteCalId, setConfirmDeleteCalId] = useState<string | null>(null);
  const [confirmDeleteApptId, setConfirmDeleteApptId] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<CrmServiceItem | null>(null);
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState<string | null>(null);
  const [newService, setNewService] = useState({
    name: '',
    category: 'Consulting',
    durationMinutes: '60',
    priceDollars: '150',
    staffName: 'Specialist',
    resourceRoom: 'Room A',
  });

  const [rentalModalOpen, setRentalModalOpen] = useState(false);
  const [editingRental, setEditingRental] = useState<CrmRentalItem | null>(null);
  const [confirmDeleteRentalId, setConfirmDeleteRentalId] = useState<string | null>(null);
  const [confirmDeleteConnId, setConfirmDeleteConnId] = useState<string | null>(null);
  const [newRental, setNewRental] = useState({
    name: '',
    unitLabel: 'unit',
    quantityAvailable: '3',
    pricePerDayDollars: '120',
    depositDollars: '50',
  });

  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const loadAll = useCallback(async () => {
    const authHeaders = { Authorization: `Bearer ${token}` };
    const [calRes, grpRes, apptRes, svcRes, rntRes, connRes] = await Promise.all([
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/calendars`, {
        headers: authHeaders,
      }),
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/calendar-groups`, {
        headers: authHeaders,
      }),
      apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/appointments?filter=${encodeURIComponent(listFilter)}`,
        { headers: authHeaders }
      ),
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/calendar-services`, {
        headers: authHeaders,
      }),
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/calendar-rentals`, {
        headers: authHeaders,
      }),
      apiFetch(`/api/v1/locations/${encodeURIComponent(locationId)}/calendar-connections`, {
        headers: authHeaders,
      }),
    ]);
    if (calRes.ok) {
      const data = (await calRes.json()) as { calendars: CrmCalendar[] };
      setCalendars(data.calendars ?? []);
    }
    if (grpRes.ok) {
      const data = (await grpRes.json()) as { groups: CrmCalendarGroup[] };
      setGroups(data.groups ?? []);
    }
    if (apptRes.ok) {
      const data = (await apptRes.json()) as { appointments: CrmAppointment[] };
      setAppointments(data.appointments ?? []);
    }
    if (svcRes.ok) {
      const data = (await svcRes.json()) as { services: CrmServiceItem[] };
      setServices(data.services ?? []);
    }
    if (rntRes.ok) {
      const data = (await rntRes.json()) as { rentals: CrmRentalItem[] };
      setRentals(data.rentals ?? []);
    }
    if (connRes.ok) {
      const data = (await connRes.json()) as { connections: CrmCalendarConnection[] };
      setConnections(data.connections ?? []);
    }
  }, [locationId, token, listFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeTab === 'view' && (gridMode === 'week' || gridMode === 'day') && timeGridScrollRef.current) {
      const targetHour = Math.max(0, new Date().getHours() - 2);
      timeGridScrollRef.current.scrollTop = targetHour * HOUR_HEIGHT_PX;
    }
  }, [activeTab, gridMode]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (selectedCalendarIds.length > 0 && !selectedCalendarIds.includes(a.calendarId)) return false;
      if (selectedOwners.length > 0 && !selectedOwners.includes(a.assignedTo)) return false;
      if (selectedGroupIds.length > 0) {
        const cal = calendars.find((c) => c.id === a.calendarId);
        if (!cal || !cal.groupId || !selectedGroupIds.includes(cal.groupId)) return false;
      }
      if (viewTypeFilter === 'appointments' && a.kind === 'blocked_time') return false;
      if (viewTypeFilter === 'blocked' && a.kind !== 'blocked_time') return false;
      return true;
    });
  }, [appointments, selectedCalendarIds, selectedOwners, selectedGroupIds, viewTypeFilter, calendars]);

  const visibleDays = useMemo(() => {
    const start = new Date(anchorDate);
    if (gridMode === 'day') {
      return [start];
    }
    if (gridMode === 'week') {
      const dayOfWeek = start.getDay();
      start.setDate(start.getDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }
    const first = new Date(start.getFullYear(), start.getMonth(), 1);
    const offset = first.getDay();
    first.setDate(1 - offset);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(first);
      d.setDate(first.getDate() + i);
      return d;
    });
  }, [anchorDate, gridMode]);

  const stepAnchor = (dir: -1 | 1) => {
    const next = new Date(anchorDate);
    if (gridMode === 'day') next.setDate(next.getDate() + dir);
    else if (gridMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setAnchorDate(next);
  };

  const handleExportCsv = async () => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/appointments-export`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'appointments.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookModalKind) return;
    const startMs = Date.parse(`${bookForm.date}T${bookForm.time}:00.000Z`);
    const endIso = new Date(startMs + (Number(bookForm.durationMinutes) || 30) * 60_000).toISOString();
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/appointments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          calendarId: bookForm.calendarId || calendars[0]?.id || '',
          title:
            bookForm.title.trim() ||
            (bookModalKind === 'blocked_time' ? 'Blocked Off Time' : 'Appointment'),
          kind: bookModalKind,
          contactName: bookForm.contactName.trim(),
          contactEmail: bookForm.contactEmail.trim(),
          startTime: `${bookForm.date}T${bookForm.time}:00.000Z`,
          endTime: endIso,
          notes: bookForm.notes.trim(),
          status: 'confirmed',
        }),
      }
    );
    if (res.ok) {
      setBookModalKind(null);
      void loadAll();
    }
  };

  const handleUpdateApptStatus = async (apptId: string, status: AppointmentStatus) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/appointments/${encodeURIComponent(apptId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status }),
      }
    );
    if (res.ok) {
      setSelectedAppt((prev) => (prev && prev.id === apptId ? { ...prev, status } : prev));
      void loadAll();
    }
  };

  const handleDeleteAppt = async (apptId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/appointments/${encodeURIComponent(apptId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setSelectedAppt(null);
      void loadAll();
    }
  };

  const handleCreateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCalName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendars`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: newCalType,
          name: newCalName.trim(),
        }),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { calendar: CrmCalendar };
      setCreateCalOpen(false);
      setNewCalName('');
      await loadAll();
      setEditingCalendar(data.calendar);
      setConfigTab('meetingDetails');
    }
  };

  const handleSaveCalendarConfig = async () => {
    if (!editingCalendar) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendars/${encodeURIComponent(editingCalendar.id)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify(editingCalendar),
      }
    );
    if (res.ok) {
      setEditingCalendar(null);
      void loadAll();
    }
  };

  const handleCopyEmbed = (slug: string) => {
    const snippet = `<iframe src="${window.location.origin}/widget/booking/${slug}" style="width:100%;border:none;min-height:640px;"></iframe>`;
    void navigator.clipboard?.writeText(snippet);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingService
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-services/${encodeURIComponent(editingService.id)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-services`;
    const res = await apiFetch(url, {
      method: editingService ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({
        name: newService.name.trim(),
        category: newService.category.trim(),
        durationMinutes: Number(newService.durationMinutes) || 60,
        priceCents: Math.round((Number(newService.priceDollars) || 0) * 100),
        staffName: newService.staffName.trim(),
        resourceRoom: newService.resourceRoom.trim(),
      }),
    });
    if (res.ok) {
      setServiceModalOpen(false);
      setEditingService(null);
      setNewService({
        name: '',
        category: 'Consulting',
        durationMinutes: '60',
        priceDollars: '150',
        staffName: 'Specialist',
        resourceRoom: 'Room A',
      });
      void loadAll();
    }
  };

  const handleCreateRental = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingRental
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-rentals/${encodeURIComponent(editingRental.id)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-rentals`;
    const res = await apiFetch(url, {
      method: editingRental ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({
        name: newRental.name.trim(),
        unitLabel: newRental.unitLabel.trim(),
        quantityAvailable: Number(newRental.quantityAvailable) || 1,
        pricePerDayCents: Math.round((Number(newRental.pricePerDayDollars) || 0) * 100),
        depositCents: Math.round((Number(newRental.depositDollars) || 0) * 100),
      }),
    });
    if (res.ok) {
      setRentalModalOpen(false);
      setEditingRental(null);
      setNewRental({
        name: '',
        unitLabel: 'unit',
        quantityAvailable: '3',
        pricePerDayDollars: '120',
        depositDollars: '50',
      });
      void loadAll();
    }
  };

  const handleConnectionChange = async (
    conn: CrmCalendarConnection,
    updates: { connected?: boolean; syncMode?: CalendarSyncMode; accountEmail?: string }
  ) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-connections/${encodeURIComponent(conn.id)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          connected: updates.connected ?? conn.connected,
          syncMode: updates.syncMode ?? conn.syncMode,
          accountEmail: updates.accountEmail ?? (conn.accountEmail || 'team@crm.local'),
        }),
      }
    );
    if (res.ok) void loadAll();
  };

  const handleDeleteConnection = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-connections/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeleteConnId(null);
      void loadAll();
    }
  };

  const handleDeleteCalendar = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendars/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeleteCalId(null);
      void loadAll();
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-groups`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: newGroupName.trim() }),
      }
    );
    if (res.ok) {
      setNewGroupName('');
      void loadAll();
    }
  };

  const handleRenameGroup = async (groupId: string) => {
    if (!editingGroupName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-groups/${encodeURIComponent(groupId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ name: editingGroupName.trim() }),
      }
    );
    if (res.ok) {
      setEditingGroupId(null);
      setEditingGroupName('');
      void loadAll();
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-groups/${encodeURIComponent(groupId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      setConfirmDeleteGroupId(null);
      setSelectedGroupIds((prev) => prev.filter((id) => id !== groupId));
      void loadAll();
    }
  };

  const statusBadgeClass = (st: AppointmentStatus) => {
    if (st === 'showed') return 'bg-emerald-100 text-emerald-700';
    if (st === 'cancelled' || st === 'invalid') return 'bg-rose-100 text-rose-700';
    if (st === 'no_show') return 'bg-amber-100 text-amber-700';
    return 'bg-blue-100 text-blue-700';
  };

  const uniqueOwners = useMemo(
    () => Array.from(new Set(appointments.map((a) => a.assignedTo).filter(Boolean))),
    [appointments]
  );

  const gmtLabel = useMemo(() => formatLocalGmtOffset(), []);
  const dateRangeLabel = useMemo(
    () => formatDateRangeLabel(visibleDays, gridMode, locale),
    [visibleDays, gridMode, locale]
  );
  const nowMinutes = nowTick.getHours() * 60 + nowTick.getMinutes();
  const todayKey = dateKeyLocal(nowTick);

  const filteredOwnerOptions = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return uniqueOwners;
    return uniqueOwners.filter((u) => u.toLowerCase().includes(q));
  }, [uniqueOwners, filterSearch]);

  const filteredCalendarOptions = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return calendars;
    return calendars.filter((c) => c.name.toLowerCase().includes(q));
  }, [calendars, filterSearch]);

  const filteredGroupOptions = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, filterSearch]);

  const clearAllFilters = () => {
    setSelectedCalendarIds([]);
    setSelectedOwners([]);
    setSelectedGroupIds([]);
    setViewTypeFilter('all');
    setFilterSearch('');
  };

  const openBookAtSlot = (day: Date, hour: number) => {
    setBookForm((p) => ({
      ...p,
      calendarId: p.calendarId || calendars[0]?.id || '',
      date: dateKeyLocal(day),
      time: `${String(hour).padStart(2, '0')}:00`,
      durationMinutes: '30',
      title: '',
    }));
    setBookModalKind('appointment');
  };

  const viewModeLabel =
    gridMode === 'day'
      ? locale === 'pt-BR'
        ? 'Visão diária'
        : locale === 'es'
          ? 'Vista diaria'
          : 'Day view'
      : gridMode === 'month'
        ? locale === 'pt-BR'
          ? 'Visão mensal'
          : locale === 'es'
            ? 'Vista mensual'
            : 'Month view'
        : locale === 'pt-BR'
          ? 'Visão semanal'
          : locale === 'es'
            ? 'Vista semanal'
            : 'Week view';

  return (
    <div className={activeTab === 'view' ? 'h-full min-h-[calc(100dvh-50px)] flex flex-col bg-white overflow-hidden' : 'w-full space-y-4'}>
      {/* TAB 1: CALENDAR VIEW — Exact GHL v2 Single Toolbar + 24h Hourly Grid + Manage View Sidebar */}
      {activeTab === 'view' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left main calendar area */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
            {/* Single GHL Toolbar Row (no duplicate sub-nav pill bar!) */}
            <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnchorDate(new Date())}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[12.5px] font-medium text-slate-700 cursor-pointer"
                >
                  {t.calendars.today}
                </button>

                <div className="inline-flex items-center rounded-md border border-slate-300 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => stepAnchor(-1)}
                    aria-label={L('Anterior', 'Anterior', 'Previous')}
                    className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1.5 text-[12.5px] font-medium text-slate-800 whitespace-nowrap select-none">
                    {dateRangeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepAnchor(1)}
                    aria-label={L('Próximo', 'Siguiente', 'Next')}
                    className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative">
                  <select
                    aria-label={viewModeLabel}
                    value={gridMode}
                    onChange={(e) => setGridMode(e.target.value as GridMode)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[12.5px] font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500"
                  >
                    <option value="day">
                      {locale === 'pt-BR' ? 'Visão diária' : locale === 'es' ? 'Vista diaria' : 'Day view'}
                    </option>
                    <option value="week">
                      {locale === 'pt-BR' ? 'Visão semanal' : locale === 'es' ? 'Vista semanal' : 'Week view'}
                    </option>
                    <option value="month">
                      {locale === 'pt-BR' ? 'Visão mensal' : locale === 'es' ? 'Vista mensual' : 'Month view'}
                    </option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative">
                  <select
                    aria-label={L('Categoria', 'Categoría', 'Category')}
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-blue-200 bg-blue-50/70 text-[12.5px] font-medium text-[#155eef] cursor-pointer focus:outline-none"
                  >
                    <option value="meetings">
                      {locale === 'pt-BR' ? 'Reuniões' : locale === 'es' ? 'Reuniones' : 'Meetings'}
                    </option>
                    <option value="services">
                      {locale === 'pt-BR' ? 'Serviços' : locale === 'es' ? 'Servicios' : 'Services'}
                    </option>
                    <option value="rentals">
                      {locale === 'pt-BR' ? 'Locações' : locale === 'es' ? 'Alquileres' : 'Rentals'}
                    </option>
                    <option value="all">
                      {locale === 'pt-BR' ? 'Todos' : locale === 'es' ? 'Todos' : 'All'}
                    </option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#155eef] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="flex items-center gap-2 relative">
                <button
                  type="button"
                  onClick={() => setFilterOpen((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12.5px] font-medium cursor-pointer transition-colors ${
                    filterOpen
                      ? 'border-blue-300 bg-blue-50/70 text-[#155eef]'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>
                    {locale === 'pt-BR'
                      ? 'Gerenciar visão'
                      : locale === 'es'
                        ? 'Gestionar vista'
                        : 'Manage view'}
                  </span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((p) => !p)}
                    aria-label="More options"
                    className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {moreMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setMoreMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute right-0 top-9 z-30 w-48 bg-white border border-slate-200 rounded-lg shadow-xl py-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            void handleExportCsv();
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {t.common.exportCsv}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            onNavigateSubPath('/settings/calendars');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {t.calendars.tabs.settings}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            void loadAll();
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {locale === 'pt-BR' ? 'Atualizar' : locale === 'es' ? 'Actualizar' : 'Refresh'}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNewMenuOpen((p) => !p)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-[#155eef] hover:bg-[#004eeb] text-white text-[12.5px] font-semibold cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.calendars.newBtn.replace(/^\+\s*/, '')}</span>
                  </button>
                  {newMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setNewMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute right-0 top-9 z-30 w-52 bg-white border border-slate-200 rounded-lg shadow-xl p-1">
                        <button
                          type="button"
                          onClick={() => {
                            setNewMenuOpen(false);
                            setBookModalKind('appointment');
                            setBookForm((p) => ({ ...p, calendarId: p.calendarId || calendars[0]?.id || '' }));
                          }}
                          className="w-full text-left px-3 py-2 rounded text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          {t.calendars.bookAppointment}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewMenuOpen(false);
                            setBookModalKind('blocked_time');
                            setBookForm((p) => ({ ...p, calendarId: p.calendarId || calendars[0]?.id || '' }));
                          }}
                          className="w-full text-left px-3 py-2 rounded text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          {t.calendars.addBlockedTime}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* DAY / WEEK: Real 24-Hour GHL Time Grid with Red Live Time Line */}
            {(gridMode === 'day' || gridMode === 'week') && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {/* Sticky Day Column Headers */}
                <div className="shrink-0 flex border-b border-slate-200 bg-white pr-[10px]">
                  <div className="w-[68px] shrink-0 border-r border-slate-200 px-1.5 py-2 text-[10px] font-medium text-slate-500 text-center leading-tight flex flex-col justify-center">
                    <span>{gmtLabel.split(' ')[0]}</span>
                    <span>{gmtLabel.split(' ')[1]}</span>
                  </div>
                  <div className={`flex-1 grid ${gridMode === 'day' ? 'grid-cols-1' : 'grid-cols-7'} divide-x divide-slate-200`}>
                    {visibleDays.map((day) => {
                      const key = dateKeyLocal(day);
                      const isToday = key === todayKey;
                      const weekday = day.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
                      return (
                        <div key={key} className="py-2.5 text-center">
                          <span
                            className={`text-[13.5px] ${
                              isToday ? 'font-bold text-[#155eef]' : 'font-medium text-slate-600'
                            }`}
                          >
                            {day.getDate()} {weekday.charAt(0).toUpperCase() + weekday.slice(1)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* All-Day Row */}
                <div className="shrink-0 flex border-b border-slate-200 bg-white pr-[10px]">
                  <div className="w-[68px] shrink-0 border-r border-slate-200 px-2 py-1.5 text-[11px] text-slate-500 text-right">
                    {locale === 'pt-BR' ? 'Dia todo' : locale === 'es' ? 'Todo el día' : 'All day'}
                  </div>
                  <div className={`flex-1 grid ${gridMode === 'day' ? 'grid-cols-1' : 'grid-cols-7'} divide-x divide-slate-200 min-h-[28px]`}>
                    {visibleDays.map((day) => (
                      <div key={`all-${dateKeyLocal(day)}`} className="px-1 py-0.5" />
                    ))}
                  </div>
                </div>

                {/* Scrollable 24-Hour Grid */}
                <div ref={timeGridScrollRef} className="flex-1 overflow-y-auto overflow-x-auto bg-white">
                  <div className="flex relative" style={{ height: `${HOURS_24.length * HOUR_HEIGHT_PX}px`, minWidth: gridMode === 'week' ? '680px' : '320px' }}>
                    {/* Left Hour Gutter */}
                    <div className="w-[68px] shrink-0 border-r border-slate-200 relative bg-white select-none">
                      {HOURS_24.map((h) => (
                        <div
                          key={h}
                          className="pr-2 text-right text-[11px] text-slate-500 border-b border-slate-100 flex items-start justify-end pt-1"
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        >
                          {formatHourLabel(h, locale)}
                        </div>
                      ))}
                      {/* Live Red Time Arrow */}
                      <div
                        className="absolute right-0 -translate-y-1/2 w-0 h-0 border-y-[5px] border-y-transparent border-l-[6px] border-l-rose-500 z-20 pointer-events-none"
                        style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT_PX}px` }}
                      />
                    </div>

                    {/* Day Columns */}
                    <div className={`flex-1 grid ${gridMode === 'day' ? 'grid-cols-1' : 'grid-cols-7'} divide-x divide-slate-200 relative`}>
                      {/* Live Red Current-Time Horizontal Line */}
                      <div
                        className="absolute inset-x-0 h-[1.5px] bg-rose-500 z-10 pointer-events-none"
                        style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT_PX}px` }}
                      />

                      {visibleDays.map((day) => {
                        const key = dateKeyLocal(day);
                        const dayEvents = filteredAppointments.filter((a) =>
                          a.startTime.startsWith(key)
                        );

                        return (
                          <div key={key} className="relative">
                            {HOURS_24.map((h) => (
                              <button
                                key={h}
                                type="button"
                                onClick={() => openBookAtSlot(day, h)}
                                aria-label={`Book ${key} ${h}:00`}
                                className="w-full block border-b border-slate-100 hover:bg-blue-50/40 transition-colors cursor-pointer"
                                style={{ height: `${HOUR_HEIGHT_PX}px` }}
                              />
                            ))}

                            {/* Positioned Event Blocks */}
                            {dayEvents.map((ev) => {
                              const startDate = new Date(ev.startTime);
                              const endDate = new Date(ev.endTime);
                              const startMin =
                                Number.isNaN(startDate.getTime())
                                  ? 9 * 60
                                  : startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
                              const endMin =
                                Number.isNaN(endDate.getTime())
                                  ? startMin + 45
                                  : Math.max(startMin + 25, endDate.getUTCHours() * 60 + endDate.getUTCMinutes());
                              const topPx = (startMin / 60) * HOUR_HEIGHT_PX;
                              const heightPx = Math.max(26, ((endMin - startMin) / 60) * HOUR_HEIGHT_PX);
                              const isBlocked = ev.kind === 'blocked_time';

                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAppt(ev);
                                  }}
                                  className="absolute left-1 right-1 z-20 rounded-md px-2 py-1 text-left text-[11px] leading-tight overflow-hidden shadow-xs cursor-pointer hover:opacity-95 transition-opacity border"
                                  style={{
                                    top: `${topPx}px`,
                                    height: `${heightPx}px`,
                                    backgroundColor: isBlocked ? '#f1f5f9' : ev.color || '#155eef',
                                    borderColor: isBlocked ? '#cbd5e1' : 'rgba(255,255,255,0.2)',
                                    color: isBlocked ? '#334155' : '#ffffff',
                                  }}
                                >
                                  <div className="font-semibold truncate">
                                    {ev.startTime.slice(11, 16)} {ev.title}
                                  </div>
                                  {heightPx >= 40 && ev.contactName && (
                                    <div className="text-[10px] opacity-90 truncate">
                                      {ev.contactName}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MONTH VIEW */}
            {gridMode === 'month' && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-white">
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
                  {visibleDays.slice(0, 7).map((d) => (
                    <div key={`mh-${d.getDay()}`} className="px-2 py-2 text-center text-[11px] font-semibold uppercase text-slate-500">
                      {d.toLocaleDateString(locale, { weekday: 'short' })}
                    </div>
                  ))}
                </div>
                <div className="flex-1 grid grid-cols-7 divide-x divide-y divide-slate-200 overflow-y-auto">
                  {visibleDays.map((day) => {
                    const key = dateKeyLocal(day);
                    const isToday = key === todayKey;
                    const inMonth = day.getMonth() === anchorDate.getMonth();
                    const dayEvents = filteredAppointments.filter((a) => a.startTime.startsWith(key));
                    return (
                      <div
                        key={key}
                        onClick={() => openBookAtSlot(day, 9)}
                        className={`p-2 min-h-[110px] cursor-pointer hover:bg-blue-50/30 transition-colors ${
                          inMonth ? 'bg-white' : 'bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className={`text-[11px] font-semibold w-6 h-6 inline-flex items-center justify-center rounded-full ${
                              isToday
                                ? 'bg-[#155eef] text-white'
                                : inMonth
                                  ? 'text-slate-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {day.getDate()}
                          </span>
                        </div>
                        <div className="space-y-1">
                          {dayEvents.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedAppt(ev);
                              }}
                              className="w-full text-left px-1.5 py-0.5 rounded text-[10.5px] font-medium truncate cursor-pointer hover:opacity-90"
                              style={{
                                backgroundColor: ev.kind === 'blocked_time' ? '#64748b' : ev.color || '#155eef',
                                color: '#fff',
                              }}
                            >
                              {ev.startTime.slice(11, 16)} {ev.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Manage View Sidebar (100% GHL v2 Parity) */}
          {filterOpen && (
            <aside className="hidden lg:flex w-[285px] shrink-0 border-l border-slate-200 bg-white flex-col overflow-y-auto">
              <div className="px-4 py-3.5 flex items-center justify-between border-b border-slate-100">
                <h3 className="text-[14px] font-semibold text-slate-900">
                  {locale === 'pt-BR'
                    ? 'Gerenciar visão'
                    : locale === 'es'
                      ? 'Gestionar vista'
                      : 'Manage view'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  aria-label={L('Fechar', 'Cerrar', 'Close')}
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-5">
                {/* View by type card */}
                <div className="rounded-xl bg-[#f4f7fc] border border-slate-200/70 p-4 space-y-2.5">
                  <div className="text-[13px] font-semibold text-slate-900">
                    {locale === 'pt-BR'
                      ? 'Visualizar por tipo'
                      : locale === 'es'
                        ? 'Ver por tipo'
                        : 'View by type'}
                  </div>
                  {(
                    [
                      { key: 'all', label: locale === 'pt-BR' ? 'Todos' : locale === 'es' ? 'Todos' : 'All' },
                      {
                        key: 'appointments',
                        label:
                          locale === 'pt-BR'
                            ? 'Agendamentos'
                            : locale === 'es'
                              ? 'Citas'
                              : 'Appointments',
                      },
                      {
                        key: 'blocked',
                        label:
                          locale === 'pt-BR'
                            ? 'Horários bloqueados'
                            : locale === 'es'
                              ? 'Bloqueos'
                              : 'Blocked slots',
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2.5 text-[13px] text-slate-700 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="viewByType"
                        checked={viewTypeFilter === opt.key}
                        onChange={() => setViewTypeFilter(opt.key)}
                        className="accent-[#155eef] w-4 h-4"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                {/* Filters section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-slate-900">
                      {t.calendars.filters}
                    </span>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-[12px] font-semibold text-[#155eef] hover:underline cursor-pointer"
                    >
                      × {locale === 'pt-BR' ? 'Limpar tudo' : locale === 'es' ? 'Limpiar todo' : 'Clear all'}
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={filterSearch}
                      onChange={(e) => setFilterSearch(e.target.value)}
                      placeholder={
                        locale === 'pt-BR'
                          ? 'Buscar usuários, agendas ou grupos'
                          : locale === 'es'
                            ? 'Buscar usuarios, agendas o grupos'
                            : 'Search users, calendars, or groups'
                      }
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-[12px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Accordion: Users */}
                  <div className="border-b border-slate-100 pb-2">
                    <button
                      type="button"
                      onClick={() => setUsersOpen((p) => !p)}
                      className="w-full py-1.5 flex items-center justify-between text-[13px] font-semibold text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {usersOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{t.calendars.filterGroups.users}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-[#155eef] text-[10.5px] font-semibold tabular-nums">
                          {selectedOwners.length > 0 ? selectedOwners.length : uniqueOwners.length}
                        </span>
                      </span>
                    </button>
                    {usersOpen && (
                      <div className="mt-1 pl-5 space-y-1.5">
                        {filteredOwnerOptions.length === 0 ? (
                          <div className="text-[11.5px] text-slate-400">-</div>
                        ) : (
                          filteredOwnerOptions.map((owner) => {
                            const checked = selectedOwners.includes(owner);
                            return (
                              <label key={owner} className="flex items-center gap-2 text-[12.5px] text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedOwners((prev) =>
                                      prev.includes(owner) ? prev.filter((o) => o !== owner) : [...prev, owner]
                                    )
                                  }
                                  className="accent-amber-500 rounded"
                                />
                                <span className="truncate">{owner}</span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion: Calendars */}
                  <div className="border-b border-slate-100 pb-2">
                    <button
                      type="button"
                      onClick={() => setCalendarsOpen((p) => !p)}
                      className="w-full py-1.5 flex items-center justify-between text-[13px] font-semibold text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {calendarsOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{t.calendars.filterGroups.calendars}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-semibold tabular-nums">
                          {selectedCalendarIds.length > 0 ? selectedCalendarIds.length : calendars.length}
                        </span>
                      </span>
                    </button>
                    {calendarsOpen && (
                      <div className="mt-1 pl-5 space-y-1.5">
                        {filteredCalendarOptions.map((c) => {
                          const active = selectedCalendarIds.includes(c.id);
                          return (
                            <label key={c.id} className="flex items-center gap-2 text-[12.5px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={active}
                                onChange={() =>
                                  setSelectedCalendarIds((prev) =>
                                    prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                                  )
                                }
                                className="accent-[#155eef] rounded"
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: c.color }}
                              />
                              <span className="truncate">{c.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Accordion: Groups */}
                  <div className="pb-2">
                    <button
                      type="button"
                      onClick={() => setGroupsOpen((p) => !p)}
                      className="w-full py-1.5 flex items-center justify-between text-[13px] font-semibold text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {groupsOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{t.calendars.filterGroups.groups}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-semibold tabular-nums">
                          {selectedGroupIds.length > 0 ? selectedGroupIds.length : groups.length}
                        </span>
                      </span>
                    </button>
                    {groupsOpen && (
                      <div className="mt-1 pl-5 space-y-1.5">
                        {filteredGroupOptions.map((g) => {
                          const checked = selectedGroupIds.includes(g.id);
                          return (
                            <label key={g.id} className="flex items-center gap-2 text-[12.5px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedGroupIds((prev) =>
                                    prev.includes(g.id) ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                                  )
                                }
                                className="accent-[#155eef] rounded"
                              />
                              <span className="truncate">{g.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* TAB 2: APPOINTMENT LIST VIEW */}
      {activeTab === 'appointments' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1">
              {(['upcoming', 'cancelled', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setListFilter(f)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    listFilter === f
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {t.calendars.listTabs[f]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.common.exportCsv}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.title}</th>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.contact}</th>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.status}</th>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.requestedTime}</th>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.calendar}</th>
                  <th className="px-4 py-2.5">{t.calendars.tableCols.owner}</th>
                  <th className="px-4 py-2.5 text-right">{t.calendars.tableCols.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{appt.title}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <div>{appt.contactName || '-'}</div>
                      <div className="text-[10px] text-slate-400">{appt.contactEmail}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadgeClass(appt.status)}`}
                      >
                        {t.calendars.statuses[appt.status]}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {new Date(appt.startTime).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{appt.calendarName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{appt.assignedTo}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedAppt(appt)}
                        className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 text-[11px] cursor-pointer"
                      >
                        {t.common.edit}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CALENDAR SETTINGS (Meetings | Services [New] | Rentals [New] | Connections) */}
      {activeTab === 'settings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
            {CALENDAR_SETTINGS_TABS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSettingsTab(st)}
                className={`px-4 py-2 text-xs font-medium border-b-2 cursor-pointer ${
                  settingsTab === st
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.calendars.settingsTabs[st]}
              </button>
            ))}
          </div>

          {settingsTab === 'meetings' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {calendars.length}{' '}
                  {locale === 'pt-BR'
                    ? calendars.length === 1
                      ? 'calendário'
                      : 'calendários'
                    : locale === 'es'
                      ? calendars.length === 1
                        ? 'calendario'
                        : 'calendarios'
                      : calendars.length === 1
                        ? 'calendar'
                        : 'calendars'}
                </span>
                <button
                  type="button"
                  onClick={() => setCreateCalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.calendars.createCalendar}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {calendars.map((cal) => (
                  <div
                    key={cal.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cal.color }}
                          />
                          <h4 className="text-xs font-semibold text-slate-900 truncate">
                            {cal.name}
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t.calendars.calendarTypes[cal.type]}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-600">
                        {cal.meetingDetails.durationMinutes} min
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      /widget/booking/{cal.slug}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCalendar(cal);
                          setConfigTab('meetingDetails');
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                      >
                        {t.common.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewSlug(cal.slug)}
                        className="px-2.5 py-1 rounded bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {t.calendars.previewWidget}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyEmbed(cal.slug)}
                        className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Code2 className="w-3 h-3" />
                        {copiedSlug === cal.slug ? t.calendars.embedCopied : t.calendars.copyEmbed}
                      </button>
                      {confirmDeleteCalId === cal.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteCalendar(cal.id)}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCalId(null)}
                            className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCalId(cal.id)}
                          title={L('Excluir calendário', 'Eliminar calendario', 'Delete calendar')}
                          className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Calendar Groups CRUD */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {L('Grupos de Calendários', 'Grupos de Calendarios', 'Calendar Groups')} ({groups.length})
                  </h4>
                  <form onSubmit={(e) => void handleCreateGroup(e)} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder={L('Nome do grupo...', 'Nombre del grupo...', 'Group name...')}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {L('Criar grupo', 'Crear grupo', 'Create group')}
                    </button>
                  </form>
                </div>
                {groups.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {L('Nenhum grupo criado.', 'Ningún grupo creado.', 'No groups created yet.')}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg">
                    {groups.map((grp) => (
                      <div key={grp.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        {editingGroupId === grp.id ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="text"
                              autoFocus
                              value={editingGroupName}
                              onChange={(e) => setEditingGroupName(e.target.value)}
                              className="px-2 py-1 rounded border border-blue-400 text-xs flex-1 max-w-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRenameGroup(grp.id)}
                              className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {t.common.save}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGroupId(null)}
                              className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <span className="font-medium text-slate-900">{grp.name}</span>
                              {grp.description && (
                                <span className="ml-2 text-slate-400">{grp.description}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGroupId(grp.id);
                                  setEditingGroupName(grp.name);
                                }}
                                title={L('Renomear grupo', 'Renombrar grupo', 'Rename group')}
                                className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              {confirmDeleteGroupId === grp.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteGroup(grp.id)}
                                    className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    {L('Confirmar', 'Confirmar', 'Confirm')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGroupId(null)}
                                    className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                                  >
                                    {t.common.cancel}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteGroupId(grp.id)}
                                  title={L('Excluir grupo', 'Eliminar grupo', 'Delete group')}
                                  className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {settingsTab === 'services' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  {t.calendars.servicesTitle}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setNewService({
                      name: '',
                      category: 'Consulting',
                      durationMinutes: '60',
                      priceDollars: '150',
                      staffName: 'Specialist',
                      resourceRoom: 'Room A',
                    });
                    setServiceModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.calendars.addService}
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">{L('Serviço', 'Servicio', 'Service')}</th>
                      <th className="px-4 py-2.5">{L('Categoria', 'Categoría', 'Category')}</th>
                      <th className="px-4 py-2.5">{L('Duração', 'Duración', 'Duration')}</th>
                      <th className="px-4 py-2.5">{L('Preço', 'Precio', 'Price')}</th>
                      <th className="px-4 py-2.5">{L('Equipe / Sala', 'Equipo / Sala', 'Staff / Room')}</th>
                      <th className="px-4 py-2.5 text-right">{L('Ações', 'Acciones', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {services.map((svc) => (
                      <tr key={svc.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{svc.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">{svc.category}</td>
                        <td className="px-4 py-2.5 text-slate-600">{svc.durationMinutes} min</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {(svc.priceCents / 100).toFixed(2)} {svc.currency}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {svc.staffName} · {svc.resourceRoom}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {confirmDeleteServiceId === svc.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(
                                    `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-services/${encodeURIComponent(svc.id)}`,
                                    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
                                  );
                                  setConfirmDeleteServiceId(null);
                                  void loadAll();
                                }}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {L('Confirmar', 'Confirmar', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteServiceId(null)}
                                className="px-2 py-0.5 rounded border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingService(svc);
                                  setNewService({
                                    name: svc.name,
                                    category: svc.category,
                                    durationMinutes: String(svc.durationMinutes),
                                    priceDollars: String(svc.priceCents / 100),
                                    staffName: svc.staffName,
                                    resourceRoom: svc.resourceRoom,
                                  });
                                  setServiceModalOpen(true);
                                }}
                                title={t.common.edit}
                                className="p-1 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteServiceId(svc.id)}
                                title={L('Excluir', 'Eliminar', 'Delete')}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {settingsTab === 'rentals' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  {t.calendars.rentalsTitle}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRental(null);
                    setNewRental({
                      name: '',
                      unitLabel: 'unit',
                      quantityAvailable: '3',
                      pricePerDayDollars: '120',
                      depositDollars: '50',
                    });
                    setRentalModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.calendars.addRental}
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">{L('Recurso', 'Recurso', 'Resource')}</th>
                      <th className="px-4 py-2.5">{L('Estoque', 'Stock', 'Stock')}</th>
                      <th className="px-4 py-2.5">{L('Preço / Dia', 'Precio / Día', 'Price / Day')}</th>
                      <th className="px-4 py-2.5">{L('Caução', 'Depósito', 'Deposit')}</th>
                      <th className="px-4 py-2.5 text-right">{L('Ações', 'Acciones', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rentals.map((rnt) => (
                      <tr key={rnt.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{rnt.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {rnt.quantityAvailable} {rnt.unitLabel}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {(rnt.pricePerDayCents / 100).toFixed(2)} {rnt.currency}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {(rnt.depositCents / 100).toFixed(2)} {rnt.currency}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {confirmDeleteRentalId === rnt.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(
                                    `/api/v1/locations/${encodeURIComponent(locationId)}/calendar-rentals/${encodeURIComponent(rnt.id)}`,
                                    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
                                  );
                                  setConfirmDeleteRentalId(null);
                                  void loadAll();
                                }}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {L('Confirmar', 'Confirmar', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRentalId(null)}
                                className="px-2 py-0.5 rounded border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRental(rnt);
                                  setNewRental({
                                    name: rnt.name,
                                    unitLabel: rnt.unitLabel,
                                    quantityAvailable: String(rnt.quantityAvailable),
                                    pricePerDayDollars: String(rnt.pricePerDayCents / 100),
                                    depositDollars: String(rnt.depositCents / 100),
                                  });
                                  setRentalModalOpen(true);
                                }}
                                title={t.common.edit}
                                className="p-1 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRentalId(rnt.id)}
                                title={L('Excluir', 'Eliminar', 'Delete')}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {settingsTab === 'connections' && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">
                {t.calendars.connectionsTitle}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {connections.map((conn) => (
                  <div
                    key={conn.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {t.calendars.providers[conn.provider]}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          conn.connected
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {conn.connected
                          ? L('Conectado', 'Conectado', 'Connected')
                          : L('Desconectado', 'Desconectado', 'Disconnected')}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <select
                        value={conn.syncMode}
                        onChange={(e) =>
                          void handleConnectionChange(conn, {
                            syncMode: e.target.value as CalendarSyncMode,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        {(['two_way', 'one_way', 'smart_sync'] as CalendarSyncMode[]).map((sm) => (
                          <option key={sm} value={sm}>
                            {t.calendars.syncModes[sm]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleConnectionChange(conn, { connected: !conn.connected })
                          }
                          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            conn.connected
                              ? 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                        >
                          {conn.connected ? t.calendars.disconnect : t.calendars.connect}
                        </button>
                        {confirmDeleteConnId === conn.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteConnection(conn.id)}
                            className="px-2 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteConnId(conn.id)}
                            title={L('Remover conexão', 'Eliminar conexión', 'Remove connection')}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* APPOINTMENT DETAIL DRAWER */}
      {selectedAppt && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {selectedAppt.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppt(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs">
              <div className="space-y-1">
                <div className="text-slate-500">{L('Status', 'Estado', 'Status')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {APPOINTMENT_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleUpdateApptStatus(selectedAppt.id, st)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer border ${
                        selectedAppt.status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {t.calendars.statuses[st]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div>
                  <strong>{t.calendars.tableCols.contact}:</strong>{' '}
                  {selectedAppt.contactName || '-'} ({selectedAppt.contactEmail || '-'})
                </div>
                <div>
                  <strong>{t.calendars.tableCols.calendar}:</strong> {selectedAppt.calendarName}
                </div>
                <div>
                  <strong>{t.calendars.tableCols.requestedTime}:</strong>{' '}
                  {new Date(selectedAppt.startTime).toUTCString()}
                </div>
                <div>
                  <strong>{t.calendars.tableCols.owner}:</strong> {selectedAppt.assignedTo}
                </div>
                {selectedAppt.meetingUrl && (
                  <div className="text-blue-600 break-all">{selectedAppt.meetingUrl}</div>
                )}
              </div>
              {selectedAppt.notes && (
                <div>
                  <div className="text-slate-500 mb-1">{L('Notas', 'Notas', 'Notes')}</div>
                  <div className="p-3 rounded-lg border border-slate-200 text-slate-700">
                    {selectedAppt.notes}
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-between">
              {confirmDeleteApptId === selectedAppt.id ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteApptId(null);
                      void handleDeleteAppt(selectedAppt.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {L('Confirmar exclusão', 'Confirmar eliminación', 'Confirm delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteApptId(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-xs cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteApptId(selectedAppt.id)}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium cursor-pointer"
                >
                  {t.common.delete}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteApptId(null);
                  setSelectedAppt(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOOK APPOINTMENT / BLOCKED TIME MODAL */}
      {bookModalKind && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleCreateAppointment(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {bookModalKind === 'blocked_time'
                  ? t.calendars.addBlockedTime
                  : t.calendars.bookAppointment}
              </h3>
              <button
                type="button"
                onClick={() => setBookModalKind(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {L('Calendário', 'Calendario', 'Calendar')}
                </label>
                <select
                  value={bookForm.calendarId}
                  onChange={(e) => setBookForm({ ...bookForm, calendarId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {L('Título', 'Título', 'Title')}
                </label>
                <input
                  type="text"
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>
              {bookModalKind === 'appointment' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder={L('Nome do contato', 'Nombre del contacto', 'Contact name')}
                    value={bookForm.contactName}
                    onChange={(e) => setBookForm({ ...bookForm, contactName: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    type="email"
                    placeholder={L('E-mail do contato', 'Correo del contacto', 'Contact email')}
                    value={bookForm.contactEmail}
                    onChange={(e) => setBookForm({ ...bookForm, contactEmail: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  value={bookForm.date}
                  onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })}
                  className="px-2 py-2 rounded-lg border border-slate-300"
                  required
                />
                <input
                  type="time"
                  value={bookForm.time}
                  onChange={(e) => setBookForm({ ...bookForm, time: e.target.value })}
                  className="px-2 py-2 rounded-lg border border-slate-300"
                  required
                />
                <input
                  type="number"
                  min={15}
                  step={15}
                  value={bookForm.durationMinutes}
                  onChange={(e) => setBookForm({ ...bookForm, durationMinutes: e.target.value })}
                  className="px-2 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setBookModalKind(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE CALENDAR TYPE SELECTOR MODAL */}
      {createCalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleCreateCalendar(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {t.calendars.createCalendar}
              </h3>
              <button
                type="button"
                onClick={() => setCreateCalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {L('Nome', 'Nombre', 'Name')}
                </label>
                <input
                  type="text"
                  value={newCalName}
                  onChange={(e) => setNewCalName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CALENDAR_TYPES.map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setNewCalType(ct)}
                    className={`p-3 rounded-lg border text-left cursor-pointer ${
                      newCalType === ct
                        ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t.calendars.calendarTypes[ct]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setCreateCalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.common.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5-TAB CALENDAR CONFIGURATOR MODAL */}
      {editingCalendar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">{editingCalendar.name}</h3>
              <button
                type="button"
                onClick={() => setEditingCalendar(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-1 px-4 pt-2 border-b border-slate-200 overflow-x-auto">
              {(
                [
                  'meetingDetails',
                  'availability',
                  'formsPayment',
                  'notifications',
                  'customizations',
                ] as ConfigTab[]
              ).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setConfigTab(ct)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer ${
                    configTab === ct
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.calendars.configTabs[ct]}
                </button>
              ))}
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto text-xs space-y-3">
              {configTab === 'meetingDetails' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {L('Nome', 'Nombre', 'Name')}
                      </label>
                      <input
                        type="text"
                        value={editingCalendar.name}
                        onChange={(e) =>
                          setEditingCalendar({ ...editingCalendar, name: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {L('Duração (min)', 'Duración (min)', 'Duration (min)')}
                      </label>
                      <input
                        type="number"
                        value={editingCalendar.meetingDetails.durationMinutes}
                        onChange={(e) =>
                          setEditingCalendar({
                            ...editingCalendar,
                            meetingDetails: {
                              ...editingCalendar.meetingDetails,
                              durationMinutes: Number(e.target.value) || 30,
                            },
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Meeting URL</label>
                    <input
                      type="text"
                      value={editingCalendar.meetingDetails.meetingLocationUrl}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          meetingDetails: {
                            ...editingCalendar.meetingDetails,
                            meetingLocationUrl: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </>
              )}
              {configTab === 'availability' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Start Hour</label>
                    <input
                      type="time"
                      value={editingCalendar.availability.startHour}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          availability: {
                            ...editingCalendar.availability,
                            startHour: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">End Hour</label>
                    <input
                      type="time"
                      value={editingCalendar.availability.endHour}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          availability: {
                            ...editingCalendar.availability,
                            endHour: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Slot Interval (min)
                    </label>
                    <input
                      type="number"
                      value={editingCalendar.availability.slotIntervalMinutes}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          availability: {
                            ...editingCalendar.availability,
                            slotIntervalMinutes: Number(e.target.value) || 30,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Max Per Day</label>
                    <input
                      type="number"
                      value={editingCalendar.availability.maxPerDay}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          availability: {
                            ...editingCalendar.availability,
                            maxPerDay: Number(e.target.value) || 10,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              )}
              {configTab === 'formsPayment' && (
                <div className="space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCalendar.formsPayment.collectPayment}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          formsPayment: {
                            ...editingCalendar.formsPayment,
                            collectPayment: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Collect upfront payment</span>
                  </label>
                  <input
                    type="number"
                    placeholder="Price (USD)"
                    value={Math.round(editingCalendar.formsPayment.priceCents / 100)}
                    onChange={(e) =>
                      setEditingCalendar({
                        ...editingCalendar,
                        formsPayment: {
                          ...editingCalendar.formsPayment,
                          priceCents: Math.round((Number(e.target.value) || 0) * 100),
                        },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
              )}
              {configTab === 'notifications' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCalendar.notifications.sendConfirmation}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          notifications: {
                            ...editingCalendar.notifications,
                            sendConfirmation: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Send booking confirmation</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCalendar.notifications.includeIcs}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          notifications: {
                            ...editingCalendar.notifications,
                            includeIcs: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Include .ics calendar invite</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCalendar.notifications.allowRescheduleCancel}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          notifications: {
                            ...editingCalendar.notifications,
                            allowRescheduleCancel: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Allow guest reschedule / cancel</span>
                  </label>
                </div>
              )}
              {configTab === 'customizations' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Style</label>
                    <select
                      value={editingCalendar.customization.style}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          customization: {
                            ...editingCalendar.customization,
                            style: e.target.value as 'neo' | 'classic',
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="neo">Neo</option>
                      <option value="classic">Classic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Primary Color</label>
                    <input
                      type="color"
                      value={editingCalendar.customization.primaryColor}
                      onChange={(e) =>
                        setEditingCalendar({
                          ...editingCalendar,
                          customization: {
                            ...editingCalendar.customization,
                            primaryColor: e.target.value,
                          },
                        })
                      }
                      className="w-full h-9 rounded border border-slate-300"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditingCalendar(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveCalendarConfig()}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD SERVICE MODAL */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleCreateService(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              {editingService ? L('Editar serviço', 'Editar servicio', 'Edit service') : t.calendars.addService}
            </h3>
            <input
              type="text"
              placeholder={L('Nome do serviço', 'Nombre del servicio', 'Service name')}
              value={newService.name}
              onChange={(e) => setNewService({ ...newService, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={L('Categoria', 'Categoría', 'Category')}
                value={newService.category}
                onChange={(e) => setNewService({ ...newService, category: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                placeholder={L('Duração (min)', 'Duración (min)', 'Duration (min)')}
                value={newService.durationMinutes}
                onChange={(e) => setNewService({ ...newService, durationMinutes: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                placeholder={L('Preço ($)', 'Precio ($)', 'Price ($)')}
                value={newService.priceDollars}
                onChange={(e) => setNewService({ ...newService, priceDollars: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="text"
                placeholder={L('Profissional', 'Especialista', 'Staff name')}
                value={newService.staffName}
                onChange={(e) => setNewService({ ...newService, staffName: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setServiceModalOpen(false);
                  setEditingService(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {editingService ? t.common.save : t.common.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD RENTAL MODAL */}
      {rentalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleCreateRental(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              {editingRental ? L('Editar locação', 'Editar alquiler', 'Edit rental') : t.calendars.addRental}
            </h3>
            <input
              type="text"
              placeholder={L('Nome do recurso / locação', 'Nombre del recurso / alquiler', 'Resource / rental name')}
              value={newRental.name}
              onChange={(e) => setNewRental({ ...newRental, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={L('Rótulo da unidade', 'Etiqueta de unidad', 'Unit label')}
                value={newRental.unitLabel}
                onChange={(e) => setNewRental({ ...newRental, unitLabel: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                placeholder={L('Quantidade', 'Cantidad', 'Quantity')}
                value={newRental.quantityAvailable}
                onChange={(e) => setNewRental({ ...newRental, quantityAvailable: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                placeholder={L('Preço/dia ($)', 'Precio/día ($)', 'Price/day ($)')}
                value={newRental.pricePerDayDollars}
                onChange={(e) => setNewRental({ ...newRental, pricePerDayDollars: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                type="number"
                placeholder={L('Caução ($)', 'Depósito ($)', 'Deposit ($)')}
                value={newRental.depositDollars}
                onChange={(e) => setNewRental({ ...newRental, depositDollars: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRentalModalOpen(false);
                  setEditingRental(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {editingRental ? t.common.save : t.common.create}
              </button>
            </div>
          </form>
        </div>
      )}

      <PublicBookingWidgetModal
        open={Boolean(previewSlug)}
        slug={previewSlug || ''}
        locale={locale}
        onClose={() => setPreviewSlug(null)}
        onBooked={() => void loadAll()}
      />
    </div>
  );
}
