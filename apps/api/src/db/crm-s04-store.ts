import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  COMPANY_TABLE_COLUMNS,
  ContactBulkActionType,
  ContactDndChannel,
  CrmBulkActionRecord,
  CrmCompany,
  CrmContact,
  CrmContactActivity,
  CrmContactNote,
  CrmContactTask,
  CrmDashboard,
  CrmSmartList,
  CrmSmartListFilterRule,
  DEFAULT_DASHBOARD_WIDGET_KEYS,
  DashboardCustomMetric,
  DashboardStickyNote,
  DashboardThemeKey,
  DashboardWidgetInstance,
  buildEmptyDndMap,
} from '@kore-base/shared';
import { sanitizeCsvCell, sanitizeInput } from '../security/crypto-shield';

interface S04PersistedState {
  dashboards: CrmDashboard[];
  contacts: CrmContact[];
  smartLists: CrmSmartList[];
  tasks: CrmContactTask[];
  notes: CrmContactNote[];
  activities: CrmContactActivity[];
  companies: CrmCompany[];
  bulkActions: CrmBulkActionRecord[];
  seededLocations: string[];
}

const DATA_DIR = env.DATA_DIR;
const DATA_FILE = path.join(DATA_DIR, 'crm-s04-store.json');

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function emptyState(): S04PersistedState {
  return {
    dashboards: [],
    contacts: [],
    smartLists: [],
    tasks: [],
    notes: [],
    activities: [],
    companies: [],
    bulkActions: [],
    seededLocations: [],
  };
}

function buildDefaultWidgets(): DashboardWidgetInstance[] {
  const layout: Array<{
    key: (typeof DEFAULT_DASHBOARD_WIDGET_KEYS)[number];
    colSpan: 1 | 2 | 3;
    chartType: DashboardWidgetInstance['chartType'];
    category: DashboardWidgetInstance['category'];
  }> = [
    { key: 'opportunity_status', colSpan: 1, chartType: 'donut', category: 'opportunities' },
    { key: 'opportunity_value', colSpan: 1, chartType: 'bar', category: 'opportunities' },
    { key: 'conversion_rate', colSpan: 1, chartType: 'gauge', category: 'opportunities' },
    { key: 'funnel', colSpan: 2, chartType: 'funnel', category: 'opportunities' },
    { key: 'stages_distribution', colSpan: 1, chartType: 'donut', category: 'opportunities' },
    { key: 'tasks', colSpan: 1, chartType: 'list', category: 'general' },
    { key: 'manual_actions', colSpan: 1, chartType: 'metric', category: 'conversations' },
    { key: 'lead_source_report', colSpan: 1, chartType: 'table', category: 'contacts' },
    { key: 'google_analytics_count', colSpan: 1, chartType: 'metric', category: 'google_analytics' },
    { key: 'google_analytics_chart', colSpan: 2, chartType: 'line', category: 'google_analytics' },
    { key: 'google_business_profile', colSpan: 1, chartType: 'metric', category: 'reputation' },
    { key: 'meta_ads_report', colSpan: 1, chartType: 'table', category: 'meta_ads' },
    { key: 'google_ads_report', colSpan: 1, chartType: 'table', category: 'google_ads' },
    { key: 'email_health_sales_efficiency', colSpan: 3, chartType: 'metric', category: 'emails' },
  ];

  return layout.map((item, idx) => ({
    id: `wid_${idx + 1}_${item.key}`,
    widgetKey: item.key,
    title: item.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    category: item.category,
    chartType: item.chartType,
    colSpan: item.colSpan,
    height: item.key === 'funnel' || item.key === 'tasks' ? 'md' : 'sm',
    config: {},
  }));
}

function csvSafeCell(value: string): string {
  return sanitizeCsvCell(value);
}

export const MAX_S04_ACTIVITIES = 5000;
export const MAX_S04_BULK_ACTIONS = 1000;

class CrmS04Store {
  private state: S04PersistedState = emptyState();
  private persistTimer: NodeJS.Timeout | null = null;
  private isTestMode = false;

  constructor() {
    this.loadFromDisk();
  }

