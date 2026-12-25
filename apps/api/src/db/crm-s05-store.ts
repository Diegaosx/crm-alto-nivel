import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AppointmentStatus,
  CALENDAR_PROVIDERS,
  CalendarSyncMode,
  CalendarType,
  CrmAppointment,
  CrmCalendar,
  CrmCalendarConnection,
  CrmCalendarGroup,
  CrmOpportunity,
  CrmOpportunityBulkAction,
  CrmOpportunityForecast,
  CrmOpportunityForecastRow,
  CrmPipeline,
  CrmPipelineStage,
  CrmRentalItem,
  CrmServiceItem,
  OpportunityBulkOperation,
  OpportunityStatus,
} from '@kore-base/shared';
import { sanitizeCsvCell, sanitizeInput } from '../security/crypto-shield';

interface S05PersistedState {
  pipelines: CrmPipeline[];
  opportunities: CrmOpportunity[];
  opportunityBulkActions: CrmOpportunityBulkAction[];
  calendarGroups: CrmCalendarGroup[];
  calendars: CrmCalendar[];
  appointments: CrmAppointment[];
  services: CrmServiceItem[];
  rentals: CrmRentalItem[];
  connections: CrmCalendarConnection[];
  seededLocations: string[];
}

const DATA_DIR = env.DATA_DIR;
const DATA_FILE = path.join(DATA_DIR, 'crm-s05-store.json');

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function emptyState(): S05PersistedState {
  return {
    pipelines: [],
    opportunities: [],
    opportunityBulkActions: [],
    calendarGroups: [],
    calendars: [],
    appointments: [],
    services: [],
    rentals: [],
    connections: [],
    seededLocations: [],
  };
}

function csvSafeCell(value: string): string {
  return sanitizeCsvCell(value);
}

