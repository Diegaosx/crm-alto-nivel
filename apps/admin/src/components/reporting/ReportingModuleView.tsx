import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ATTRIBUTION_EVENT_COLUMNS,
  CrmAdsReportMetrics,
  CrmAppointmentReportRow,
  CrmAttributionEvent,
  CrmCallReportRow,
  CrmCustomReport,
  Locale,
  REPORTING_TABS,
  ReportingTabKey,
  getCrmS11Translations,
} from '@kore-base/shared';
import { BarChart3, Download, Plus } from 'lucide-react';
import { apiFetch } from '../../api';

interface ReportingModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

const TAB_TO_PATH: Record<ReportingTabKey, string> = {
  custom_reports: '/reporting/reports',
  google_ads: '/reporting/google-ads',
  facebook_ads: '/reporting/facebook-ads',
  attribution: '/reporting/attribution',
  call_report: '/reporting/call',
  appointment_report: '/reporting/appointment',
  local_audit: '/reporting/local-marketing-audit',
};

function resolveTab(subPath: string): ReportingTabKey {
  if (subPath.startsWith('/reporting/google-ads')) return 'google_ads';
  if (subPath.startsWith('/reporting/facebook-ads')) return 'facebook_ads';
  if (subPath.startsWith('/reporting/attribution')) return 'attribution';
  if (subPath.startsWith('/reporting/call')) return 'call_report';
  if (subPath.startsWith('/reporting/appointment')) return 'appointment_report';
  if (subPath.startsWith('/reporting/local-marketing-audit')) return 'local_audit';
  return 'custom_reports';
}

const COLUMN_LABELS: Record<(typeof ATTRIBUTION_EVENT_COLUMNS)[number], string> = {
  eventType: 'Event type',
  source: 'Source',
  contact: 'Contact',
  campaign: 'Campaign',
  utmMedium: 'UTM medium',
  utmContent: 'UTM content',
  utmSource: 'UTM source',
  utmTerm: 'UTM term',
  referrer: 'Referrer',
  urlLink: 'URL link',
  createdAt: 'Created at',
};

interface AttributionData {
  model: 'first' | 'last';
  kpis: { revenueClosedCents: number; opportunitiesWon: number; totalLeads: number };
  events: CrmAttributionEvent[];
}

interface CallReportData {
  kpis: {
    incoming: number;
    outgoing: number;
    answered: number;
    missed: number;
    firstTimeCallers: number;
    avgDurationSec: number;
  };
  rows: CrmCallReportRow[];
}

interface AppointmentReportData {
  kpis: {
    booked: number;
    confirmed: number;
    showed: number;
    noShow: number;
    cancelled: number;
    showRate: number;
  };
  rows: CrmAppointmentReportRow[];
}