  private enforceRingBufferCaps(): void {
    if (this.state.activities.length > MAX_S04_ACTIVITIES) {
      this.state.activities.length = MAX_S04_ACTIVITIES;
    }
    if (this.state.bulkActions.length > MAX_S04_BULK_ACTIONS) {
      this.state.bulkActions.length = MAX_S04_BULK_ACTIONS;
    }
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<S04PersistedState>;
        this.state = {
          dashboards: Array.isArray(parsed.dashboards) ? parsed.dashboards : [],
          contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
          smartLists: Array.isArray(parsed.smartLists) ? parsed.smartLists : [],
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          activities: Array.isArray(parsed.activities) ? parsed.activities : [],
          companies: Array.isArray(parsed.companies) ? parsed.companies : [],
          bulkActions: Array.isArray(parsed.bulkActions) ? parsed.bulkActions : [],
          seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
        };
      }
    } catch {
      this.state = emptyState();
    }
  }

  private schedulePersist(): void {
    this.enforceRingBufferCaps();
    if (this.isTestMode) return;
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.flushSync();
    }, 150);
    this.persistTimer.unref?.();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S04PersistedState>({
      storeKey: 'crm_s04',
      legacyFilePath: DATA_FILE,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({
        dashboards: Array.isArray(parsed.dashboards) ? parsed.dashboards : [],
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
        smartLists: Array.isArray(parsed.smartLists) ? parsed.smartLists : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
        companies: Array.isArray(parsed.companies) ? parsed.companies : [],
        bulkActions: Array.isArray(parsed.bulkActions) ? parsed.bulkActions : [],
        seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
      }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    if (this.isTestMode) return false;
    return pgModulePersistence.flushNow('crm_s04', this.state);
  }

  public flushSync(): void {
    this.enforceRingBufferCaps();
    if (this.isTestMode) return;
    if (!pgDriver.isActive()) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmp = `${DATA_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, DATA_FILE);
      } catch {
        // ignore disk write failure during graceful shutdown
      }
    }
    pgModulePersistence.scheduleSave('crm_s04', this.state);
  }

  public resetForTest(enableTestMode = true): void {
    this.isTestMode = enableTestMode;
    this.state = emptyState();
  }

  public ensureSeededForLocation(locationId: string, actorEmail = 'owner@crm.local'): void {
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    // 1. Default Dashboard with all 14 widgets
    this.state.dashboards.push({
      id: genId('dsh'),
      locationId,
      name: 'Dashboard',
      isDefault: true,
      theme: 'clean_light',
      dateRange: 'last_30_days',
      quickFilters: { pipeline: 'all', assignedTo: 'all', tag: 'all', source: 'all' },
      widgets: buildDefaultWidgets(),
      stickyNotes: [
        {
          id: genId('stk'),
          text: '(Example) Review overdue follow-up tasks before Friday pipeline sync.',
          color: 'amber',
          createdAt: nowIso,
        },
      ],
      customMetrics: [],
      history: [{ version: 1, savedAt: nowIso, widgetCount: 14 }],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // 2. Default system Smart List ("All")
    this.state.smartLists.push({
      id: genId('sml'),
      locationId,
      name: 'All',
      logic: 'AND',
      filters: [],
      isShared: true,
      isSystem: true,
      createdBy: actorEmail,
      createdAt: nowIso,
    });

    // 3. 6 Sample Companies (14 exact columns)
    const sampleCompanies: Array<{ name: string; domain: string; city: string; state: string; country: string; phone: string }> = [
      { name: '(Example) Atlas Realty Group', domain: 'atlasrealty.example', city: 'Sao Paulo', state: 'SP', country: 'BR', phone: '+55 11 4002-1100' },
      { name: '(Example) Lumina Wellness Clinic', domain: 'luminaclinic.example', city: 'Miami', state: 'FL', country: 'US', phone: '+1 305 555-0192' },
      { name: '(Example) Vertex Home Services', domain: 'vertexhomes.example', city: 'Austin', state: 'TX', country: 'US', phone: '+1 512 555-0148' },
      { name: '(Example) Horizon Financial Advisory', domain: 'horizonfin.example', city: 'Madrid', state: 'MD', country: 'ES', phone: '+34 91 555 0134' },
      { name: '(Example) Pulse Commerce Labs', domain: 'pulsecommerce.example', city: 'Curitiba', state: 'PR', country: 'BR', phone: '+55 41 3001-2240' },
      { name: '(Example) Nova Legal Partners', domain: 'novalegal.example', city: 'Lisbon', state: 'LI', country: 'PT', phone: '+351 21 555 0177' },
    ];

    const createdCompanies: CrmCompany[] = sampleCompanies.map((c, idx) => {
      const comp: CrmCompany = {
        id: genId('cmp'),
        locationId,
        companyName: c.name,
        phone: c.phone,
        email: `hello@${c.domain}`,
        website: `https://${c.domain}`,
        address: `${100 + idx * 12} Main Avenue`,
        state: c.state,
        city: c.city,
        description: 'Sample company provisioned with initial CRM snapshot.',
        postalCode: `0${idx + 1}400-000`,
        country: c.country,
        domainName: c.domain,
        createdAt: new Date(now - idx * 86400_000).toISOString(),
        updatedAt: nowIso,
        createdBy: actorEmail,
        isExample: true,
      };
      this.state.companies.push(comp);
      return comp;
    });

    // 4. 5 Sample (Example) Contacts
    const sampleContacts = [
      { first: 'Taylor', last: 'Reynolds', email: 'taylor.reynolds@atlasrealty.example', phone: '+1 305 555-0111', source: 'Website Form', tags: ['hot-lead', 'new-lead'], score: 88, compIdx: 0 },
      { first: 'Camila', last: 'Ferreira', email: 'camila.f@luminaclinic.example', phone: '+55 11 99123-4401', source: 'Instagram Ads', tags: ['booked-call'], score: 74, compIdx: 1 },
      { first: 'Mateo', last: 'Salazar', email: 'mateo.s@horizonfin.example', phone: '+34 612 555 018', source: 'Google Ads', tags: ['qualified', 'new-lead'], score: 91, compIdx: 3 },
      { first: 'Hannah', last: 'Brooks', email: 'hannah.b@vertexhomes.example', phone: '+1 512 555-0166', source: 'Referral', tags: ['customer-won'], score: 96, compIdx: 2 },
      { first: 'Lucas', last: 'Mendes', email: 'lucas.m@pulsecommerce.example', phone: '+55 41 98801-2233', source: 'LinkedIn', tags: ['nurture'], score: 52, compIdx: 4 },
    ];

    const createdContacts: CrmContact[] = sampleContacts.map((sc, idx) => {
      const comp = createdCompanies[sc.compIdx];
      const cnt: CrmContact = {
        id: genId('cnt'),
        locationId,
        firstName: sc.first,
        lastName: sc.last,
        email: sc.email,
        phone: sc.phone,
        companyId: comp.id,
        businessName: comp.companyName,
        source: sc.source,
        tags: sc.tags,
        assignedTo: actorEmail,
        followers: [],
        leadScore: sc.score,
        city: comp.city,
        state: comp.state,
        country: comp.country,
        timezone: 'America/Sao_Paulo',
        website: comp.website,
        birthday: '',
        dnd: buildEmptyDndMap(),
        additionalEmails: [],
        additionalPhones: [],
        opportunitiesCount: idx < 3 ? 1 : 0,
        activeAutomations: ['New Lead Instant Response'],
        customFields: {
          'Lead Source Detail': sc.source,
          'Account Tier': idx === 3 ? 'Enterprise' : 'Growth',
        },
        lastActivityAt: new Date(now - idx * 3600_000 * 5).toISOString(),
        isExample: true,
        deletedAt: null,
        createdAt: new Date(now - idx * 86400_000 * 2).toISOString(),
        updatedAt: nowIso,
      };
      this.state.contacts.push(cnt);
      this.state.activities.push({
        id: genId('act'),
        locationId,
        contactId: cnt.id,
        kind: 'form',
        title: 'Lead captured via intake form',
        detail: `Source: ${sc.source}`,
        createdAt: cnt.createdAt,
      });
      return cnt;
    });

    // 5. 4 Sample Tasks (including Overdue & Due Today)
    const sampleTasks = [
      { title: '(Example) Follow up proposal with Taylor', dueOffsetDays: -2, cntIdx: 0, status: 'pending' as const },
      { title: '(Example) Confirm Discovery Call agenda', dueOffsetDays: 0, cntIdx: 1, status: 'pending' as const },
      { title: '(Example) Send pricing deck to Mateo', dueOffsetDays: 3, cntIdx: 2, status: 'pending' as const },
      { title: '(Example) Onboarding kickoff completed', dueOffsetDays: -1, cntIdx: 3, status: 'completed' as const },
    ];
    for (const st of sampleTasks) {
      const cnt = createdContacts[st.cntIdx];
      this.state.tasks.push({
        id: genId('tsk'),
        locationId,
        contactId: cnt.id,
        contactName: `${cnt.firstName} ${cnt.lastName}`,
        title: st.title,
        description: 'Sample task generated during workspace initialization.',
        assignedTo: actorEmail,
        dueDate: new Date(now + st.dueOffsetDays * 86400_000).toISOString().slice(0, 10),
        status: st.status,
        isExample: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    this.schedulePersist();
  }

  // ==========================================================================
  // DASHBOARDS
  // ==========================================================================
  public listDashboards(locationId: string): CrmDashboard[] {
    this.ensureSeededForLocation(locationId);
    return this.state.dashboards
      .filter((d) => d.locationId === locationId)
      .map((d) => structuredClone(d));
  }

  public getDashboard(locationId: string, dashboardId: string): CrmDashboard | null {
    this.ensureSeededForLocation(locationId);
    const found = this.state.dashboards.find(
      (d) => d.locationId === locationId && d.id === dashboardId
    );
    return found ? structuredClone(found) : null;
  }

  public createDashboard(locationId: string, name: string, theme: DashboardThemeKey = 'clean_light'): CrmDashboard {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const created: CrmDashboard = {
      id: genId('dsh'),
      locationId,
      name: sanitizeInput(name, 120) || 'New Dashboard',
      isDefault: false,
      theme,
      dateRange: 'last_30_days',
      quickFilters: { pipeline: 'all', assignedTo: 'all', tag: 'all', source: 'all' },
      widgets: buildDefaultWidgets().slice(0, 6),
      stickyNotes: [],
      customMetrics: [],
      history: [{ version: 1, savedAt: nowIso, widgetCount: 6 }],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.dashboards.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateDashboard(
    locationId: string,
    dashboardId: string,
    patch: Partial<{
      name: string;
      theme: DashboardThemeKey;
      dateRange: string;
      quickFilters: Partial<CrmDashboard['quickFilters']>;
      widgets: DashboardWidgetInstance[];
      stickyNotes: DashboardStickyNote[];
      customMetrics: DashboardCustomMetric[];
      isDefault: boolean;
    }>
  ): CrmDashboard | null {
    this.ensureSeededForLocation(locationId);
    const found = this.state.dashboards.find(
      (d) => d.locationId === locationId && d.id === dashboardId
    );
    if (!found) return null;
    const nowIso = new Date().toISOString();
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 120) || found.name;
    if (patch.theme !== undefined) found.theme = patch.theme;
    if (patch.dateRange !== undefined) found.dateRange = sanitizeInput(patch.dateRange, 40);
    if (patch.quickFilters) found.quickFilters = { ...found.quickFilters, ...patch.quickFilters };
    if (Array.isArray(patch.widgets)) found.widgets = patch.widgets;
    if (Array.isArray(patch.stickyNotes)) found.stickyNotes = patch.stickyNotes;
    if (Array.isArray(patch.customMetrics)) found.customMetrics = patch.customMetrics;
    if (patch.isDefault) {
      for (const d of this.state.dashboards) {
        if (d.locationId === locationId) d.isDefault = d.id === dashboardId;
      }
    }
    const nextVersion = (found.history[found.history.length - 1]?.version ?? 0) + 1;
    found.history.push({ version: nextVersion, savedAt: nowIso, widgetCount: found.widgets.length });
    if (found.history.length > 25) found.history = found.history.slice(-25);
    found.updatedAt = nowIso;
    this.schedulePersist();
    return structuredClone(found);
  }

  public cloneDashboard(locationId: string, dashboardId: string): CrmDashboard | null {
    const src = this.getDashboard(locationId, dashboardId);
    if (!src) return null;
    const nowIso = new Date().toISOString();
    const cloned: CrmDashboard = {
      ...src,
      id: genId('dsh'),
      name: `${src.name} (Copy)`,
      isDefault: false,
      history: [{ version: 1, savedAt: nowIso, widgetCount: src.widgets.length }],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.dashboards.push(cloned);
    this.schedulePersist();
    return structuredClone(cloned);
  }

  public deleteDashboard(locationId: string, dashboardId: string): boolean {
    const idx = this.state.dashboards.findIndex(
      (d) => d.locationId === locationId && d.id === dashboardId
    );
    if (idx === -1) return false;
    this.state.dashboards.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  public clearExampleRecords(locationId: string): { removedContacts: number; removedTasks: number; removedCompanies: number } {
    this.ensureSeededForLocation(locationId);
    const cBefore = this.state.contacts.length;
    this.state.contacts = this.state.contacts.filter((c) => !(c.locationId === locationId && c.isExample));
    const removedContacts = cBefore - this.state.contacts.length;

    const tBefore = this.state.tasks.length;
    this.state.tasks = this.state.tasks.filter((t) => !(t.locationId === locationId && t.isExample));
    const removedTasks = tBefore - this.state.tasks.length;

    const coBefore = this.state.companies.length;
    this.state.companies = this.state.companies.filter((c) => !(c.locationId === locationId && c.isExample));
    const removedCompanies = coBefore - this.state.companies.length;

    this.schedulePersist();
    return { removedContacts, removedTasks, removedCompanies };
  }

  // ==========================================================================
  // CONTACTS
  // ==========================================================================
  private matchesRule(contact: CrmContact, rule: CrmSmartListFilterRule): boolean {
    let fieldVal = '';
    if (rule.field === 'tag') {
      const target = rule.value.toLowerCase();
      const has = contact.tags.some((tg) => tg.toLowerCase() === target || tg.toLowerCase().includes(target));
      return rule.operator === 'not_equals' ? !has : has;
    }
    if (rule.field === 'dnd') {
      fieldVal = String(Boolean(contact.dnd.all));
    } else {
      fieldVal = String((contact as unknown as Record<string, unknown>)[rule.field] ?? '');
    }
    const left = fieldVal.toLowerCase();
    const right = rule.value.toLowerCase();
    if (rule.operator === 'equals') return left === right;
    if (rule.operator === 'not_equals') return left !== right;
    return left.includes(right);
  }

  public listContacts(
    locationId: string,
    query: {
      search?: string;
      smartListId?: string;
      tag?: string;
      source?: string;
      assignedTo?: string;
      assignedToMatches?: string[];
      includeDeleted?: boolean;
      onlyDeleted?: boolean;
      sort?: string;
      order?: 'asc' | 'desc';
      page?: number;
      pageSize?: number;
    } = {}
  ): { items: CrmContact[]; total: number; page: number; pageSize: number } {
    this.ensureSeededForLocation(locationId);
    let list = this.state.contacts.filter((c) => c.locationId === locationId);

    if (query.onlyDeleted) {
      list = list.filter((c) => c.deletedAt !== null);
    } else if (!query.includeDeleted) {
      list = list.filter((c) => c.deletedAt === null);
    }

    if (query.smartListId) {
      const sl = this.state.smartLists.find(
        (s) => s.locationId === locationId && s.id === query.smartListId
      );
      if (sl && sl.filters.length > 0) {
        list = list.filter((c) =>
          sl.logic === 'OR'
            ? sl.filters.some((r) => this.matchesRule(c, r))
            : sl.filters.every((r) => this.matchesRule(c, r))
        );
      }
    }

    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.businessName.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (query.tag && query.tag !== 'all') {
      const tg = query.tag.toLowerCase();
      list = list.filter((c) => c.tags.some((t) => t.toLowerCase() === tg));
    }
    if (query.source && query.source !== 'all') {
      const src = query.source.toLowerCase();
      list = list.filter((c) => c.source.toLowerCase() === src);
    }
    if (query.assignedTo && query.assignedTo !== 'all') {
      const owner = query.assignedTo.toLowerCase();
      list = list.filter((c) => c.assignedTo.toLowerCase() === owner);
    }
    if (query.assignedToMatches && query.assignedToMatches.length > 0) {
      const allowedOwners = new Set(query.assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean));
      list = list.filter((c) => allowedOwners.has(c.assignedTo.trim().toLowerCase()));
    }

    const sortDir = query.order === 'asc' ? 1 : -1;
    const sortKey = query.sort || 'createdAt';
    list.sort((a, b) => {
      if (sortKey === 'name') {
        return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`) * sortDir;
      }
      if (sortKey === 'leadScore') return (a.leadScore - b.leadScore) * sortDir;
      const av = String((a as unknown as Record<string, unknown>)[sortKey] ?? '');
      const bv = String((b as unknown as Record<string, unknown>)[sortKey] ?? '');
      return av.localeCompare(bv) * sortDir;
    });

    const total = list.length;
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
    const offset = (page - 1) * pageSize;
    return {
      items: list.slice(offset, offset + pageSize).map((c) => structuredClone(c)),
      total,
      page,
      pageSize,
    };
  }

  public getContactDetail(locationId: string, contactId: string) {
    this.ensureSeededForLocation(locationId);
    const contact = this.state.contacts.find(
      (c) => c.locationId === locationId && c.id === contactId
    );
    if (!contact) return null;
    const notes = this.state.notes
      .filter((n) => n.locationId === locationId && n.contactId === contactId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const tasks = this.state.tasks
      .filter((t) => t.locationId === locationId && t.contactId === contactId)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const activities = this.state.activities
      .filter((a) => a.locationId === locationId && a.contactId === contactId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const company = contact.companyId
      ? this.state.companies.find((co) => co.locationId === locationId && co.id === contact.companyId) ?? null
      : null;

    return {
      contact: structuredClone(contact),
      notes: structuredClone(notes),
      tasks: structuredClone(tasks),
      activities: structuredClone(activities),
      company: company ? structuredClone(company) : null,
    };
  }

  public createContact(
    locationId: string,
    input: Partial<CrmContact> & { name?: string },
    actorEmail: string
  ): CrmContact {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    let firstName = sanitizeInput(input.firstName || '', 80);
    let lastName = sanitizeInput(input.lastName || '', 80);
    if (!firstName && input.name) {
      const parts = sanitizeInput(input.name, 160).split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }
    const created: CrmContact = {
      id: genId('cnt'),
      locationId,
      firstName: firstName || 'New',
      lastName: lastName || 'Contact',
      email: sanitizeInput(input.email || '', 180),
      phone: sanitizeInput(input.phone || '', 48),
      companyId: input.companyId || null,
      businessName: sanitizeInput(input.businessName || '', 140),
      source: sanitizeInput(input.source || 'Manual Entry', 80),
      tags: Array.isArray(input.tags) ? input.tags.map((t) => sanitizeInput(t, 48)).filter(Boolean) : [],
      assignedTo: sanitizeInput(input.assignedTo || actorEmail, 160),
      followers: Array.isArray(input.followers) ? input.followers : [],
      leadScore: Number.isFinite(Number(input.leadScore)) ? Math.max(0, Math.min(100, Number(input.leadScore))) : 10,
      city: sanitizeInput(input.city || '', 80),
      state: sanitizeInput(input.state || '', 48),
      country: sanitizeInput(input.country || '', 48),
      timezone: sanitizeInput(input.timezone || 'America/Sao_Paulo', 64),
      website: sanitizeInput(input.website || '', 180),
      birthday: sanitizeInput(input.birthday || '', 32),
      dnd: input.dnd ? { ...buildEmptyDndMap(), ...input.dnd } : buildEmptyDndMap(),
      additionalEmails: Array.isArray(input.additionalEmails) ? input.additionalEmails : [],
      additionalPhones: Array.isArray(input.additionalPhones) ? input.additionalPhones : [],
      opportunitiesCount: 0,
      activeAutomations: [],
      customFields: input.customFields && typeof input.customFields === 'object' ? input.customFields : {},
      lastActivityAt: nowIso,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.contacts.unshift(created);
    this.state.activities.unshift({
      id: genId('act'),
      locationId,
      contactId: created.id,
      kind: 'system',
      title: 'Contact created',
      detail: `Created by ${actorEmail}`,
      createdAt: nowIso,
    });
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateContact(
    locationId: string,
    contactId: string,
    patch: Partial<CrmContact>,
    actorEmail: string
  ): CrmContact | null {
    const found = this.state.contacts.find(
      (c) => c.locationId === locationId && c.id === contactId
    );
    if (!found) return null;
    const nowIso = new Date().toISOString();
    const stringKeys: Array<keyof CrmContact> = [
      'firstName', 'lastName', 'email', 'phone', 'businessName', 'source',
      'assignedTo', 'city', 'state', 'country', 'timezone', 'website', 'birthday',
    ];
    for (const k of stringKeys) {
      if (typeof patch[k] === 'string') {
        (found as unknown as Record<string, unknown>)[k] = sanitizeInput(patch[k], 180);
      }
    }
    if (patch.companyId !== undefined) found.companyId = patch.companyId;
    if (Array.isArray(patch.tags)) {
      found.tags = Array.from(new Set(patch.tags.map((t) => sanitizeInput(t, 48)).filter(Boolean)));
    }
    if (Array.isArray(patch.followers)) found.followers = patch.followers;
    if (typeof patch.leadScore === 'number' && Number.isFinite(patch.leadScore)) {
      found.leadScore = Math.max(0, Math.min(100, Math.round(patch.leadScore)));
    }
    if (patch.dnd && typeof patch.dnd === 'object') {
      const nextDnd: Record<ContactDndChannel, boolean> = { ...found.dnd, ...patch.dnd };
      if (patch.dnd.all === true) {
        (Object.keys(nextDnd) as ContactDndChannel[]).forEach((ch) => {
          nextDnd[ch] = true;
        });
      }
      found.dnd = nextDnd;
    }
    if (patch.customFields && typeof patch.customFields === 'object') {
      found.customFields = { ...found.customFields, ...patch.customFields };
    }
    if (Array.isArray(patch.activeAutomations)) {
      found.activeAutomations = patch.activeAutomations;
    }
    found.updatedAt = nowIso;
    found.lastActivityAt = nowIso;
    this.state.activities.unshift({
      id: genId('act'),
      locationId,
      contactId: found.id,
      kind: 'system',
      title: 'Contact updated',
      detail: `Updated by ${actorEmail}`,
      createdAt: nowIso,
    });
    this.schedulePersist();
    return structuredClone(found);
  }

  public softDeleteContacts(locationId: string, contactIds: string[]): number {
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const c of this.state.contacts) {
      if (c.locationId === locationId && contactIds.includes(c.id) && !c.deletedAt) {
        c.deletedAt = nowIso;
        c.updatedAt = nowIso;
        count++;
      }
    }
    this.schedulePersist();
    return count;
  }

  public restoreContacts(locationId: string, contactIds: string[]): number {
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const c of this.state.contacts) {
      if (c.locationId === locationId && contactIds.includes(c.id) && c.deletedAt) {
        c.deletedAt = null;
        c.updatedAt = nowIso;
        count++;
        this.state.activities.unshift({
          id: genId('act'),
          locationId,
          contactId: c.id,
          kind: 'system',
          title: 'Contact restored from trash',
          detail: 'History and tags preserved',
          createdAt: nowIso,
        });
      }
    }
    this.schedulePersist();
    return count;
  }

  public addContactNote(locationId: string, contactId: string, body: string, authorEmail: string): CrmContactNote | null {
    const found = this.state.contacts.find((c) => c.locationId === locationId && c.id === contactId);
    if (!found) return null;
    const nowIso = new Date().toISOString();
    const note: CrmContactNote = {
      id: genId('nte'),
      locationId,
      contactId,
      body: sanitizeInput(body, 2000),
      authorEmail,
      createdAt: nowIso,
    };
    this.state.notes.unshift(note);
    this.state.activities.unshift({
      id: genId('act'),
      locationId,
      contactId,
      kind: 'note',
      title: 'Note added',
      detail: note.body.slice(0, 120),
      createdAt: nowIso,
    });
    found.lastActivityAt = nowIso;
    this.schedulePersist();
    return structuredClone(note);
  }

  public updateContactNote(
    locationId: string,
    contactId: string,
    noteId: string,
    body: string
  ): CrmContactNote | null {
    const found = this.state.notes.find(
      (n) => n.locationId === locationId && n.contactId === contactId && n.id === noteId
    );
    if (!found) return null;
    found.body = sanitizeInput(body, 2000);
    const contact = this.state.contacts.find(
      (c) => c.locationId === locationId && c.id === contactId
    );
    if (contact) contact.lastActivityAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteContactNote(
    locationId: string,
    contactId: string,
    noteId: string
  ): boolean {
    const idx = this.state.notes.findIndex(
      (n) => n.locationId === locationId && n.contactId === contactId && n.id === noteId
    );
    if (idx === -1) return false;
    this.state.notes.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  public addContactMessage(
    locationId: string,
    contactId: string,
    channel: CrmContactActivity['channel'],
    body: string,
    actorEmail: string
  ): CrmContactActivity | null {
    const found = this.state.contacts.find((c) => c.locationId === locationId && c.id === contactId);
    if (!found) return null;
    const nowIso = new Date().toISOString();
    const act: CrmContactActivity = {
      id: genId('act'),
      locationId,
      contactId,
      kind: 'message',
      channel: channel || 'sms',
      direction: channel === 'internal_comment' ? 'internal' : 'outbound',
      title: channel === 'internal_comment' ? `Internal note by ${actorEmail}` : `Sent via ${(channel || 'sms').toUpperCase()}`,
      detail: sanitizeInput(body, 2000),
      createdAt: nowIso,
    };
    this.state.activities.unshift(act);
    found.lastActivityAt = nowIso;
    this.schedulePersist();
    return structuredClone(act);
  }

  public runBulkAction(
    locationId: string,
    operation: ContactBulkActionType,
    targetIds: string[],
    payload: Record<string, unknown>,
    actorEmail: string
  ): CrmBulkActionRecord {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const validTargets = this.state.contacts.filter(
      (c) => c.locationId === locationId && targetIds.includes(c.id) && !c.deletedAt
    );
    let success = 0;
    let skipped = 0;

    if (operation === 'add_tag') {
      const tag = sanitizeInput(payload.tag, 48);
      for (const c of validTargets) {
        if (tag && !c.tags.includes(tag)) {
          c.tags.push(tag);
          c.updatedAt = nowIso;
          success++;
        } else {
          skipped++;
        }
      }
    } else if (operation === 'remove_tag') {
      const tag = sanitizeInput(payload.tag, 48);
      for (const c of validTargets) {
        if (tag && c.tags.includes(tag)) {
          c.tags = c.tags.filter((t) => t !== tag);
          c.updatedAt = nowIso;
          success++;
        } else {
          skipped++;
        }
      }
    } else if (operation === 'delete_contacts') {
      success = this.softDeleteContacts(locationId, validTargets.map((c) => c.id));
    } else if (operation === 'assign_company_owner') {
      const owner = sanitizeInput(payload.assignedTo, 160);
      const businessName = sanitizeInput(payload.businessName, 140);
      for (const c of validTargets) {
        if (owner) c.assignedTo = owner;
        if (businessName) c.businessName = businessName;
        c.updatedAt = nowIso;
        success++;
      }
    } else if (operation === 'add_to_automation') {
      const wf = sanitizeInput(payload.workflowName || 'New Lead Instant Response', 120);
      for (const c of validTargets) {
        if (!c.activeAutomations.includes(wf)) c.activeAutomations.push(wf);
        success++;
      }
    } else if (operation === 'pipeline_change') {
      for (const c of validTargets) {
        c.opportunitiesCount = (c.opportunitiesCount || 0) + 1;
        this.state.activities.unshift({
          id: genId('act'),
          locationId,
          contactId: c.id,
          kind: 'pipeline',
          title: 'Pipeline stage updated',
          detail: sanitizeInput(payload.stageName || 'Qualified', 100),
          createdAt: nowIso,
        });
        success++;
      }
    } else if (operation === 'merge_contacts' && validTargets.length >= 2) {
      const [primary, ...duplicates] = validTargets;
      const mergedTags = new Set(primary.tags);
      for (const dup of duplicates) {
        dup.tags.forEach((t) => mergedTags.add(t));
        if (!primary.email && dup.email) primary.email = dup.email;
        if (!primary.phone && dup.phone) primary.phone = dup.phone;
        dup.deletedAt = nowIso;
        success++;
      }
      primary.tags = Array.from(mergedTags);
      primary.updatedAt = nowIso;
    } else {
      for (const c of validTargets) {
        this.state.activities.unshift({
          id: genId('act'),
          locationId,
          contactId: c.id,
          kind: 'system',
          title: `Bulk action: ${operation}`,
          detail: sanitizeInput(payload.message || payload.label || 'Queued', 240),
          createdAt: nowIso,
        });
        success++;
      }
    }

    const record: CrmBulkActionRecord = {
      id: genId('blk'),
      locationId,
      actionLabel: sanitizeInput(payload.label || `${operation} (${validTargets.length})`, 140),
      operation,
      status: 'complete',
      userEmail: actorEmail,
      createdAt: nowIso,
      completedAt: nowIso,
      stats: { total: validTargets.length, success, failed: 0, skipped },
      targetIds: validTargets.map((c) => c.id),
      canUndo: operation === 'delete_contacts',
    };
    this.state.bulkActions.unshift(record);
    this.schedulePersist();
    return structuredClone(record);
  }

  public undoBulkAction(locationId: string, actionId: string): CrmBulkActionRecord | null {
    const found = this.state.bulkActions.find(
      (b) => b.locationId === locationId && b.id === actionId
    );
    if (!found || !found.canUndo) return null;
    if (found.operation === 'delete_contacts') {
      this.restoreContacts(locationId, found.targetIds);
    }
    found.status = 'cancelled';
    found.canUndo = false;
    this.schedulePersist();
    return structuredClone(found);
  }

  public listBulkActions(locationId: string): CrmBulkActionRecord[] {
    this.ensureSeededForLocation(locationId);
    return this.state.bulkActions
      .filter((b) => b.locationId === locationId)
      .map((b) => structuredClone(b));
  }

  public exportContactsCsv(locationId: string, assignedToMatches?: string[]): string {
    const { items } = this.listContacts(locationId, { page: 1, pageSize: 100, assignedToMatches });
    const header = ['First Name', 'Last Name', 'Email', 'Phone', 'Business Name', 'Source', 'Tags', 'Assigned To', 'City', 'State', 'Country', 'Lead Score'];
    const rows = items.map((c) =>
      [
        c.firstName, c.lastName, c.email, c.phone, c.businessName, c.source,
        c.tags.join(';'), c.assignedTo, c.city, c.state, c.country, String(c.leadScore),
      ]
        .map(csvSafeCell)
        .join(',')
    );
    return [header.map(csvSafeCell).join(','), ...rows].join('\n');
  }

  // ==========================================================================
  // SMART LISTS
  // ==========================================================================
  public listSmartLists(locationId: string): CrmSmartList[] {
    this.ensureSeededForLocation(locationId);
    return this.state.smartLists
      .filter((s) => s.locationId === locationId)
      .map((s) => structuredClone(s));
  }

  public createSmartList(
    locationId: string,
    input: { name: string; logic?: 'AND' | 'OR'; filters: CrmSmartListFilterRule[]; isShared?: boolean },
    actorEmail: string
  ): CrmSmartList {
    this.ensureSeededForLocation(locationId);
    const created: CrmSmartList = {
      id: genId('sml'),
      locationId,
      name: sanitizeInput(input.name, 80) || 'Smart List',
      logic: input.logic === 'OR' ? 'OR' : 'AND',
      filters: Array.isArray(input.filters) ? input.filters : [],
      isShared: Boolean(input.isShared ?? true),
      createdBy: actorEmail,
      createdAt: new Date().toISOString(),
    };
    this.state.smartLists.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateSmartList(
    locationId: string,
    listId: string,
    patch: {
      name?: string;
      logic?: 'AND' | 'OR';
      filters?: CrmSmartListFilterRule[];
      isShared?: boolean;
    }
  ): CrmSmartList | null {
    const found = this.state.smartLists.find(
      (s) => s.locationId === locationId && s.id === listId && !s.isSystem
    );
    if (!found) return null;
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 80) || found.name;
    if (patch.logic === 'AND' || patch.logic === 'OR') found.logic = patch.logic;
    if (Array.isArray(patch.filters)) found.filters = patch.filters;
    if (patch.isShared !== undefined) found.isShared = Boolean(patch.isShared);
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteSmartList(locationId: string, listId: string): boolean {
    const idx = this.state.smartLists.findIndex(
      (s) => s.locationId === locationId && s.id === listId && !s.isSystem
    );
    if (idx === -1) return false;
    this.state.smartLists.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  // ==========================================================================
  // TASKS
  // ==========================================================================
  public getContactById(locationId: string, contactId: string): CrmContact | null {
    this.ensureSeededForLocation(locationId);
    const contact = this.state.contacts.find(
      (c) => c.locationId === locationId && c.id === contactId
    );
    return contact ? structuredClone(contact) : null;
  }

  public getTaskById(locationId: string, taskId: string): CrmContactTask | null {
    this.ensureSeededForLocation(locationId);
    const task = this.state.tasks.find(
      (t) => t.locationId === locationId && t.id === taskId
    );
    return task ? structuredClone(task) : null;
  }

  public listTasks(locationId: string, status?: string): CrmContactTask[] {
    this.ensureSeededForLocation(locationId);
    let items = this.state.tasks.filter((t) => t.locationId === locationId);
    const today = new Date().toISOString().slice(0, 10);
    if (status === 'pending') items = items.filter((t) => t.status === 'pending');
    else if (status === 'completed') items = items.filter((t) => t.status === 'completed');
    else if (status === 'overdue') items = items.filter((t) => t.status === 'pending' && t.dueDate < today);
    else if (status === 'due_today') items = items.filter((t) => t.status === 'pending' && t.dueDate === today);
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((t) => structuredClone(t));
  }

  public createTask(
    locationId: string,
    input: { title: string; dueDate?: string; contactId?: string | null; description?: string; assignedTo?: string },
    actorEmail: string
  ): CrmContactTask {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const contact = input.contactId
      ? this.state.contacts.find((c) => c.locationId === locationId && c.id === input.contactId)
      : null;
    const task: CrmContactTask = {
      id: genId('tsk'),
      locationId,
      contactId: contact ? contact.id : null,
      contactName: contact ? `${contact.firstName} ${contact.lastName}` : '',
      title: sanitizeInput(input.title, 180) || 'Follow-up task',
      description: sanitizeInput(input.description || '', 800),
      assignedTo: sanitizeInput(input.assignedTo || actorEmail, 160),
      dueDate: sanitizeInput(input.dueDate || nowIso.slice(0, 10), 20),
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.tasks.unshift(task);
    if (contact) {
      this.state.activities.unshift({
        id: genId('act'),
        locationId,
        contactId: contact.id,
        kind: 'task',
        title: `Task created: ${task.title}`,
        detail: `Due ${task.dueDate}`,
        createdAt: nowIso,
      });
    }
    this.schedulePersist();
    return structuredClone(task);
  }

  public updateTask(locationId: string, taskId: string, patch: Partial<CrmContactTask>): CrmContactTask | null {
    const found = this.state.tasks.find((t) => t.locationId === locationId && t.id === taskId);
    if (!found) return null;
    if (patch.title !== undefined) found.title = sanitizeInput(patch.title, 180);
    if (patch.dueDate !== undefined) found.dueDate = sanitizeInput(patch.dueDate, 20);
    if (patch.status === 'pending' || patch.status === 'completed') found.status = patch.status;
    if (patch.assignedTo !== undefined) found.assignedTo = sanitizeInput(patch.assignedTo, 160);
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteTask(locationId: string, taskId: string): boolean {
    const idx = this.state.tasks.findIndex((t) => t.locationId === locationId && t.id === taskId);
    if (idx === -1) return false;
    this.state.tasks.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  // ==========================================================================
  // COMPANIES (14 EXACT COLUMNS)
  // ==========================================================================
  public listCompanies(locationId: string, search?: string): CrmCompany[] {
    this.ensureSeededForLocation(locationId);
    let items = this.state.companies.filter((c) => c.locationId === locationId);
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.companyName.toLowerCase().includes(q) ||
          c.domainName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      );
    }
    return items.map((c) => structuredClone(c));
  }

  public createCompany(locationId: string, input: Partial<CrmCompany>, actorEmail: string): CrmCompany {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const company: CrmCompany = {
      id: genId('cmp'),
      locationId,
      companyName: sanitizeInput(input.companyName || 'New Company', 180),
      phone: sanitizeInput(input.phone || '', 48),
      email: sanitizeInput(input.email || '', 180),
      website: sanitizeInput(input.website || '', 220),
      address: sanitizeInput(input.address || '', 240),
      state: sanitizeInput(input.state || '', 64),
      city: sanitizeInput(input.city || '', 80),
      description: sanitizeInput(input.description || '', 600),
      postalCode: sanitizeInput(input.postalCode || '', 32),
      country: sanitizeInput(input.country || '', 64),
      domainName: sanitizeInput(input.domainName || '', 160),
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actorEmail,
    };
    this.state.companies.unshift(company);
    this.schedulePersist();
    return structuredClone(company);
  }

  public updateCompany(locationId: string, companyId: string, patch: Partial<CrmCompany>): CrmCompany | null {
    const found = this.state.companies.find(
      (c) => c.locationId === locationId && c.id === companyId
    );
    if (!found) return null;
    for (const col of COMPANY_TABLE_COLUMNS) {
      if (col === 'createdAt' || col === 'updatedAt' || col === 'createdBy') continue;
      if (typeof patch[col] === 'string') {
        found[col] = sanitizeInput(patch[col], col === 'description' ? 600 : 220);
      }
    }
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteCompany(locationId: string, companyId: string): boolean {
    const idx = this.state.companies.findIndex(
      (c) => c.locationId === locationId && c.id === companyId
    );
    if (idx === -1) return false;
    this.state.companies.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  public getDashboardMetrics(locationId: string) {
    this.ensureSeededForLocation(locationId);
    const activeContacts = this.state.contacts.filter((c) => c.locationId === locationId && !c.deletedAt);
    const pendingTasks = this.state.tasks.filter((t) => t.locationId === locationId && t.status === 'pending');
    const sourceMap: Record<string, { total: number; open: number; won: number; lost: number; abandoned: number }> = {};
    for (const c of activeContacts) {
      const key = c.source || 'Direct';
      if (!sourceMap[key]) sourceMap[key] = { total: 0, open: 0, won: 0, lost: 0, abandoned: 0 };
      sourceMap[key].total++;
      if (c.tags.includes('customer-won')) sourceMap[key].won++;
      else sourceMap[key].open++;
    }
    return {
      totalContacts: activeContacts.length,
      pendingTasksCount: pendingTasks.length,
      leadSources: Object.entries(sourceMap).map(([source, counts]) => ({
        source,
        ...counts,
        winRate: counts.total > 0 ? Math.round((counts.won / counts.total) * 100) : 0,
      })),
    };
  }
}

export const crmS04Store = new CrmS04Store();