class CrmS05Store {
  private state: S05PersistedState = emptyState();
  private persistTimer: NodeJS.Timeout | null = null;
  private isTestMode = false;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<S05PersistedState>;
        this.state = {
          pipelines: Array.isArray(parsed.pipelines) ? parsed.pipelines : [],
          opportunities: Array.isArray(parsed.opportunities) ? parsed.opportunities : [],
          opportunityBulkActions: Array.isArray(parsed.opportunityBulkActions) ? parsed.opportunityBulkActions : [],
          calendarGroups: Array.isArray(parsed.calendarGroups) ? parsed.calendarGroups : [],
          calendars: Array.isArray(parsed.calendars) ? parsed.calendars : [],
          appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
          services: Array.isArray(parsed.services) ? parsed.services : [],
          rentals: Array.isArray(parsed.rentals) ? parsed.rentals : [],
          connections: Array.isArray(parsed.connections) ? parsed.connections : [],
          seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
        };
      }
    } catch {
      this.state = emptyState();
    }
  }

  private schedulePersist(): void {
    if (this.isTestMode || this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.flushSync();
    }, 150);
    this.persistTimer.unref?.();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S05PersistedState>({
      storeKey: 'crm_s05',
      legacyFilePath: DATA_FILE,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({
        pipelines: Array.isArray(parsed.pipelines) ? parsed.pipelines : [],
        opportunities: Array.isArray(parsed.opportunities) ? parsed.opportunities : [],
        opportunityBulkActions: Array.isArray(parsed.opportunityBulkActions)
          ? parsed.opportunityBulkActions
          : [],
        calendarGroups: Array.isArray(parsed.calendarGroups) ? parsed.calendarGroups : [],
        calendars: Array.isArray(parsed.calendars) ? parsed.calendars : [],
        appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
        services: Array.isArray(parsed.services) ? parsed.services : [],
        rentals: Array.isArray(parsed.rentals) ? parsed.rentals : [],
        connections: Array.isArray(parsed.connections) ? parsed.connections : [],
        seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
      }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    if (this.isTestMode) return false;
    return pgModulePersistence.flushNow('crm_s05', this.state);
  }

  public flushSync(): void {
    if (this.isTestMode) return;
    if (!pgDriver.isActive()) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmp = `${DATA_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, DATA_FILE);
      } catch {
        // ignore disk write error
      }
    }
    pgModulePersistence.scheduleSave('crm_s05', this.state);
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

    // 1. Seed 3 Pipelines matching GHL v2 audit
    const makeStages = (defs: Array<[string, number]>): CrmPipelineStage[] =>
      defs.map(([name, prob], idx) => ({
        id: genId('stg'),
        name,
        order: idx,
        winProbabilityPct: prob,
        visibleInFunnel: true,
        visibleInPie: true,
      }));

    const salesPipeline: CrmPipeline = {
      id: genId('pip'),
      locationId,
      name: 'Sales Pipeline',
      isDefault: true,
      stages: makeStages([
        ['New Lead', 10],
        ['Contacted', 25],
        ['Qualified', 45],
        ['Proposal Sent', 65],
        ['Negotiation', 85],
        ['Closed', 100],
      ]),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const marketingPipeline: CrmPipeline = {
      id: genId('pip'),
      locationId,
      name: 'Marketing Pipeline',
      isDefault: false,
      stages: makeStages([
        ['Lead Captured', 15],
        ['Discovery Booked', 35],
        ['Demo Completed', 60],
        ['Contract Sent', 80],
        ['Won', 100],
      ]),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const reactivationPipeline: CrmPipeline = {
      id: genId('pip'),
      locationId,
      name: 'Reactivation / Win Back Pipeline',
      isDefault: false,
      stages: makeStages([
        ['Dormant', 10],
        ['Re-engaged', 30],
        ['Offer Sent', 55],
        ['Reactivated', 100],
      ]),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.pipelines.push(salesPipeline, marketingPipeline, reactivationPipeline);

    // 2. Seed 6 Opportunities across Sales Pipeline
    const seedOpps: Array<{
      title: string;
      stageIdx: number;
      valueCents: number;
      business: string;
      contact: string;
      source: string;
      status: OpportunityStatus;
      tags: string[];
    }> = [
      { title: '(Example) Deal with Taylor Reynolds', stageIdx: 0, valueCents: 454900, business: 'Atlas Realty Group', contact: 'Taylor Reynolds', source: 'Website Form', status: 'open', tags: ['hot-lead'] },
      { title: '(Example) Growth Retainer - Lumina Clinic', stageIdx: 1, valueCents: 320000, business: 'Lumina Wellness Clinic', contact: 'Camila Ferreira', source: 'Instagram Ads', status: 'open', tags: ['booked-call'] },
      { title: '(Example) Annual CRM Migration', stageIdx: 2, valueCents: 1180000, business: 'Horizon Financial Advisory', contact: 'Mateo Salazar', source: 'Google Ads', status: 'open', tags: ['qualified'] },
      { title: '(Example) Multi-Location Funnel Rollout', stageIdx: 3, valueCents: 890000, business: 'Vertex Home Services', contact: 'Hannah Brooks', source: 'Referral', status: 'open', tags: ['enterprise'] },
      { title: '(Example) Commerce Automation Suite', stageIdx: 4, valueCents: 640000, business: 'Pulse Commerce Labs', contact: 'Lucas Mendes', source: 'LinkedIn', status: 'open', tags: ['proposal'] },
      { title: '(Example) Q4 Legal Onboarding', stageIdx: 5, valueCents: 750000, business: 'Nova Legal Partners', contact: 'Sofia Costa', source: 'Referral', status: 'won', tags: ['customer-won'] },
    ];

    for (const s of seedOpps) {
      this.state.opportunities.push({
        id: genId('opp'),
        locationId,
        pipelineId: salesPipeline.id,
        stageId: salesPipeline.stages[s.stageIdx].id,
        title: s.title,
        contactId: null,
        contactName: s.contact,
        businessName: s.business,
        source: s.source,
        valueCents: s.valueCents,
        currency: 'USD',
        status: s.status,
        assignedTo: actorEmail,
        followers: [],
        tags: s.tags,
        notes: 'Initial opportunity seeded for pipeline walkthrough.',
        tasksCount: s.stageIdx < 3 ? 1 : 0,
        expectedCloseDate: new Date(now + (s.stageIdx + 7) * 86400_000).toISOString().slice(0, 10),
        isExample: true,
        deletedAt: null,
        createdAt: new Date(now - s.stageIdx * 86400_000).toISOString(),
        updatedAt: nowIso,
      });
    }

    // 3. Seed Calendar Group + 3 Calendars
    const group: CrmCalendarGroup = {
      id: genId('cgrp'),
      locationId,
      name: 'General Meetings',
      description: 'Default scheduling group for sales and onboarding',
      slug: 'general-meetings',
      createdAt: nowIso,
    };
    this.state.calendarGroups.push(group);

    const makeCalendar = (
      type: CalendarType,
      name: string,
      slug: string,
      color: string,
      durationMinutes: number
    ): CrmCalendar => ({
      id: genId('cal'),
      locationId,
      groupId: group.id,
      type,
      name,
      slug: `${slug}-${locationId.slice(-4).toLowerCase()}`,
      description: `${name} booking calendar`,
      color,
      isActive: true,
      meetingDetails: {
        durationMinutes,
        meetingLocationUrl: 'https://meet.google.com/new',
        assignedUsers: [actorEmail],
        distributionMode: type === 'round_robin' ? 'availability' : undefined,
        maxSeatsPerClass: type === 'class_booking' ? 20 : undefined,
      },
      availability: {
        timezone: 'America/Sao_Paulo',
        weeklyDays: [1, 2, 3, 4, 5],
        startHour: '09:00',
        endHour: '18:00',
        slotIntervalMinutes: 30,
        bufferBeforeMinutes: 5,
        bufferAfterMinutes: 10,
        minNoticeHours: 2,
        futureRangeDays: 30,
        maxPerDay: 8,
      },
      formsPayment: {
        formId: 'default_booking_form',
        collectPayment: false,
        priceCents: 0,
        currency: 'USD',
        consentRequired: true,
        guestEmailsEnabled: true,
      },
      notifications: {
        sendConfirmation: true,
        sendReminder: true,
        includeIcs: true,
        allowRescheduleCancel: true,
        pixelId: '',
      },
      customization: {
        style: 'neo',
        primaryColor: color,
        buttonLabel: 'Schedule Meeting',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const cal1 = makeCalendar('personal_booking', 'Discovery Call', 'discovery-call', '#2563eb', 30);
    const cal2 = makeCalendar('round_robin', 'Team Demo Session', 'team-demo', '#7c3aed', 45);
    const cal3 = makeCalendar('class_booking', 'Onboarding Workshop', 'onboarding-workshop', '#059669', 60);
    this.state.calendars.push(cal1, cal2, cal3);

    // 4. Seed 4 Appointments
    const dayStr = (offset: number) => new Date(now + offset * 86400_000).toISOString().slice(0, 10);
    const seedAppts: Array<{
      cal: CrmCalendar;
      title: string;
      contact: string;
      email: string;
      dayOffset: number;
      hour: string;
      endHour: string;
      status: AppointmentStatus;
    }> = [
      { cal: cal1, title: '(Example) Discovery Call - Taylor Reynolds', contact: 'Taylor Reynolds', email: 'taylor@atlasrealty.example', dayOffset: 0, hour: '10:00', endHour: '10:30', status: 'confirmed' },
      { cal: cal2, title: '(Example) Platform Demo - Mateo Salazar', contact: 'Mateo Salazar', email: 'mateo@horizonfin.example', dayOffset: 1, hour: '14:00', endHour: '14:45', status: 'confirmed' },
      { cal: cal3, title: '(Example) Group Onboarding Cohort', contact: 'Hannah Brooks', email: 'hannah@vertexhomes.example', dayOffset: 2, hour: '11:00', endHour: '12:00', status: 'showed' },
      { cal: cal1, title: '(Example) Rescheduled Intro Call', contact: 'Lucas Mendes', email: 'lucas@pulsecommerce.example', dayOffset: -1, hour: '15:00', endHour: '15:30', status: 'cancelled' },
    ];
    for (const sa of seedAppts) {
      const d = dayStr(sa.dayOffset);
      this.state.appointments.push({
        id: genId('apt'),
        locationId,
        calendarId: sa.cal.id,
        calendarName: sa.cal.name,
        title: sa.title,
        kind: 'appointment',
        contactId: null,
        contactName: sa.contact,
        contactEmail: sa.email,
        contactPhone: '+1 555 010-2000',
        assignedTo: actorEmail,
        status: sa.status,
        startTime: `${d}T${sa.hour}:00.000Z`,
        endTime: `${d}T${sa.endHour}:00.000Z`,
        timezone: sa.cal.availability.timezone,
        meetingUrl: sa.cal.meetingDetails.meetingLocationUrl,
        notes: '',
        color: sa.cal.color,
        isExample: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    // 5. Seed Services [New] & Rentals [New]
    this.state.services.push(
      {
        id: genId('srv'),
        locationId,
        name: 'Executive Strategy Audit',
        category: 'Consulting',
        durationMinutes: 60,
        priceCents: 25000,
        currency: 'USD',
        staffName: actorEmail,
        resourceRoom: 'Room A',
        prepaymentRequired: true,
        isActive: true,
        createdAt: nowIso,
      },
      {
        id: genId('srv'),
        locationId,
        name: 'Express Funnel Review',
        category: 'Marketing',
        durationMinutes: 30,
        priceCents: 9900,
        currency: 'USD',
        staffName: actorEmail,
        resourceRoom: 'Online',
        prepaymentRequired: false,
        isActive: true,
        createdAt: nowIso,
      }
    );

    this.state.rentals.push(
      {
        id: genId('rnt'),
        locationId,
        name: 'Podcast Recording Studio',
        unitLabel: 'Studio Room',
        quantityAvailable: 2,
        pricePerDayCents: 45000,
        depositCents: 15000,
        currency: 'USD',
        isActive: true,
        createdAt: nowIso,
      },
      {
        id: genId('rnt'),
        locationId,
        name: 'Conference Training Suite',
        unitLabel: 'Room',
        quantityAvailable: 1,
        pricePerDayCents: 75000,
        depositCents: 25000,
        currency: 'USD',
        isActive: true,
        createdAt: nowIso,
      }
    );

    // 6. Seed Connections (6 providers)
    for (const provider of CALENDAR_PROVIDERS) {
      this.state.connections.push({
        id: genId('ccn'),
        locationId,
        provider,
        connected: provider === 'google_meet',
        accountEmail: provider === 'google_meet' ? actorEmail : '',
        syncMode: 'two_way',
        lastSyncedAt: provider === 'google_meet' ? nowIso : null,
      });
    }

    this.schedulePersist();
  }

  // ==========================================================================
  // PIPELINES
  // ==========================================================================
  public listPipelines(locationId: string): CrmPipeline[] {
    this.ensureSeededForLocation(locationId);
    return this.state.pipelines
      .filter((p) => p.locationId === locationId)
      .map((p) => structuredClone(p));
  }

  public createPipeline(
    locationId: string,
    input: { name: string; stages?: Partial<CrmPipelineStage>[] }
  ): CrmPipeline {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const stagesInput =
      Array.isArray(input.stages) && input.stages.length > 0
        ? input.stages
        : [
            { name: 'New Lead', winProbabilityPct: 15 },
            { name: 'Qualified', winProbabilityPct: 45 },
            { name: 'Proposal', winProbabilityPct: 75 },
            { name: 'Closed Won', winProbabilityPct: 100 },
          ];
    const created: CrmPipeline = {
      id: genId('pip'),
      locationId,
      name: sanitizeInput(input.name, 120) || 'New Pipeline',
      isDefault: false,
      stages: stagesInput.map((s, idx) => ({
        id: s.id || genId('stg'),
        name: sanitizeInput(s.name || `Stage ${idx + 1}`, 80),
        order: idx,
        winProbabilityPct: Math.max(0, Math.min(100, Number(s.winProbabilityPct ?? 50))),
        visibleInFunnel: s.visibleInFunnel !== false,
        visibleInPie: s.visibleInPie !== false,
      })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.pipelines.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updatePipeline(
    locationId: string,
    pipelineId: string,
    patch: { name?: string; stages?: CrmPipelineStage[] }
  ): CrmPipeline | null {
    const found = this.state.pipelines.find(
      (p) => p.locationId === locationId && p.id === pipelineId
    );
    if (!found) return null;
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 120) || found.name;
    if (Array.isArray(patch.stages) && patch.stages.length > 0) {
      found.stages = patch.stages.map((s, idx) => ({
        id: s.id || genId('stg'),
        name: sanitizeInput(s.name, 80) || `Stage ${idx + 1}`,
        order: idx,
        winProbabilityPct: Math.max(0, Math.min(100, Number(s.winProbabilityPct ?? 50))),
        visibleInFunnel: Boolean(s.visibleInFunnel),
        visibleInPie: Boolean(s.visibleInPie),
      }));
    }
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public clonePipeline(locationId: string, pipelineId: string): CrmPipeline | null {
    const src = this.state.pipelines.find(
      (p) => p.locationId === locationId && p.id === pipelineId
    );
    if (!src) return null;
    return this.createPipeline(locationId, {
      name: `${src.name} (Copy)`,
      stages: src.stages.map((s) => ({
        name: s.name,
        winProbabilityPct: s.winProbabilityPct,
        visibleInFunnel: s.visibleInFunnel,
        visibleInPie: s.visibleInPie,
      })),
    });
  }

  public deletePipeline(locationId: string, pipelineId: string): boolean {
    const idx = this.state.pipelines.findIndex(
      (p) => p.locationId === locationId && p.id === pipelineId && !p.isDefault
    );
    if (idx === -1) return false;
    this.state.pipelines.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  // ==========================================================================
  // OPPORTUNITIES
  // ==========================================================================
  public getOpportunityById(locationId: string, oppId: string): CrmOpportunity | null {
    this.ensureSeededForLocation(locationId);
    const found = this.state.opportunities.find(
      (o) => o.locationId === locationId && o.id === oppId && o.deletedAt === null
    );
    return found ? structuredClone(found) : null;
  }

  public listOpportunities(
    locationId: string,
    query: { pipelineId?: string; status?: string; search?: string; sort?: string; assignedToMatches?: string[] } = {}
  ): CrmOpportunity[] {
    this.ensureSeededForLocation(locationId);
    let items = this.state.opportunities.filter(
      (o) => o.locationId === locationId && o.deletedAt === null
    );
    if (query.assignedToMatches && query.assignedToMatches.length > 0) {
      const allowedOwners = new Set(query.assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean));
      items = items.filter((o) => allowedOwners.has((o.assignedTo || '').trim().toLowerCase()));
    }
    if (query.pipelineId) items = items.filter((o) => o.pipelineId === query.pipelineId);
    if (query.status && query.status !== 'all') {
      items = items.filter((o) => o.status === query.status);
    }
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      items = items.filter(
        (o) =>
          o.title.toLowerCase().includes(q) ||
          o.businessName.toLowerCase().includes(q) ||
          o.contactName.toLowerCase().includes(q) ||
          o.source.toLowerCase().includes(q)
      );
    }
    if (query.sort === 'value_desc') items.sort((a, b) => b.valueCents - a.valueCents);
    else if (query.sort === 'value_asc') items.sort((a, b) => a.valueCents - b.valueCents);
    else items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return items.map((o) => structuredClone(o));
  }

  public createOpportunity(
    locationId: string,
    input: Partial<CrmOpportunity>,
    actorEmail: string
  ): CrmOpportunity {
    this.ensureSeededForLocation(locationId);
    const pipelines = this.listPipelines(locationId);
    const pip =
      pipelines.find((p) => p.id === input.pipelineId) ??
      pipelines.find((p) => p.isDefault) ??
      pipelines[0];
    const stageId =
      pip?.stages.find((s) => s.id === input.stageId)?.id ?? pip?.stages[0]?.id ?? '';
    const nowIso = new Date().toISOString();
    const created: CrmOpportunity = {
      id: genId('opp'),
      locationId,
      pipelineId: pip?.id ?? '',
      stageId,
      title: sanitizeInput(input.title || 'New Opportunity', 180),
      contactId: input.contactId || null,
      contactName: sanitizeInput(input.contactName || '', 120),
      businessName: sanitizeInput(input.businessName || '', 140),
      source: sanitizeInput(input.source || 'Manual', 80),
      valueCents: Math.max(0, Math.round(Number(input.valueCents ?? 0))),
      currency: sanitizeInput(input.currency || 'USD', 8),
      status: input.status && ['open', 'won', 'lost', 'abandoned'].includes(input.status) ? input.status : 'open',
      assignedTo: sanitizeInput(input.assignedTo || actorEmail, 160),
      followers: Array.isArray(input.followers) ? input.followers : [],
      tags: Array.isArray(input.tags) ? input.tags.map((t) => sanitizeInput(t, 48)).filter(Boolean) : [],
      notes: sanitizeInput(input.notes || '', 2000),
      tasksCount: Number(input.tasksCount ?? 0),
      expectedCloseDate: sanitizeInput(input.expectedCloseDate || nowIso.slice(0, 10), 20),
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.opportunities.unshift(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateOpportunity(
    locationId: string,
    oppId: string,
    patch: Partial<CrmOpportunity>
  ): CrmOpportunity | null {
    const found = this.state.opportunities.find(
      (o) => o.locationId === locationId && o.id === oppId && o.deletedAt === null
    );
    if (!found) return null;
    if (patch.title !== undefined) found.title = sanitizeInput(patch.title, 180);
    if (patch.pipelineId !== undefined) found.pipelineId = patch.pipelineId;
    if (patch.stageId !== undefined) found.stageId = patch.stageId;
    if (patch.contactName !== undefined) found.contactName = sanitizeInput(patch.contactName, 120);
    if (patch.businessName !== undefined) found.businessName = sanitizeInput(patch.businessName, 140);
    if (patch.source !== undefined) found.source = sanitizeInput(patch.source, 80);
    if (typeof patch.valueCents === 'number' && Number.isFinite(patch.valueCents)) {
      found.valueCents = Math.max(0, Math.round(patch.valueCents));
    }
    if (patch.status && ['open', 'won', 'lost', 'abandoned'].includes(patch.status)) {
      found.status = patch.status;
    }
    if (patch.assignedTo !== undefined) found.assignedTo = sanitizeInput(patch.assignedTo, 160);
    if (Array.isArray(patch.tags)) {
      found.tags = Array.from(new Set(patch.tags.map((t) => sanitizeInput(t, 48)).filter(Boolean)));
    }
    if (patch.notes !== undefined) found.notes = sanitizeInput(patch.notes, 2000);
    if (patch.expectedCloseDate !== undefined) {
      found.expectedCloseDate = sanitizeInput(patch.expectedCloseDate, 20);
    }
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public moveOpportunity(
    locationId: string,
    oppId: string,
    move: { stageId?: string; status?: OpportunityStatus }
  ): CrmOpportunity | null {
    return this.updateOpportunity(locationId, oppId, move);
  }

  public deleteOpportunity(locationId: string, oppId: string): boolean {
    const found = this.state.opportunities.find(
      (o) => o.locationId === locationId && o.id === oppId && o.deletedAt === null
    );
    if (!found) return false;
    found.deletedAt = new Date().toISOString();
    found.updatedAt = found.deletedAt;
    this.schedulePersist();
    return true;
  }

  public runOpportunityBulkAction(
    locationId: string,
    operation: OpportunityBulkOperation,
    targetIds: string[],
    payload: Record<string, unknown>,
    actorEmail: string
  ): CrmOpportunityBulkAction {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const targets = this.state.opportunities.filter(
      (o) => o.locationId === locationId && targetIds.includes(o.id) && o.deletedAt === null
    );
    let success = 0;
    for (const o of targets) {
      if (operation === 'change_stage' && typeof payload.stageId === 'string') {
        o.stageId = payload.stageId;
      } else if (operation === 'change_status' && typeof payload.status === 'string') {
        o.status = payload.status as OpportunityStatus;
      } else if (operation === 'assign_owner' && typeof payload.assignedTo === 'string') {
        o.assignedTo = sanitizeInput(payload.assignedTo, 160);
      } else if (operation === 'add_tag' && typeof payload.tag === 'string') {
        const tg = sanitizeInput(payload.tag, 48);
        if (tg && !o.tags.includes(tg)) o.tags.push(tg);
      } else if (operation === 'delete_opportunities') {
        o.deletedAt = nowIso;
      }
      o.updatedAt = nowIso;
      success++;
    }
    const rec: CrmOpportunityBulkAction = {
      id: genId('oblk'),
      locationId,
      actionLabel: sanitizeInput(payload.label || `${operation} (${targets.length})`, 140),
      operation,
      status: 'complete',
      userEmail: actorEmail,
      createdAt: nowIso,
      completedAt: nowIso,
      stats: { total: targets.length, success, failed: 0, skipped: 0 },
      targetIds: targets.map((o) => o.id),
    };
    this.state.opportunityBulkActions.unshift(rec);
    this.schedulePersist();
    return structuredClone(rec);
  }

  public listOpportunityBulkActions(locationId: string): CrmOpportunityBulkAction[] {
    this.ensureSeededForLocation(locationId);
    return this.state.opportunityBulkActions
      .filter((b) => b.locationId === locationId)
      .map((b) => structuredClone(b));
  }

  public getForecast(
    locationId: string,
    pipelineId?: string,
    period = 'current_month',
    quotaCents = 3500000,
    assignedToMatches?: string[]
  ): CrmOpportunityForecast {
    this.ensureSeededForLocation(locationId);
    const pipelines = this.listPipelines(locationId);
    const pip =
      pipelines.find((p) => p.id === pipelineId) ??
      pipelines.find((p) => p.isDefault) ??
      pipelines[0];
    const allowedOwners =
      assignedToMatches && assignedToMatches.length > 0
        ? new Set(assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean))
        : null;
    const opps = this.state.opportunities.filter(
      (o) =>
        o.locationId === locationId &&
        o.deletedAt === null &&
        (!pip || o.pipelineId === pip.id) &&
        (!allowedOwners || allowedOwners.has((o.assignedTo || '').trim().toLowerCase()))
    );

    const stageProbMap = new Map<string, number>();
    for (const s of pip?.stages ?? []) stageProbMap.set(s.id, s.winProbabilityPct);

    const byStage: CrmOpportunityForecastRow[] = (pip?.stages ?? []).map((st) => {
      const stageOpps = opps.filter((o) => o.stageId === st.id);
      const total = stageOpps.reduce((s, o) => s + (o.status === 'open' ? o.valueCents : 0), 0);
      const won = stageOpps.reduce((s, o) => s + (o.status === 'won' ? o.valueCents : 0), 0);
      return {
        key: st.id,
        label: st.name,
        count: stageOpps.length,
        totalValueCents: total,
        weightedValueCents: Math.round((total * st.winProbabilityPct) / 100),
        wonValueCents: won,
        winProbabilityPct: st.winProbabilityPct,
      };
    });

    const ownerMap = new Map<string, CrmOpportunityForecastRow>();
    for (const o of opps) {
      const key = o.assignedTo || 'Unassigned';
      const cur = ownerMap.get(key) ?? {
        key,
        label: key,
        count: 0,
        totalValueCents: 0,
        weightedValueCents: 0,
        wonValueCents: 0,
        winProbabilityPct: 0,
      };
      cur.count++;
      if (o.status === 'open') {
        const prob = stageProbMap.get(o.stageId) ?? 50;
        cur.totalValueCents += o.valueCents;
        cur.weightedValueCents += Math.round((o.valueCents * prob) / 100);
      } else if (o.status === 'won') {
        cur.wonValueCents += o.valueCents;
      }
      ownerMap.set(key, cur);
    }

    const openOpps = opps.filter((o) => o.status === 'open');
    const openValueCents = openOpps.reduce((s, o) => s + o.valueCents, 0);
    const weightedValueCents = byStage.reduce((s, r) => s + r.weightedValueCents, 0);
    const wonValueCents = opps
      .filter((o) => o.status === 'won')
      .reduce((s, o) => s + o.valueCents, 0);

    return {
      pipelineId: pip?.id ?? '',
      pipelineName: pip?.name ?? '',
      period,
      quotaCents,
      openCount: openOpps.length,
      openValueCents,
      weightedValueCents,
      wonValueCents,
      quotaAttainmentPct:
        quotaCents > 0 ? Math.round(((wonValueCents + weightedValueCents) / quotaCents) * 100) : 0,
      byStage,
      byOwner: Array.from(ownerMap.values()),
    };
  }

  public exportOpportunitiesCsv(locationId: string, assignedToMatches?: string[]): string {
    const items = this.listOpportunities(locationId, { assignedToMatches });
    const header = ['Title', 'Status', 'Value', 'Currency', 'Business Name', 'Contact', 'Source', 'Assigned To', 'Expected Close'];
    const rows = items.map((o) =>
      [
        o.title,
        o.status,
        (o.valueCents / 100).toFixed(2),
        o.currency,
        o.businessName,
        o.contactName,
        o.source,
        o.assignedTo,
        o.expectedCloseDate,
      ]
        .map(csvSafeCell)
        .join(',')
    );
    return [header.map(csvSafeCell).join(','), ...rows].join('\n');
  }

  // ==========================================================================
  // CALENDARS, APPOINTMENTS, SERVICES, RENTALS & CONNECTIONS
  // ==========================================================================
  public listCalendarGroups(locationId: string): CrmCalendarGroup[] {
    this.ensureSeededForLocation(locationId);
    return this.state.calendarGroups
      .filter((g) => g.locationId === locationId)
      .map((g) => structuredClone(g));
  }

  public createCalendarGroup(locationId: string, name: string, description = ''): CrmCalendarGroup {
    this.ensureSeededForLocation(locationId);
    const cleanName = sanitizeInput(name, 100) || 'New Group';
    const created: CrmCalendarGroup = {
      id: genId('cgrp'),
      locationId,
      name: cleanName,
      description: sanitizeInput(description, 240),
      slug: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      createdAt: new Date().toISOString(),
    };
    this.state.calendarGroups.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateCalendarGroup(
    locationId: string,
    groupId: string,
    patch: { name?: string; description?: string }
  ): CrmCalendarGroup | null {
    const found = this.state.calendarGroups.find(
      (g) => g.locationId === locationId && g.id === groupId
    );
    if (!found) return null;
    if (patch.name !== undefined) {
      const cleanName = sanitizeInput(patch.name, 100);
      if (cleanName) {
        found.name = cleanName;
        found.slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      }
    }
    if (patch.description !== undefined) found.description = sanitizeInput(patch.description, 240);
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteCalendarGroup(locationId: string, groupId: string): boolean {
    const idx = this.state.calendarGroups.findIndex(
      (g) => g.locationId === locationId && g.id === groupId
    );
    if (idx === -1) return false;
    this.state.calendarGroups.splice(idx, 1);
    for (const cal of this.state.calendars) {
      if (cal.locationId === locationId && cal.groupId === groupId) cal.groupId = null;
    }
    this.schedulePersist();
    return true;
  }

  public listCalendars(locationId: string): CrmCalendar[] {
    this.ensureSeededForLocation(locationId);
    return this.state.calendars
      .filter((c) => c.locationId === locationId)
      .map((c) => structuredClone(c));
  }

  public findCalendarBySlug(slug: string): CrmCalendar | null {
    const clean = String(slug || '').trim().toLowerCase();
    const found = this.state.calendars.find((c) => c.slug.toLowerCase() === clean && c.isActive);
    return found ? structuredClone(found) : null;
  }

  public createCalendar(locationId: string, input: Partial<CrmCalendar>, actorEmail: string): CrmCalendar {
    this.ensureSeededForLocation(locationId);
    const nowIso = new Date().toISOString();
    const name = sanitizeInput(input.name || 'New Calendar', 120);
    const baseSlug = (input.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const created: CrmCalendar = {
      id: genId('cal'),
      locationId,
      groupId: input.groupId || null,
      type: input.type || 'personal_booking',
      name,
      slug: `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`,
      description: sanitizeInput(input.description || '', 400),
      color: sanitizeInput(input.color || '#2563eb', 24),
      isActive: input.isActive !== false,
      meetingDetails: {
        durationMinutes: Number(input.meetingDetails?.durationMinutes ?? 30),
        meetingLocationUrl: sanitizeInput(input.meetingDetails?.meetingLocationUrl || 'https://meet.google.com/new', 240),
        assignedUsers: input.meetingDetails?.assignedUsers?.length
          ? input.meetingDetails.assignedUsers
          : [actorEmail],
        distributionMode: input.meetingDetails?.distributionMode,
        maxSeatsPerClass: input.meetingDetails?.maxSeatsPerClass,
      },
      availability: {
        timezone: input.availability?.timezone || 'America/Sao_Paulo',
        weeklyDays: input.availability?.weeklyDays ?? [1, 2, 3, 4, 5],
        startHour: input.availability?.startHour || '09:00',
        endHour: input.availability?.endHour || '18:00',
        slotIntervalMinutes: Number(input.availability?.slotIntervalMinutes ?? 30),
        bufferBeforeMinutes: Number(input.availability?.bufferBeforeMinutes ?? 0),
        bufferAfterMinutes: Number(input.availability?.bufferAfterMinutes ?? 10),
        minNoticeHours: Number(input.availability?.minNoticeHours ?? 1),
        futureRangeDays: Number(input.availability?.futureRangeDays ?? 30),
        maxPerDay: Number(input.availability?.maxPerDay ?? 8),
      },
      formsPayment: {
        formId: input.formsPayment?.formId || 'default_booking_form',
        collectPayment: Boolean(input.formsPayment?.collectPayment),
        priceCents: Math.max(0, Math.round(Number(input.formsPayment?.priceCents ?? 0))),
        currency: input.formsPayment?.currency || 'USD',
        consentRequired: input.formsPayment?.consentRequired !== false,
        guestEmailsEnabled: input.formsPayment?.guestEmailsEnabled !== false,
      },
      notifications: {
        sendConfirmation: input.notifications?.sendConfirmation !== false,
        sendReminder: input.notifications?.sendReminder !== false,
        includeIcs: input.notifications?.includeIcs !== false,
        allowRescheduleCancel: input.notifications?.allowRescheduleCancel !== false,
        pixelId: sanitizeInput(input.notifications?.pixelId || '', 64),
      },
      customization: {
        style: input.customization?.style === 'classic' ? 'classic' : 'neo',
        primaryColor: sanitizeInput(input.customization?.primaryColor || input.color || '#2563eb', 24),
        buttonLabel: sanitizeInput(input.customization?.buttonLabel || 'Schedule Meeting', 64),
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.calendars.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateCalendar(locationId: string, calendarId: string, patch: Partial<CrmCalendar>): CrmCalendar | null {
    const found = this.state.calendars.find(
      (c) => c.locationId === locationId && c.id === calendarId
    );
    if (!found) return null;
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 120);
    if (patch.description !== undefined) found.description = sanitizeInput(patch.description, 400);
    if (patch.color !== undefined) found.color = sanitizeInput(patch.color, 24);
    if (patch.type) found.type = patch.type;
    if (patch.isActive !== undefined) found.isActive = Boolean(patch.isActive);
    if (patch.meetingDetails) found.meetingDetails = { ...found.meetingDetails, ...patch.meetingDetails };
    if (patch.availability) found.availability = { ...found.availability, ...patch.availability };
    if (patch.formsPayment) found.formsPayment = { ...found.formsPayment, ...patch.formsPayment };
    if (patch.notifications) found.notifications = { ...found.notifications, ...patch.notifications };
    if (patch.customization) found.customization = { ...found.customization, ...patch.customization };
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteCalendar(locationId: string, calendarId: string): boolean {
    const idx = this.state.calendars.findIndex(
      (c) => c.locationId === locationId && c.id === calendarId
    );
    if (idx === -1) return false;
    this.state.calendars.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  public getAppointmentById(locationId: string, apptId: string): CrmAppointment | null {
    this.ensureSeededForLocation(locationId);
    const found = this.state.appointments.find(
      (a) => a.locationId === locationId && a.id === apptId
    );
    return found ? structuredClone(found) : null;
  }

  public listAppointments(locationId: string, filter?: string, assignedToMatches?: string[]): CrmAppointment[] {
    this.ensureSeededForLocation(locationId);
    let items = this.state.appointments.filter((a) => a.locationId === locationId);
    if (assignedToMatches && assignedToMatches.length > 0) {
      const allowedOwners = new Set(assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean));
      items = items.filter((a) => allowedOwners.has((a.assignedTo || '').trim().toLowerCase()));
    }
    const nowIso = new Date().toISOString();
    if (filter === 'upcoming') {
      items = items.filter((a) => a.status !== 'cancelled' && a.endTime >= nowIso.slice(0, 10));
    } else if (filter === 'cancelled') {
      items = items.filter((a) => a.status === 'cancelled');
    }
    return items.sort((a, b) => a.startTime.localeCompare(b.startTime)).map((a) => structuredClone(a));
  }

  public createAppointment(
    locationId: string,
    input: Partial<CrmAppointment>,
    actorEmail: string
  ): CrmAppointment {
    this.ensureSeededForLocation(locationId);
    const cal = this.state.calendars.find(
      (c) => c.locationId === locationId && c.id === input.calendarId
    );
    const nowIso = new Date().toISOString();
    const created: CrmAppointment = {
      id: genId('apt'),
      locationId,
      calendarId: cal?.id || input.calendarId || '',
      calendarName: cal?.name || input.calendarName || 'Calendar',
      title: sanitizeInput(input.title || (input.kind === 'blocked_time' ? 'Blocked Time' : 'New Appointment'), 180),
      kind: input.kind === 'blocked_time' ? 'blocked_time' : 'appointment',
      contactId: input.contactId || null,
      contactName: sanitizeInput(input.contactName || '', 120),
      contactEmail: sanitizeInput(input.contactEmail || '', 180),
      contactPhone: sanitizeInput(input.contactPhone || '', 48),
      assignedTo: sanitizeInput(input.assignedTo || actorEmail, 160),
      status: input.status || 'confirmed',
      startTime: sanitizeInput(input.startTime || nowIso, 40),
      endTime: sanitizeInput(input.endTime || nowIso, 40),
      timezone: sanitizeInput(input.timezone || cal?.availability.timezone || 'America/Sao_Paulo', 64),
      meetingUrl: sanitizeInput(input.meetingUrl || cal?.meetingDetails.meetingLocationUrl || '', 240),
      notes: sanitizeInput(input.notes || '', 1000),
      color: input.kind === 'blocked_time' ? '#64748b' : cal?.color || '#2563eb',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.appointments.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateAppointment(
    locationId: string,
    apptId: string,
    patch: Partial<CrmAppointment>
  ): CrmAppointment | null {
    const found = this.state.appointments.find(
      (a) => a.locationId === locationId && a.id === apptId
    );
    if (!found) return null;
    if (patch.title !== undefined) found.title = sanitizeInput(patch.title, 180);
    if (patch.status) found.status = patch.status;
    if (patch.startTime !== undefined) found.startTime = sanitizeInput(patch.startTime, 40);
    if (patch.endTime !== undefined) found.endTime = sanitizeInput(patch.endTime, 40);
    if (patch.assignedTo !== undefined) found.assignedTo = sanitizeInput(patch.assignedTo, 160);
    if (patch.notes !== undefined) found.notes = sanitizeInput(patch.notes, 1000);
    if (patch.meetingUrl !== undefined) found.meetingUrl = sanitizeInput(patch.meetingUrl, 240);
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteAppointment(locationId: string, apptId: string): boolean {
    const idx = this.state.appointments.findIndex(
      (a) => a.locationId === locationId && a.id === apptId
    );
    if (idx === -1) return false;
    this.state.appointments.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  public getAvailableSlots(calendar: CrmCalendar, dateStr: string): string[] {
    const startH = parseInt(calendar.availability.startHour.split(':')[0] || '9', 10);
    const endH = parseInt(calendar.availability.endHour.split(':')[0] || '18', 10);
    const interval = Math.max(15, calendar.availability.slotIntervalMinutes || 30);
    const bookedStarts = new Set(
      this.state.appointments
        .filter(
          (a) =>
            a.locationId === calendar.locationId &&
            a.calendarId === calendar.id &&
            a.status !== 'cancelled' &&
            a.startTime.startsWith(dateStr)
        )
        .map((a) => a.startTime.slice(11, 16))
    );
    const slots: string[] = [];
    for (let m = startH * 60; m + calendar.meetingDetails.durationMinutes <= endH * 60; m += interval) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      const label = `${hh}:${mm}`;
      if (!bookedStarts.has(label)) slots.push(label);
    }
    return slots;
  }

  public exportAppointmentsCsv(locationId: string, assignedToMatches?: string[]): string {
    const items = this.listAppointments(locationId, undefined, assignedToMatches);
    const header = ['Title', 'Contact', 'Email', 'Status', 'Start Time', 'End Time', 'Calendar', 'Owner'];
    const rows = items.map((a) =>
      [a.title, a.contactName, a.contactEmail, a.status, a.startTime, a.endTime, a.calendarName, a.assignedTo]
        .map(csvSafeCell)
        .join(',')
    );
    return [header.map(csvSafeCell).join(','), ...rows].join('\n');
  }

  // Services [New]
  public listServices(locationId: string): CrmServiceItem[] {
    this.ensureSeededForLocation(locationId);
    return this.state.services.filter((s) => s.locationId === locationId).map((s) => structuredClone(s));
  }

  public createService(locationId: string, input: Partial<CrmServiceItem>, actorEmail: string): CrmServiceItem {
    this.ensureSeededForLocation(locationId);
    const created: CrmServiceItem = {
      id: genId('srv'),
      locationId,
      name: sanitizeInput(input.name || 'New Service', 120),
      category: sanitizeInput(input.category || 'General', 80),
      durationMinutes: Math.max(15, Number(input.durationMinutes ?? 60)),
      priceCents: Math.max(0, Math.round(Number(input.priceCents ?? 0))),
      currency: sanitizeInput(input.currency || 'USD', 8),
      staffName: sanitizeInput(input.staffName || actorEmail, 120),
      resourceRoom: sanitizeInput(input.resourceRoom || 'Online', 80),
      prepaymentRequired: Boolean(input.prepaymentRequired),
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.state.services.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateService(
    locationId: string,
    id: string,
    patch: Partial<CrmServiceItem>
  ): CrmServiceItem | null {
    const found = this.state.services.find((s) => s.locationId === locationId && s.id === id);
    if (!found) return null;
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 120) || found.name;
    if (patch.category !== undefined) found.category = sanitizeInput(patch.category, 80) || found.category;
    if (patch.durationMinutes !== undefined) found.durationMinutes = Math.max(15, Number(patch.durationMinutes));
    if (patch.priceCents !== undefined) found.priceCents = Math.max(0, Math.round(Number(patch.priceCents)));
    if (patch.currency !== undefined) found.currency = sanitizeInput(patch.currency, 8) || found.currency;
    if (patch.staffName !== undefined) found.staffName = sanitizeInput(patch.staffName, 120);
    if (patch.resourceRoom !== undefined) found.resourceRoom = sanitizeInput(patch.resourceRoom, 80);
    if (patch.prepaymentRequired !== undefined) found.prepaymentRequired = Boolean(patch.prepaymentRequired);
    if (patch.isActive !== undefined) found.isActive = Boolean(patch.isActive);
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteService(locationId: string, id: string): boolean {
    const idx = this.state.services.findIndex((s) => s.locationId === locationId && s.id === id);
    if (idx === -1) return false;
    this.state.services.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  // Rentals [New]
  public listRentals(locationId: string): CrmRentalItem[] {
    this.ensureSeededForLocation(locationId);
    return this.state.rentals.filter((r) => r.locationId === locationId).map((r) => structuredClone(r));
  }

  public createRental(locationId: string, input: Partial<CrmRentalItem>): CrmRentalItem {
    this.ensureSeededForLocation(locationId);
    const created: CrmRentalItem = {
      id: genId('rnt'),
      locationId,
      name: sanitizeInput(input.name || 'New Rental', 120),
      unitLabel: sanitizeInput(input.unitLabel || 'Unit', 64),
      quantityAvailable: Math.max(1, Number(input.quantityAvailable ?? 1)),
      pricePerDayCents: Math.max(0, Math.round(Number(input.pricePerDayCents ?? 0))),
      depositCents: Math.max(0, Math.round(Number(input.depositCents ?? 0))),
      currency: sanitizeInput(input.currency || 'USD', 8),
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.state.rentals.push(created);
    this.schedulePersist();
    return structuredClone(created);
  }

  public updateRental(
    locationId: string,
    id: string,
    patch: Partial<CrmRentalItem>
  ): CrmRentalItem | null {
    const found = this.state.rentals.find((r) => r.locationId === locationId && r.id === id);
    if (!found) return null;
    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 120) || found.name;
    if (patch.unitLabel !== undefined) found.unitLabel = sanitizeInput(patch.unitLabel, 64) || found.unitLabel;
    if (patch.quantityAvailable !== undefined) found.quantityAvailable = Math.max(1, Number(patch.quantityAvailable));
    if (patch.pricePerDayCents !== undefined) found.pricePerDayCents = Math.max(0, Math.round(Number(patch.pricePerDayCents)));
    if (patch.depositCents !== undefined) found.depositCents = Math.max(0, Math.round(Number(patch.depositCents)));
    if (patch.currency !== undefined) found.currency = sanitizeInput(patch.currency, 8) || found.currency;
    if (patch.isActive !== undefined) found.isActive = Boolean(patch.isActive);
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteRental(locationId: string, id: string): boolean {
    const idx = this.state.rentals.findIndex((r) => r.locationId === locationId && r.id === id);
    if (idx === -1) return false;
    this.state.rentals.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  // Connections
  public listConnections(locationId: string): CrmCalendarConnection[] {
    this.ensureSeededForLocation(locationId);
    return this.state.connections.filter((c) => c.locationId === locationId).map((c) => structuredClone(c));
  }

  public upsertConnection(
    locationId: string,
    provider: CrmCalendarConnection['provider'],
    patch: { connected: boolean; accountEmail?: string; syncMode?: CalendarSyncMode }
  ): CrmCalendarConnection | null {
    this.ensureSeededForLocation(locationId);
    const found = this.state.connections.find(
      (c) => c.locationId === locationId && c.provider === provider
    );
    if (!found) return null;
    found.connected = Boolean(patch.connected);
    if (patch.accountEmail !== undefined) found.accountEmail = sanitizeInput(patch.accountEmail, 160);
    if (patch.syncMode) found.syncMode = patch.syncMode;
    found.lastSyncedAt = found.connected ? new Date().toISOString() : null;
    this.schedulePersist();
    return structuredClone(found);
  }

  public updateConnectionById(
    locationId: string,
    id: string,
    patch: { connected?: boolean; accountEmail?: string; syncMode?: CalendarSyncMode }
  ): CrmCalendarConnection | null {
    const found = this.state.connections.find((c) => c.locationId === locationId && c.id === id);
    if (!found) return null;
    if (patch.connected !== undefined) found.connected = Boolean(patch.connected);
    if (patch.accountEmail !== undefined) found.accountEmail = sanitizeInput(patch.accountEmail, 160);
    if (patch.syncMode) found.syncMode = patch.syncMode;
    found.lastSyncedAt = found.connected ? new Date().toISOString() : null;
    this.schedulePersist();
    return structuredClone(found);
  }

  public deleteConnectionById(locationId: string, id: string): boolean {
    const idx = this.state.connections.findIndex((c) => c.locationId === locationId && c.id === id);
    if (idx === -1) return false;
    this.state.connections.splice(idx, 1);
    this.schedulePersist();
    return true;
  }
}

export const crmS05Store = new CrmS05Store();