function money(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const ReportingModuleView: React.FC<ReportingModuleViewProps> = ({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}) => {
  const t = useMemo(() => getCrmS11Translations(locale), [locale]);
  const [activeTab, setActiveTab] = useState<ReportingTabKey>(() => resolveTab(activeSubPath));
  const [reports, setReports] = useState<CrmCustomReport[]>([]);
  const [newReportName, setNewReportName] = useState('');
  const [newReportSchedule, setNewReportSchedule] = useState<CrmCustomReport['schedule']>('weekly');

  const [adsReport, setAdsReport] = useState<CrmAdsReportMetrics | null>(null);
  const [attrModel, setAttrModel] = useState<'first' | 'last'>('last');
  const [attribution, setAttribution] = useState<AttributionData | null>(null);
  const [calls, setCalls] = useState<CallReportData | null>(null);
  const [appointments, setAppointments] = useState<AppointmentReportData | null>(null);
  const [auditDomain, setAuditDomain] = useState('');
  const [auditScore, setAuditScore] = useState<number | null>(null);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/reporting`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  useEffect(() => {
    setActiveTab(resolveTab(activeSubPath));
  }, [activeSubPath]);

  const loadTab = useCallback(
    async (tab: ReportingTabKey, model: 'first' | 'last') => {
      if (tab === 'custom_reports') {
        const res = await apiFetch(`${apiBase}/custom-reports`, { headers });
        if (res.ok) setReports(((await res.json()) as { reports: CrmCustomReport[] }).reports);
      } else if (tab === 'google_ads' || tab === 'facebook_ads') {
        const platform = tab === 'facebook_ads' ? 'meta' : 'google';
        const res = await apiFetch(`${apiBase}/ads/${platform}`, { headers });
        if (res.ok) setAdsReport(((await res.json()) as { report: CrmAdsReportMetrics }).report);
      } else if (tab === 'attribution') {
        const res = await apiFetch(`${apiBase}/attribution?model=${model}`, { headers });
        if (res.ok) setAttribution((await res.json()) as AttributionData);
      } else if (tab === 'call_report') {
        const res = await apiFetch(`${apiBase}/calls`, { headers });
        if (res.ok) setCalls((await res.json()) as CallReportData);
      } else if (tab === 'appointment_report') {
        const res = await apiFetch(`${apiBase}/appointments`, { headers });
        if (res.ok) setAppointments((await res.json()) as AppointmentReportData);
      }
    },
    [apiBase, headers]
  );

  useEffect(() => {
    void loadTab(activeTab, attrModel);
  }, [activeTab, attrModel, loadTab]);

  const handleSelectTab = (tab: ReportingTabKey) => {
    setActiveTab(tab);
    onNavigateSubPath(TAB_TO_PATH[tab]);
  };

  const handleExportCsv = async () => {
    const res = await apiFetch(`${apiBase}/attribution/export.csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const csv = await res.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attribution-events.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* 7 Exact Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2">
        {REPORTING_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleSelectTab(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.reportingTabs[tab]}
          </button>
        ))}
      </div>

      {/* CUSTOM REPORTS */}
      {activeTab === 'custom_reports' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              placeholder="Report name"
              value={newReportName}
              onChange={(e) => setNewReportName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <select
              value={newReportSchedule}
              onChange={(e) => setNewReportSchedule(e.target.value as CrmCustomReport['schedule'])}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="none">No schedule</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!newReportName.trim()) return;
                const res = await apiFetch(`${apiBase}/custom-reports`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newReportName, schedule: newReportSchedule }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { report: CrmCustomReport };
                  setReports([d.report, ...reports]);
                  setNewReportName('');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Report
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {reports.map((r) => (
              <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-blue-600" />
                    {r.name}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 capitalize">
                    {r.schedule}
                  </span>
                </div>
                <div className="text-slate-500">
                  {r.widgetsCount} widgets | Last sent:{' '}
                  {r.lastSentAt ? new Date(r.lastSentAt).toLocaleDateString() : 'Never'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GOOGLE ADS & META ADS */}
      {(activeTab === 'google_ads' || activeTab === 'facebook_ads') && adsReport && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Impressions</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {adsReport.impressions.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Clicks (CTR {adsReport.ctr}%)</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {adsReport.clicks.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Spend (CPL {money(adsReport.cplCents)})</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{money(adsReport.spendCents)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">ROAS ({adsReport.conversions} conv.)</div>
              <div className="text-xl font-bold text-emerald-600 mt-1">{adsReport.roas}x</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">Campaign</th>
                  <th className="px-4 py-2">Group</th>
                  <th className="px-4 py-2">Impressions</th>
                  <th className="px-4 py-2">Clicks</th>
                  <th className="px-4 py-2">Conversions</th>
                  <th className="px-4 py-2">Spend</th>
                  <th className="px-4 py-2">ROAS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adsReport.rows.map((row) => (
                  <tr key={row.name}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{row.name}</td>
                    <td className="px-4 py-2 text-slate-600">{row.group}</td>
                    <td className="px-4 py-2 font-mono">{row.impressions.toLocaleString()}</td>
                    <td className="px-4 py-2 font-mono">{row.clicks.toLocaleString()}</td>
                    <td className="px-4 py-2 font-mono">{row.conversions}</td>
                    <td className="px-4 py-2 font-mono">{money(row.spendCents)}</td>
                    <td className="px-4 py-2 font-mono text-emerald-600">{row.roas}x</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ATTRIBUTION (First / Last + 11 Exact Columns + Sanitized CSV Export) */}
      {activeTab === 'attribution' && attribution && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white overflow-hidden">
              {(['first', 'last'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAttrModel(m)}
                  className={`px-3 py-1.5 font-semibold cursor-pointer ${
                    attrModel === m ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {m === 'first' ? t.labels.firstAttribution : t.labels.lastAttribution}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.labels.exportCsv}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Revenue Closed</div>
              <div className="text-xl font-bold text-emerald-600 mt-1">
                {money(attribution.kpis.revenueClosedCents)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Opportunities Won</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {attribution.kpis.opportunitiesWon}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Total Leads</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {attribution.kpis.totalLeads}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[1100px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {ATTRIBUTION_EVENT_COLUMNS.map((col) => (
                    <th key={col} className="px-3 py-2 whitespace-nowrap">
                      {COLUMN_LABELS[col]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attribution.events.map((ev) => (
                  <tr key={ev.id}>
                    {ATTRIBUTION_EVENT_COLUMNS.map((col) => (
                      <td key={col} className="px-3 py-2 whitespace-nowrap font-mono text-[11px]">
                        {col === 'createdAt'
                          ? new Date(ev.createdAt).toLocaleString()
                          : ev[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CALL REPORT */}
      {activeTab === 'call_report' && calls && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              ['Incoming', calls.kpis.incoming],
              ['Outgoing', calls.kpis.outgoing],
              ['Answered', calls.kpis.answered],
              ['Missed', calls.kpis.missed],
              ['First-time', calls.kpis.firstTimeCallers],
              ['Avg Duration', `${calls.kpis.avgDurationSec}s`],
            ].map(([label, val]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">{label}</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{val}</div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">Agent</th>
                  <th className="px-4 py-2">Direction</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Tracking Number</th>
                  <th className="px-4 py-2">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{r.agentName}</td>
                    <td className="px-4 py-2 capitalize">{r.direction}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          r.status === 'answered'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-mono">{r.trackingNumber}</td>
                    <td className="px-4 py-2 font-mono">{r.durationSec}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* APPOINTMENT REPORT */}
      {activeTab === 'appointment_report' && appointments && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              ['Booked', appointments.kpis.booked],
              ['Confirmed', appointments.kpis.confirmed],
              ['Showed', appointments.kpis.showed],
              ['No-Show', appointments.kpis.noShow],
              ['Cancelled', appointments.kpis.cancelled],
              ['Show Rate', `${appointments.kpis.showRate}%`],
            ].map(([label, val]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">{label}</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{val}</div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">Calendar</th>
                  <th className="px-4 py-2">Owner</th>
                  <th className="px-4 py-2">Booked</th>
                  <th className="px-4 py-2">Confirmed</th>
                  <th className="px-4 py-2">Showed</th>
                  <th className="px-4 py-2">No-Show</th>
                  <th className="px-4 py-2">Cancelled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{r.calendarName}</td>
                    <td className="px-4 py-2">{r.ownerName}</td>
                    <td className="px-4 py-2 font-mono">{r.booked}</td>
                    <td className="px-4 py-2 font-mono">{r.confirmed}</td>
                    <td className="px-4 py-2 font-mono text-emerald-600">{r.showed}</td>
                    <td className="px-4 py-2 font-mono text-amber-600">{r.noShow}</td>
                    <td className="px-4 py-2 font-mono text-rose-600">{r.cancelled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LOCAL MARKETING AUDIT */}
      {activeTab === 'local_audit' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="font-bold text-sm text-slate-900">Local Marketing Audit</div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="business-domain.com"
              value={auditDomain}
              onChange={(e) => setAuditDomain(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 w-72"
            />
            <button
              type="button"
              onClick={() => setAuditScore(auditDomain.trim() ? 78 : null)}
              className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              Run Instant Audit
            </button>
          </div>
          {auditScore !== null && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">Overall Presence Score</div>
                <div className="text-2xl font-bold text-blue-600">{auditScore}/100</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">Listings Accuracy</div>
                <div className="text-2xl font-bold text-emerald-600">84%</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-500">Reviews Velocity</div>
                <div className="text-2xl font-bold text-amber-600">72/100</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
