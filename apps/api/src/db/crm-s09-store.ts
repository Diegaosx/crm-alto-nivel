import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AGENT_TEMPLATES_CATALOG,
  AiStudioAssetType,
  AiUsagePeriod,
  CONVERSATION_AI_CHANNELS,
  ContentAiSource,
  ConversationAiChannel,
  ConversationAiMode,
  CrmAgentLogEntry,
  CrmAiStudioProject,
  CrmAiUsageOverview,
  CrmContentAiItem,
  CrmConversationAiAgent,
  CrmConversationAiSession,
  CrmKnowledgeBase,
  CrmManagedAgent,
  CrmManagedAgentFolder,
  CrmVoiceAiAgent,
  Locale,
  MANAGED_AGENT_USE_CASES,
  ManagedAgentUseCaseId,
} from '@kore-base/shared';
import { crmStore } from './crm-store';
import { isSafeHttpUrl } from './crm-s08-store';
import { executeLlmPrompt } from '../services/llm-gateway';
import { turboStaticBridge } from '../services/turbo-static-bridge';

const STORE_FILE = path.join(env.DATA_DIR, 'crm-s09-store.json');

interface S09State {
  seededLocations: string[];
  folders: CrmManagedAgentFolder[];
  managedAgents: CrmManagedAgent[];
  voiceAgents: CrmVoiceAiAgent[];
  conversationAgents: CrmConversationAiAgent[];
  conversationSessions: CrmConversationAiSession[];
  knowledgeBases: CrmKnowledgeBase[];
  contentItems: CrmContentAiItem[];
  logs: CrmAgentLogEntry[];
  studioProjects: CrmAiStudioProject[];
}

function emptyState(): S09State {
  return {
    seededLocations: [],
    folders: [],
    managedAgents: [],
    voiceAgents: [],
    conversationAgents: [],
    conversationSessions: [],
    knowledgeBases: [],
    contentItems: [],
    logs: [],
    studioProjects: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export const MAX_S09_EXECUTION_LOGS = 5000;
export const MAX_S09_PROJECT_MESSAGES = 500;

export class CrmS09Store {
  private state: S09State;

  constructor() {
    this.state = this.loadFromDisk();
  }

  private enforceRingBufferCaps(): void {
    if (this.state.logs.length > MAX_S09_EXECUTION_LOGS) {
      this.state.logs.length = MAX_S09_EXECUTION_LOGS;
    }
    for (const proj of this.state.studioProjects) {
      if (proj.messages.length > MAX_S09_PROJECT_MESSAGES) {
        proj.messages = proj.messages.slice(-MAX_S09_PROJECT_MESSAGES);
      }
    }
  }

  private loadFromDisk(): S09State {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<S09State>;
        return { ...emptyState(), ...parsed };
      }
    } catch {
      // fall back to fresh state
    }
    return emptyState();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S09State>({
      storeKey: 'crm_s09',
      legacyFilePath: STORE_FILE,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({ ...emptyState(), ...parsed }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    return pgModulePersistence.flushNow('crm_s09', this.state);
  }

  public flushSync(): void {
    this.enforceRingBufferCaps();
    if (!pgDriver.isActive()) {
      try {
        const dir = path.dirname(STORE_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tmp = `${STORE_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, STORE_FILE);
      } catch {
        // ignore persistence errors in read-only sandboxes
      }
    }
    pgModulePersistence.scheduleSave('crm_s09', this.state);
  }

  public resetForTest(clearDisk = false): void {
    this.state = emptyState();
    if (clearDisk && fs.existsSync(STORE_FILE)) {
      try {
        fs.unlinkSync(STORE_FILE);
      } catch {
        // ignore
      }
    }
  }

  private ensureSeeded(locationId: string): void {
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);
    const now = new Date().toISOString();

    const kbMainId = makeId('kb');
    const kbSalesId = makeId('kb');
    this.state.knowledgeBases.push(
      {
        id: kbMainId,
        locationId,
        name: 'Company FAQ & Services',
        description: 'Core operating hours, service pricing and booking policy.',
        sources: [
          {
            id: makeId('src'),
            type: 'url',
            title: 'Main Website Landing Page',
            contentOrUrl: 'https://turbo-static.local/home',
            status: 'indexed',
            updatedAt: isoHoursAgo(12),
          },
        ],
        faqs: [
          {
            id: makeId('faq'),
            question: 'What are your business hours?',
            answer: 'Monday to Friday from 09:00 to 18:00.',
            updatedAt: isoHoursAgo(24),
          },
          {
            id: makeId('faq'),
            question: 'Do you accept PIX and Credit Card?',
            answer: 'Yes, PIX, Credit Card and Boleto are accepted via Payments checkout.',
            updatedAt: isoHoursAgo(18),
          },
        ],
        gaps: [
          {
            id: makeId('gap'),
            question: 'Do you offer weekend emergency consultations?',
            askedCount: 4,
            detectedAt: isoHoursAgo(6),
            resolved: false,
          },
          {
            id: makeId('gap'),
            question: 'What is the cancellation notice period?',
            askedCount: 2,
            detectedAt: isoHoursAgo(3),
            resolved: false,
          },
        ],
        createdAt: isoHoursAgo(96),
        updatedAt: isoHoursAgo(3),
      },
      {
        id: kbSalesId,
        locationId,
        name: 'Sales Playbook & Objections',
        description: 'Approved pricing tiers and objection-handling answers.',
        sources: [],
        faqs: [
          {
            id: makeId('faq'),
            question: 'How fast is onboarding?',
            answer: 'Sub-account provisioning with 63 assets finishes in under 2 minutes.',
            updatedAt: isoHoursAgo(30),
          },
        ],
        gaps: [],
        createdAt: isoHoursAgo(72),
        updatedAt: isoHoursAgo(30),
      }
    );

    const fldGrowthId = makeId('afld');
    const fldOpsId = makeId('afld');
    this.state.folders.push(
      { id: fldGrowthId, locationId, name: 'Growth & Content', agentCount: 2, createdAt: now },
      { id: fldOpsId, locationId, name: 'Sales & Ops', agentCount: 1, createdAt: now }
    );

    const ma1 = makeId('ma');
    const ma2 = makeId('ma');
    const ma3 = makeId('ma');
    this.state.managedAgents.push(
      {
        id: ma1,
        locationId,
        folderId: fldGrowthId,
        name: 'Weekly Performance Reporter',
        useCaseId: 'marketing_performance_report',
        systemPrompt: 'Summarize funnel conversions, inbox response times and weekly revenue.',
        model: 'gemini-2.5-flash',
        knowledgeBaseIds: [kbMainId],
        tools: ['Query Analytics', 'Send Email/SMS/WhatsApp'],
        triggerType: 'schedule',
        autonomy: 'auto_execute',
        status: 'active',
        runCount: 4,
        lastRunAt: isoHoursAgo(16),
        createdAt: isoHoursAgo(120),
        updatedAt: isoHoursAgo(16),
      },
      {
        id: ma2,
        locationId,
        folderId: fldOpsId,
        name: 'Lead Research & Scoring',
        useCaseId: 'lead_research_scoring',
        systemPrompt: 'Evaluate inbound leads and assign lead score based on intent signals.',
        model: 'gemini-2.5-flash',
        knowledgeBaseIds: [kbSalesId],
        tools: ['Read/Update Contacts', 'Move Opportunity'],
        triggerType: 'crm_event',
        autonomy: 'auto_execute',
        status: 'active',
        runCount: 12,
        lastRunAt: isoHoursAgo(2),
        createdAt: isoHoursAgo(100),
        updatedAt: isoHoursAgo(2),
      },
      {
        id: ma3,
        locationId,
        folderId: fldGrowthId,
        name: 'Social Media Planner Drafts',
        useCaseId: 'social_media_posting',
        systemPrompt: 'Generate weekly posts matching Brand Voice for Instagram and LinkedIn.',
        model: 'gemini-2.5-flash',
        knowledgeBaseIds: [kbMainId],
        tools: ['Query Analytics'],
        triggerType: 'schedule',
        autonomy: 'ask_before_changes',
        status: 'paused',
        runCount: 1,
        lastRunAt: isoHoursAgo(48),
        createdAt: isoHoursAgo(80),
        updatedAt: isoHoursAgo(48),
      }
    );

    const va1 = makeId('va');
    this.state.voiceAgents.push(
      {
        id: va1,
        locationId,
        name: 'Sofia Receptionist',
        businessName: 'Main Clinic',
        direction: 'inbound',
        voiceName: 'Camila (Warm)',
        language: 'pt-BR',
        speed: 1.0,
        initialMessage: 'Hello, thank you for calling. How can I help you today?',
        promptMode: 'basic',
        systemPrompt: 'Qualify caller intent, answer FAQ questions and book appointments.',
        knowledgeBaseIds: [kbMainId],
        actions: [
          { type: 'book_appointment', label: 'Book Appointment' },
          { type: 'call_transfer', label: 'Transfer to Reception' },
          { type: 'send_sms', label: 'Send Confirmation SMS' },
        ],
        phoneNumber: '+55 11 4000-0101',
        workingHours: 'Mon-Fri 08:00-19:00',
        testCallsCount: 1,
        liveCallsCount: 0,
        status: 'active',
        createdAt: isoHoursAgo(72),
        updatedAt: isoHoursAgo(5),
      },
      {
        id: makeId('va'),
        locationId,
        name: 'Outbound Follow-up Dialer',
        businessName: 'Main Clinic',
        direction: 'outbound',
        voiceName: 'Mateo (Crisp)',
        language: 'en',
        speed: 1.05,
        initialMessage: 'Hi, following up on your recent inquiry. Do you have one minute?',
        promptMode: 'advanced',
        systemPrompt: 'Confirm interest and transfer hot prospects to sales.',
        knowledgeBaseIds: [kbSalesId],
        actions: [{ type: 'trigger_workflow', label: 'Tag Warm Lead' }],
        phoneNumber: '+55 11 4000-0102',
        workingHours: 'Mon-Fri 09:00-18:00',
        testCallsCount: 0,
        liveCallsCount: 0,
        status: 'draft',
        createdAt: isoHoursAgo(48),
        updatedAt: isoHoursAgo(48),
      }
    );

    const ca1 = makeId('ca');
    const ca2 = makeId('ca');
    this.state.conversationAgents.push(
      {
        id: ca1,
        locationId,
        name: 'Omnichannel Speed-to-Lead',
        direction: 'inbound',
        mode: 'auto_pilot',
        channels: ['sms', 'whatsapp', 'live_chat'],
        knowledgeBaseIds: [kbMainId, kbSalesId],
        systemPrompt: 'Reply fast, answer questions from KB and schedule discovery calls.',
        replyDelaySec: 8,
        maxMessages: 12,
        pauseOnHumanReply: true,
        bookCalendarEnabled: true,
        totalContacts: 48,
        totalActions: 31,
        totalAppointments: 11,
        totalMessages: 214,
        status: 'active',
        createdAt: isoHoursAgo(90),
        updatedAt: isoHoursAgo(1),
      },
      {
        id: ca2,
        locationId,
        name: 'Instagram DM Copilot',
        direction: 'inbound',
        mode: 'suggestive',
        channels: ['instagram_dm', 'fb_messenger'],
        knowledgeBaseIds: [kbMainId],
        systemPrompt: 'Draft helpful replies for human agents to approve before sending.',
        replyDelaySec: 3,
        maxMessages: 10,
        pauseOnHumanReply: true,
        bookCalendarEnabled: false,
        totalContacts: 19,
        totalActions: 9,
        totalAppointments: 3,
        totalMessages: 74,
        status: 'active',
        createdAt: isoHoursAgo(60),
        updatedAt: isoHoursAgo(4),
      }
    );

    this.state.conversationSessions.push(
      {
        id: makeId('cs'),
        locationId,
        agentId: ca1,
        agentName: 'Omnichannel Speed-to-Lead',
        contactName: 'Lucas Andrade',
        channel: 'whatsapp',
        lastMessageAt: isoHoursAgo(1),
        messagesCount: 6,
      },
      {
        id: makeId('cs'),
        locationId,
        agentId: ca1,
        agentName: 'Omnichannel Speed-to-Lead',
        contactName: 'Fernanda Costa',
        channel: 'live_chat',
        lastMessageAt: isoHoursAgo(2),
        messagesCount: 4,
      },
      {
        id: makeId('cs'),
        locationId,
        agentId: ca2,
        agentName: 'Instagram DM Copilot',
        contactName: 'Diego Morales',
        channel: 'instagram_dm',
        lastMessageAt: isoHoursAgo(5),
        messagesCount: 5,
      },
      {
        id: makeId('cs'),
        locationId,
        agentId: ca1,
        agentName: 'Omnichannel Speed-to-Lead',
        contactName: 'Claire Bennett',
        channel: 'sms',
        lastMessageAt: isoHoursAgo(9),
        messagesCount: 3,
      }
    );

    this.state.contentItems.push(
      {
        id: makeId('cai'),
        locationId,
        kind: 'text',
        source: 'email',
        prompt: 'Welcome email for new dental evaluation leads',
        content: 'Welcome aboard. Your personalized evaluation checklist is ready — book your preferred slot in one click.',
        variations: 3,
        transactionId: `cnt_${crypto.randomBytes(4).toString('hex')}`,
        wordCount: 142,
        createdAt: isoHoursAgo(20),
      },
      {
        id: makeId('cai'),
        locationId,
        kind: 'text',
        source: 'social_planner',
        prompt: 'LinkedIn post on automation ROI',
        content: 'Teams replying within 5 minutes convert up to 4x more qualified leads. Automate triage without losing human touch.',
        variations: 2,
        transactionId: `cnt_${crypto.randomBytes(4).toString('hex')}`,
        wordCount: 86,
        createdAt: isoHoursAgo(14),
      },
      {
        id: makeId('cai'),
        locationId,
        kind: 'text',
        source: 'funnel',
        prompt: 'Hero headline variations for Turbo-Static landing page',
        content: 'Scale qualified bookings with predictable omnichannel follow-up and fast static landing pages.',
        variations: 4,
        transactionId: `cnt_${crypto.randomBytes(4).toString('hex')}`,
        wordCount: 64,
        createdAt: isoHoursAgo(8),
      },
      {
        id: makeId('cai'),
        locationId,
        kind: 'text',
        source: 'blog',
        prompt: 'SEO intro paragraph for speed-to-lead guide',
        content: 'Modern buyers expect answers in seconds across WhatsApp, web chat and SMS.',
        variations: 1,
        transactionId: `cnt_${crypto.randomBytes(4).toString('hex')}`,
        wordCount: 118,
        createdAt: isoHoursAgo(4),
      }
    );

    this.state.logs.push(
      {
        id: makeId('alog'),
        locationId,
        agentId: ca1,
        agentName: 'Omnichannel Speed-to-Lead',
        contactName: 'Lucas Andrade',
        product: 'conversation_ai',
        channel: 'whatsapp',
        timestamp: isoHoursAgo(1),
        durationMs: 1420,
        messagesCount: 6,
        tokensUsed: 980,
        costCents: 2,
        status: 'completed',
        transcript: [
          { role: 'user', text: 'Hi, do you accept PIX?' },
          { role: 'tool', text: 'knowledge_base.search("PIX payment") -> found 1 chunk' },
          { role: 'assistant', text: 'Yes, PIX, Credit Card and Boleto are accepted. Would you like to book a slot?' },
        ],
        retrievedChunks: ['FAQ: Do you accept PIX and Credit Card? — Yes, PIX, Credit Card and Boleto are accepted.'],
        toolCalls: [{ name: 'kb_search', status: 'ok', summary: 'Returned 1 relevant chunk' }],
      },
      {
        id: makeId('alog'),
        locationId,
        agentId: va1,
        agentName: 'Sofia Receptionist',
        contactName: 'Test Browser Call',
        product: 'voice_ai',
        channel: 'webrtc_test',
        timestamp: isoHoursAgo(5),
        durationMs: 42300,
        messagesCount: 4,
        tokensUsed: 1540,
        costCents: 5,
        status: 'completed',
        transcript: [
          { role: 'assistant', text: 'Hello, thank you for calling. How can I help you today?' },
          { role: 'user', text: 'What are your hours on Friday?' },
          { role: 'assistant', text: 'We are open Monday to Friday from 09:00 to 18:00.' },
        ],
        retrievedChunks: ['FAQ: What are your business hours? — Monday to Friday from 09:00 to 18:00.'],
        toolCalls: [{ name: 'book_appointment_lookup', status: 'ok', summary: 'Checked 3 open slots' }],
      },
      {
        id: makeId('alog'),
        locationId,
        agentId: ma2,
        agentName: 'Lead Research & Scoring',
        contactName: 'Fernanda Costa',
        product: 'managed_agent',
        channel: 'crm_event',
        timestamp: isoHoursAgo(2),
        durationMs: 2150,
        messagesCount: 2,
        tokensUsed: 640,
        costCents: 1,
        status: 'completed',
        transcript: [
          { role: 'tool', text: 'contact.update(score: +25, tag: "hot-lead")' },
          { role: 'assistant', text: 'Updated lead score to 85 and flagged for immediate outreach.' },
        ],
        retrievedChunks: ['Sales Playbook & Objections'],
        toolCalls: [{ name: 'update_contact', status: 'ok', summary: 'Score set to 85' }],
      }
    );

    this.state.studioProjects.push({
      id: makeId('vibe'),
      locationId,
      title: 'High-Converting Lead Funnel',
      assetType: 'funnel',
      prompt: 'Create a fast lead capture funnel with booking CTA and social proof.',
      palette: { primary: '#2563eb', secondary: '#0f172a', background: '#f8fafc' },
      headline: 'Turn Visitors Into Booked Appointments Automatically',
      subheadline: 'Static speed powered by Turbo-Static with instant CRM follow-up.',
      sections: [
        { id: 'sec_hero', heading: 'Hero Section', body: 'Primary promise, trust badges and 1-click booking button.' },
        { id: 'sec_proof', heading: 'Social Proof', body: 'Verified customer testimonials and key performance metrics.' },
        { id: 'sec_cta', heading: 'Lead Form + Offer', body: 'Embedded Turbo-Static form connected directly to CRM Workflows.' },
      ],
      structuredJson: {
        site_kind: 'funnel',
        steps: ['Landing Page', 'Booking Calendar', 'Thank You'],
      },
      turboStaticSiteId: null,
      turboStaticSynced: false,
      status: 'draft',
      messages: [
        {
          id: makeId('vmsg'),
          role: 'user',
          text: 'Create a fast lead capture funnel with booking CTA and social proof.',
          createdAt: isoHoursAgo(10),
        },
        {
          id: makeId('vmsg'),
          role: 'assistant',
          text: 'Generated 3-step funnel blueprint ready to sync with Turbo-Static.',
          createdAt: isoHoursAgo(10),
        },
      ],
      createdAt: isoHoursAgo(10),
      updatedAt: isoHoursAgo(10),
    });

    this.flushSync();
  }

  private recomputeFolderCounts(locationId: string): void {
    for (const f of this.state.folders) {
      if (f.locationId !== locationId) continue;
      f.agentCount = this.state.managedAgents.filter(
        (a) => a.locationId === locationId && a.folderId === f.id
      ).length;
    }
  }

  private chargeAiUsage(locationId: string, cents: number, description: string): void {
    const res = crmStore.recordWalletTransaction({
      locationId,
      type: 'ai_usage',
      amountCents: -Math.max(1, Math.trunc(cents)),
      description,
    });
    if (!res.ok) {
      // Wallet may be absent in isolated unit tests or hit limit; caller checks limit explicitly where needed
    }
  }

  // ==========================================================================
  // MANAGED AGENTS
  // ==========================================================================
  public listManagedAgents(locationId: string): {
    folders: CrmManagedAgentFolder[];
    agents: CrmManagedAgent[];
  } {
    this.ensureSeeded(locationId);
    return {
      folders: this.state.folders.filter((f) => f.locationId === locationId),
      agents: this.state.managedAgents.filter((a) => a.locationId === locationId),
    };
  }

  public createManagedFolder(locationId: string, name: string): CrmManagedAgentFolder {
    this.ensureSeeded(locationId);
    const folder: CrmManagedAgentFolder = {
      id: makeId('afld'),
      locationId,
      name: name.trim(),
      agentCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.state.folders.push(folder);
    this.flushSync();
    return folder;
  }

  public updateManagedFolder(
    locationId: string,
    folderId: string,
    name: string
  ): CrmManagedAgentFolder | null {
    this.ensureSeeded(locationId);
    const folder = this.state.folders.find((f) => f.locationId === locationId && f.id === folderId);
    if (!folder) return null;
    const trimmed = name.trim();
    if (trimmed) folder.name = trimmed;
    this.flushSync();
    return folder;
  }

  public deleteManagedFolder(locationId: string, folderId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.folders.findIndex((f) => f.locationId === locationId && f.id === folderId);
    if (idx === -1) return false;
    this.state.folders.splice(idx, 1);
    for (const a of this.state.managedAgents) {
      if (a.locationId === locationId && a.folderId === folderId) a.folderId = null;
    }
    this.flushSync();
    return true;
  }

  public updateManagedAgent(
    locationId: string,
    id: string,
    patch: Partial<
      Pick<
        CrmManagedAgent,
        'name' | 'folderId' | 'systemPrompt' | 'model' | 'knowledgeBaseIds' | 'tools' | 'triggerType' | 'autonomy' | 'status'
      >
    >
  ): CrmManagedAgent | null {
    this.ensureSeeded(locationId);
    const agent = this.state.managedAgents.find((a) => a.locationId === locationId && a.id === id);
    if (!agent) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) agent.name = patch.name.trim();
    if (patch.folderId !== undefined) agent.folderId = patch.folderId;
    if (typeof patch.systemPrompt === 'string') agent.systemPrompt = patch.systemPrompt;
    if (typeof patch.model === 'string' && patch.model.trim()) agent.model = patch.model.trim();
    if (Array.isArray(patch.knowledgeBaseIds)) agent.knowledgeBaseIds = patch.knowledgeBaseIds;
    if (Array.isArray(patch.tools)) agent.tools = patch.tools;
    if (patch.triggerType) agent.triggerType = patch.triggerType;
    if (patch.autonomy) agent.autonomy = patch.autonomy;
    if (patch.status) agent.status = patch.status;
    agent.updatedAt = new Date().toISOString();
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return agent;
  }

  public createManagedAgent(
    locationId: string,
    input: {
      name: string;
      folderId?: string | null;
      useCaseId?: ManagedAgentUseCaseId | null;
      systemPrompt?: string;
      model?: string;
      knowledgeBaseIds?: string[];
      tools?: string[];
      triggerType?: 'manual' | 'schedule' | 'crm_event';
      autonomy?: 'auto_execute' | 'ask_before_changes';
    }
  ): CrmManagedAgent {
    this.ensureSeeded(locationId);
    const useCase = input.useCaseId
      ? MANAGED_AGENT_USE_CASES.find((u) => u.id === input.useCaseId)
      : undefined;
    const now = new Date().toISOString();
    const agent: CrmManagedAgent = {
      id: makeId('ma'),
      locationId,
      folderId: input.folderId ?? null,
      name: (input.name || useCase?.title || 'Managed Agent').trim(),
      useCaseId: useCase?.id ?? null,
      systemPrompt: input.systemPrompt || useCase?.description || 'Assist with CRM operations.',
      model: input.model || 'gemini-2.5-flash',
      knowledgeBaseIds: Array.isArray(input.knowledgeBaseIds) ? input.knowledgeBaseIds : [],
      tools: Array.isArray(input.tools) ? input.tools : useCase?.defaultTools || ['Read/Update Contacts'],
      triggerType: input.triggerType || useCase?.defaultTrigger || 'manual',
      autonomy: input.autonomy || useCase?.autonomy || 'ask_before_changes',
      status: 'active',
      runCount: 0,
      lastRunAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.managedAgents.unshift(agent);
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return agent;
  }

  public runManagedAgent(locationId: string, agentId: string): { agent: CrmManagedAgent; log: CrmAgentLogEntry } | null {
    this.ensureSeeded(locationId);
    const agent = this.state.managedAgents.find((a) => a.locationId === locationId && a.id === agentId);
    if (!agent) return null;
    const now = new Date().toISOString();
    agent.runCount += 1;
    agent.lastRunAt = now;
    agent.updatedAt = now;

    const log: CrmAgentLogEntry = {
      id: makeId('alog'),
      locationId,
      agentId: agent.id,
      agentName: agent.name,
      contactName: 'CRM Workspace Batch',
      product: 'managed_agent',
      channel: agent.triggerType,
      timestamp: now,
      durationMs: 1850,
      messagesCount: 2,
      tokensUsed: 720,
      costCents: 2,
      status: 'completed',
      transcript: [
        { role: 'tool', text: `Executing tools: ${agent.tools.join(', ')}` },
        { role: 'assistant', text: `Completed run #${agent.runCount} using model ${agent.model}.` },
      ],
      retrievedChunks: agent.knowledgeBaseIds.map((kbId) => `Knowledge Base ${kbId}`),
      toolCalls: agent.tools.map((tool) => ({ name: tool, status: 'ok', summary: 'Executed cleanly' })),
    };
    this.state.logs.unshift(log);
    this.chargeAiUsage(locationId, 2, `Managed Agent: ${agent.name}`);
    this.flushSync();
    return { agent, log };
  }

  public deleteManagedAgent(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const before = this.state.managedAgents.length;
    this.state.managedAgents = this.state.managedAgents.filter(
      (a) => !(a.locationId === locationId && a.id === id)
    );
    if (this.state.managedAgents.length === before) return false;
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // VOICE AI
  // ==========================================================================
  public listVoiceAgents(locationId: string): CrmVoiceAiAgent[] {
    this.ensureSeeded(locationId);
    return this.state.voiceAgents.filter((v) => v.locationId === locationId);
  }

  public createVoiceAgent(
    locationId: string,
    input: Partial<CrmVoiceAiAgent> & { name: string }
  ): CrmVoiceAiAgent {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const agent: CrmVoiceAiAgent = {
      id: makeId('va'),
      locationId,
      name: input.name.trim(),
      businessName: input.businessName || 'My Business',
      direction: input.direction || 'inbound',
      voiceName: input.voiceName || 'Camila (Warm)',
      language: (input.language === 'es' || input.language === 'en' ? input.language : 'pt-BR') as Locale,
      speed: typeof input.speed === 'number' ? input.speed : 1.0,
      initialMessage: input.initialMessage || 'Hello, how can I assist you today?',
      promptMode: input.promptMode === 'advanced' ? 'advanced' : 'basic',
      systemPrompt: input.systemPrompt || 'Answer caller questions politely and offer to book an appointment.',
      knowledgeBaseIds: Array.isArray(input.knowledgeBaseIds) ? input.knowledgeBaseIds : [],
      actions: Array.isArray(input.actions) ? input.actions : [{ type: 'book_appointment', label: 'Book Appointment' }],
      phoneNumber: input.phoneNumber || '+55 11 4000-0199',
      workingHours: input.workingHours || 'Mon-Fri 09:00-18:00',
      testCallsCount: 0,
      liveCallsCount: 0,
      status: input.status === 'draft' ? 'draft' : 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.state.voiceAgents.unshift(agent);
    this.flushSync();
    return agent;
  }

  public runVoiceTestCall(
    locationId: string,
    agentId: string
  ): { agent: CrmVoiceAiAgent; log: CrmAgentLogEntry } | null {
    this.ensureSeeded(locationId);
    const agent = this.state.voiceAgents.find((v) => v.locationId === locationId && v.id === agentId);
    if (!agent) return null;
    const now = new Date().toISOString();
    agent.testCallsCount += 1;
    agent.updatedAt = now;

    const log: CrmAgentLogEntry = {
      id: makeId('alog'),
      locationId,
      agentId: agent.id,
      agentName: agent.name,
      contactName: 'Browser WebRTC Test Call',
      product: 'voice_ai',
      channel: 'webrtc_test',
      timestamp: now,
      durationMs: 28400,
      messagesCount: 4,
      tokensUsed: 1120,
      costCents: 4,
      status: 'completed',
      transcript: [
        { role: 'assistant', text: agent.initialMessage },
        { role: 'user', text: 'Can I book a consultation for tomorrow morning?' },
        { role: 'tool', text: 'calendars.findSlots() -> 09:30, 11:00 available' },
        { role: 'assistant', text: 'Yes, I have 09:30 and 11:00 open tomorrow.' },
      ],
      retrievedChunks: agent.knowledgeBaseIds.map((kbId) => `KB ${kbId} FAQ index`),
      toolCalls: agent.actions.map((a) => ({ name: a.type, status: 'ok', summary: a.label })),
    };
    this.state.logs.unshift(log);
    this.chargeAiUsage(locationId, 4, `Voice AI Test Call: ${agent.name}`);
    this.flushSync();
    return { agent, log };
  }

  public updateVoiceAgent(
    locationId: string,
    id: string,
    patch: Partial<
      Pick<
        CrmVoiceAiAgent,
        'name' | 'businessName' | 'direction' | 'voiceName' | 'language' | 'speed' | 'initialMessage' | 'promptMode' | 'systemPrompt' | 'knowledgeBaseIds' | 'actions' | 'phoneNumber' | 'workingHours' | 'status'
      >
    >
  ): CrmVoiceAiAgent | null {
    this.ensureSeeded(locationId);
    const agent = this.state.voiceAgents.find((v) => v.locationId === locationId && v.id === id);
    if (!agent) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) agent.name = patch.name.trim();
    if (typeof patch.businessName === 'string') agent.businessName = patch.businessName;
    if (patch.direction) agent.direction = patch.direction;
    if (typeof patch.voiceName === 'string') agent.voiceName = patch.voiceName;
    if (patch.language) agent.language = patch.language;
    if (typeof patch.speed === 'number') agent.speed = patch.speed;
    if (typeof patch.initialMessage === 'string') agent.initialMessage = patch.initialMessage;
    if (patch.promptMode) agent.promptMode = patch.promptMode;
    if (typeof patch.systemPrompt === 'string') agent.systemPrompt = patch.systemPrompt;
    if (Array.isArray(patch.knowledgeBaseIds)) agent.knowledgeBaseIds = patch.knowledgeBaseIds;
    if (Array.isArray(patch.actions)) agent.actions = patch.actions;
    if (typeof patch.phoneNumber === 'string') agent.phoneNumber = patch.phoneNumber;
    if (typeof patch.workingHours === 'string') agent.workingHours = patch.workingHours;
    if (patch.status) agent.status = patch.status;
    agent.updatedAt = new Date().toISOString();
    this.flushSync();
    return agent;
  }

  public deleteVoiceAgent(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const before = this.state.voiceAgents.length;
    this.state.voiceAgents = this.state.voiceAgents.filter(
      (v) => !(v.locationId === locationId && v.id === id)
    );
    if (this.state.voiceAgents.length === before) return false;
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // CONVERSATION AI
  // ==========================================================================
  public getConversationAiOverview(locationId: string): {
    agents: CrmConversationAiAgent[];
    sessions: CrmConversationAiSession[];
    kpis: {
      totalUniqueContacts: number;
      totalActionsTriggered: number;
      totalAppointmentsBooked: number;
      timeSavedMinutes: number;
      totalMessages: number;
      avgMessagesPerContact: number;
    };
  } {
    this.ensureSeeded(locationId);
    const agents = this.state.conversationAgents.filter((c) => c.locationId === locationId);
    const sessions = this.state.conversationSessions.filter((s) => s.locationId === locationId);
    const totalUniqueContacts = agents.reduce((a, c) => a + c.totalContacts, 0);
    const totalActionsTriggered = agents.reduce((a, c) => a + c.totalActions, 0);
    const totalAppointmentsBooked = agents.reduce((a, c) => a + c.totalAppointments, 0);
    const totalMessages = agents.reduce((a, c) => a + c.totalMessages, 0);
    const avgMessagesPerContact =
      totalUniqueContacts > 0 ? Number((totalMessages / totalUniqueContacts).toFixed(1)) : 0;

    return {
      agents,
      sessions,
      kpis: {
        totalUniqueContacts,
        totalActionsTriggered,
        totalAppointmentsBooked,
        timeSavedMinutes: totalMessages * 2,
        totalMessages,
        avgMessagesPerContact,
      },
    };
  }

  public createConversationAgent(
    locationId: string,
    input: Partial<CrmConversationAiAgent> & { name: string }
  ): CrmConversationAiAgent {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const validChannels: ConversationAiChannel[] = Array.isArray(input.channels)
      ? input.channels.filter((ch): ch is ConversationAiChannel =>
          CONVERSATION_AI_CHANNELS.includes(ch as ConversationAiChannel)
        )
      : ['sms', 'whatsapp', 'live_chat'];
    const agent: CrmConversationAiAgent = {
      id: makeId('ca'),
      locationId,
      name: input.name.trim(),
      direction: input.direction === 'outbound' ? 'outbound' : 'inbound',
      mode:
        input.mode === 'off' || input.mode === 'auto_pilot' || input.mode === 'suggestive'
          ? input.mode
          : 'suggestive',
      channels: validChannels.length > 0 ? validChannels : ['sms'],
      knowledgeBaseIds: Array.isArray(input.knowledgeBaseIds) ? input.knowledgeBaseIds : [],
      systemPrompt: input.systemPrompt || 'Answer incoming messages helpfully and book appointments.',
      replyDelaySec: typeof input.replyDelaySec === 'number' ? Math.max(0, input.replyDelaySec) : 5,
      maxMessages: typeof input.maxMessages === 'number' ? Math.max(1, input.maxMessages) : 12,
      pauseOnHumanReply: input.pauseOnHumanReply !== false,
      bookCalendarEnabled: Boolean(input.bookCalendarEnabled),
      totalContacts: 0,
      totalActions: 0,
      totalAppointments: 0,
      totalMessages: 0,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.state.conversationAgents.unshift(agent);
    this.flushSync();
    return agent;
  }

  public updateConversationAgent(
    locationId: string,
    agentId: string,
    patch: Partial<
      Pick<
        CrmConversationAiAgent,
        'name' | 'direction' | 'mode' | 'channels' | 'knowledgeBaseIds' | 'systemPrompt' | 'replyDelaySec' | 'maxMessages' | 'pauseOnHumanReply' | 'bookCalendarEnabled' | 'status'
      >
    >
  ): CrmConversationAiAgent | null {
    this.ensureSeeded(locationId);
    const agent = this.state.conversationAgents.find(
      (c) => c.locationId === locationId && c.id === agentId
    );
    if (!agent) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) agent.name = patch.name.trim();
    if (patch.direction === 'inbound' || patch.direction === 'outbound') {
      agent.direction = patch.direction;
    }
    if (patch.mode === 'off' || patch.mode === 'suggestive' || patch.mode === 'auto_pilot') {
      agent.mode = patch.mode;
    }
    if (Array.isArray(patch.channels)) {
      const valid = patch.channels.filter((ch): ch is ConversationAiChannel =>
        CONVERSATION_AI_CHANNELS.includes(ch as ConversationAiChannel)
      );
      if (valid.length > 0) agent.channels = valid;
    }
    if (Array.isArray(patch.knowledgeBaseIds)) agent.knowledgeBaseIds = patch.knowledgeBaseIds;
    if (typeof patch.systemPrompt === 'string') agent.systemPrompt = patch.systemPrompt;
    if (typeof patch.replyDelaySec === 'number') agent.replyDelaySec = Math.max(0, patch.replyDelaySec);
    if (typeof patch.maxMessages === 'number') agent.maxMessages = Math.max(1, patch.maxMessages);
    if (typeof patch.pauseOnHumanReply === 'boolean') agent.pauseOnHumanReply = patch.pauseOnHumanReply;
    if (typeof patch.bookCalendarEnabled === 'boolean') agent.bookCalendarEnabled = patch.bookCalendarEnabled;
    if (patch.status) agent.status = patch.status;
    agent.updatedAt = new Date().toISOString();
    this.flushSync();
    return agent;
  }

  public updateConversationAgentMode(
    locationId: string,
    agentId: string,
    mode: ConversationAiMode
  ): CrmConversationAiAgent | null {
    this.ensureSeeded(locationId);
    const agent = this.state.conversationAgents.find(
      (c) => c.locationId === locationId && c.id === agentId
    );
    if (!agent) return null;
    agent.mode = mode;
    agent.updatedAt = new Date().toISOString();
    this.flushSync();
    return agent;
  }

  public deleteConversationAgent(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const before = this.state.conversationAgents.length;
    this.state.conversationAgents = this.state.conversationAgents.filter(
      (c) => !(c.locationId === locationId && c.id === id)
    );
    if (this.state.conversationAgents.length === before) return false;
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // KNOWLEDGE BASE + KB GAPS + AI SEARCH
  // ==========================================================================
  public listKnowledgeBases(locationId: string): CrmKnowledgeBase[] {
    this.ensureSeeded(locationId);
    return this.state.knowledgeBases.filter((kb) => kb.locationId === locationId);
  }

  public createKnowledgeBase(
    locationId: string,
    input: { name: string; description?: string }
  ): CrmKnowledgeBase {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const kb: CrmKnowledgeBase = {
      id: makeId('kb'),
      locationId,
      name: input.name.trim(),
      description: input.description || '',
      sources: [],
      faqs: [],
      gaps: [],
      createdAt: now,
      updatedAt: now,
    };
    this.state.knowledgeBases.unshift(kb);
    this.flushSync();
    return kb;
  }

  public updateKnowledgeBase(
    locationId: string,
    kbId: string,
    patch: { name?: string; description?: string }
  ): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) kb.name = patch.name.trim();
    if (typeof patch.description === 'string') kb.description = patch.description;
    kb.updatedAt = new Date().toISOString();
    this.flushSync();
    return kb;
  }

  public deleteKnowledgeBase(locationId: string, kbId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.knowledgeBases.findIndex((k) => k.locationId === locationId && k.id === kbId);
    if (idx === -1) return false;
    this.state.knowledgeBases.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public updateKbSource(
    locationId: string,
    kbId: string,
    sourceId: string,
    patch: { title?: string; contentOrUrl?: string; type?: 'url' | 'sitemap' | 'text' | 'file' }
  ): { kb?: CrmKnowledgeBase; error?: string } {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return { error: 'not_found' };
    const src = kb.sources.find((s) => s.id === sourceId);
    if (!src) return { error: 'not_found' };
    const nextType = patch.type ?? src.type;
    const nextContent =
      typeof patch.contentOrUrl === 'string' && patch.contentOrUrl.trim()
        ? patch.contentOrUrl.trim()
        : src.contentOrUrl;
    if ((nextType === 'url' || nextType === 'sitemap') && !isSafeHttpUrl(nextContent)) {
      return { error: 'unsafe_url' };
    }
    src.type = nextType;
    src.contentOrUrl = nextContent;
    if (typeof patch.title === 'string' && patch.title.trim()) src.title = patch.title.trim();
    src.updatedAt = new Date().toISOString();
    kb.updatedAt = src.updatedAt;
    this.flushSync();
    return { kb };
  }

  public deleteKbSource(locationId: string, kbId: string, sourceId: string): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    const before = kb.sources.length;
    kb.sources = kb.sources.filter((s) => s.id !== sourceId);
    if (kb.sources.length === before) return null;
    kb.updatedAt = new Date().toISOString();
    this.flushSync();
    return kb;
  }

  public updateKbFaq(
    locationId: string,
    kbId: string,
    faqId: string,
    patch: { question?: string; answer?: string }
  ): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    const faq = kb.faqs.find((f) => f.id === faqId);
    if (!faq) return null;
    if (typeof patch.question === 'string' && patch.question.trim()) faq.question = patch.question.trim();
    if (typeof patch.answer === 'string' && patch.answer.trim()) faq.answer = patch.answer.trim();
    faq.updatedAt = new Date().toISOString();
    kb.updatedAt = faq.updatedAt;
    this.flushSync();
    return kb;
  }

  public deleteKbFaq(locationId: string, kbId: string, faqId: string): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    const before = kb.faqs.length;
    kb.faqs = kb.faqs.filter((f) => f.id !== faqId);
    if (kb.faqs.length === before) return null;
    kb.updatedAt = new Date().toISOString();
    this.flushSync();
    return kb;
  }

  public addKbSource(
    locationId: string,
    kbId: string,
    input: { type: 'url' | 'sitemap' | 'text' | 'file'; title: string; contentOrUrl: string }
  ): { kb?: CrmKnowledgeBase; error?: string } {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return { error: 'not_found' };
    if (input.type === 'url' || input.type === 'sitemap') {
      if (!isSafeHttpUrl(input.contentOrUrl.trim())) {
        return { error: 'unsafe_url' };
      }
    }
    const now = new Date().toISOString();
    kb.sources.unshift({
      id: makeId('src'),
      type: input.type,
      title: input.title.trim() || input.contentOrUrl.trim(),
      contentOrUrl: input.contentOrUrl.trim(),
      status: 'indexed',
      updatedAt: now,
    });
    kb.updatedAt = now;
    this.flushSync();
    return { kb };
  }

  public addKbFaq(
    locationId: string,
    kbId: string,
    question: string,
    answer: string
  ): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    const now = new Date().toISOString();
    kb.faqs.unshift({
      id: makeId('faq'),
      question: question.trim(),
      answer: answer.trim(),
      updatedAt: now,
    });
    kb.updatedAt = now;
    this.flushSync();
    return kb;
  }

  public resolveKbGapToFaq(
    locationId: string,
    kbId: string,
    gapId: string,
    answer: string
  ): CrmKnowledgeBase | null {
    this.ensureSeeded(locationId);
    const kb = this.state.knowledgeBases.find((k) => k.locationId === locationId && k.id === kbId);
    if (!kb) return null;
    const gap = kb.gaps.find((g) => g.id === gapId);
    if (!gap) return null;
    gap.resolved = true;
    const now = new Date().toISOString();
    kb.faqs.unshift({
      id: makeId('faq'),
      question: gap.question,
      answer: answer.trim() || 'Resolved by team administrator.',
      updatedAt: now,
    });
    kb.updatedAt = now;
    this.flushSync();
    return kb;
  }

  public searchKnowledgeBases(
    locationId: string,
    query: string
  ): { answer: string; matches: Array<{ kbName: string; title: string; snippet: string }> } {
    this.ensureSeeded(locationId);
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const kbs = this.state.knowledgeBases.filter((k) => k.locationId === locationId);
    const matches: Array<{ kbName: string; title: string; snippet: string }> = [];

    for (const kb of kbs) {
      for (const faq of kb.faqs) {
        const hay = `${faq.question} ${faq.answer}`.toLowerCase();
        if (terms.length === 0 || terms.some((t) => hay.includes(t))) {
          matches.push({ kbName: kb.name, title: faq.question, snippet: faq.answer });
        }
      }
      for (const src of kb.sources) {
        const hay = `${src.title} ${src.contentOrUrl}`.toLowerCase();
        if (terms.some((t) => hay.includes(t))) {
          matches.push({ kbName: kb.name, title: src.title, snippet: src.contentOrUrl });
        }
      }
    }

    const answer =
      matches.length > 0
        ? `Based on ${matches.length} Knowledge Base match(es): ${matches[0].snippet}`
        : 'No matching articles found. Consider adding a new FAQ entry.';
    return { answer, matches: matches.slice(0, 8) };
  }

  // ==========================================================================
  // AGENT TEMPLATES (1-CLICK INSTALL)
  // ==========================================================================
  public installTemplate(
    locationId: string,
    templateId: string
  ): { kind: 'voice_ai' | 'conversation_ai'; agent: CrmVoiceAiAgent | CrmConversationAiAgent } | null {
    const tpl = AGENT_TEMPLATES_CATALOG.find((t) => t.id === templateId);
    if (!tpl) return null;
    if (tpl.kind === 'voice_ai') {
      const agent = this.createVoiceAgent(locationId, {
        name: tpl.name,
        systemPrompt: tpl.defaultPrompt,
      });
      return { kind: 'voice_ai', agent };
    }
    const agent = this.createConversationAgent(locationId, {
      name: tpl.name,
      systemPrompt: tpl.defaultPrompt,
      mode: 'suggestive',
      channels: ['sms', 'whatsapp', 'live_chat'],
      bookCalendarEnabled: true,
    });
    return { kind: 'conversation_ai', agent };
  }

  // ==========================================================================
  // CONTENT AI
  // ==========================================================================
  public listContentAi(
    locationId: string,
    filter: { kind?: 'text' | 'image'; source?: ContentAiSource }
  ): { items: CrmContentAiItem[]; totalWords: number; wordsPerDay: number } {
    this.ensureSeeded(locationId);
    const all = this.state.contentItems.filter((i) => i.locationId === locationId);
    const filtered = all.filter((item) => {
      if (filter.kind && item.kind !== filter.kind) return false;
      if (filter.source && filter.source !== 'all' && item.source !== filter.source) return false;
      return true;
    });
    const totalWords = all.reduce((a, i) => a + i.wordCount, 0);
    return {
      items: filtered,
      totalWords,
      wordsPerDay: Math.max(10, Math.round(totalWords / 7)),
    };
  }

  public updateContentAi(
    locationId: string,
    id: string,
    patch: { prompt?: string; content?: string; source?: Exclude<ContentAiSource, 'all'> }
  ): CrmContentAiItem | null {
    this.ensureSeeded(locationId);
    const item = this.state.contentItems.find((i) => i.locationId === locationId && i.id === id);
    if (!item) return null;
    if (typeof patch.prompt === 'string' && patch.prompt.trim()) item.prompt = patch.prompt.trim();
    if (typeof patch.content === 'string') {
      item.content = patch.content;
      item.wordCount = patch.content.split(/\s+/).filter(Boolean).length * Math.max(1, item.variations);
    }
    if (patch.source) item.source = patch.source;
    this.flushSync();
    return item;
  }

  public deleteContentAi(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.contentItems.findIndex((i) => i.locationId === locationId && i.id === id);
    if (idx === -1) return false;
    this.state.contentItems.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public async generateContentAiWithLlm(
    locationId: string,
    input: {
      kind: 'text' | 'image';
      source: Exclude<ContentAiSource, 'all'>;
      prompt: string;
      variations?: number;
      skipSpendCharge?: boolean;
    }
  ): Promise<CrmContentAiItem> {
    const item = this.generateContentAi(locationId, input);
    if (input.kind === 'text') {
      try {
        const llm = await executeLlmPrompt({
          provider: 'auto',
          systemInstruction: `Generate concise, high-converting ${input.source} marketing copy directly matching the user language. Return only the copy text.`,
          prompt: input.prompt,
        });
        if (llm.liveApiUsed && llm.output.trim()) {
          item.content = llm.output.trim();
          item.wordCount = item.content.split(/\s+/).filter(Boolean).length * item.variations;
          this.flushSync();
        }
      } catch {
        // Keep local deterministic fallback when live LLM is unavailable
      }
    }
    return item;
  }

  public generateContentAi(
    locationId: string,
    input: {
      kind: 'text' | 'image';
      source: Exclude<ContentAiSource, 'all'>;
      prompt: string;
      variations?: number;
      skipSpendCharge?: boolean;
    }
  ): CrmContentAiItem {
    this.ensureSeeded(locationId);
    const variations = Math.max(1, Math.min(5, Math.round(input.variations ?? 2)));
    const content =
      input.kind === 'image'
        ? `Image prompt brief ready for Google Imagen 3 (zero watermark): ${input.prompt.trim()}`
        : `[${input.source.toUpperCase()}] ${input.prompt.trim()} — Ready-to-publish copy crafted for high engagement and clear conversion CTA.`;
    const wordCount = content.split(/\s+/).filter(Boolean).length * variations;
    const item: CrmContentAiItem = {
      id: makeId('cai'),
      locationId,
      kind: input.kind,
      source: input.source,
      prompt: input.prompt.trim(),
      content,
      variations,
      transactionId: `cnt_${crypto.randomBytes(4).toString('hex')}`,
      wordCount,
      createdAt: new Date().toISOString(),
    };
    this.state.contentItems.unshift(item);
    if (!input.skipSpendCharge) {
      this.chargeAiUsage(locationId, input.kind === 'image' ? 5 : 1, `Content AI (${input.kind})`);
    }
    this.flushSync();
    return item;
  }

  // ==========================================================================
  // AGENT LOGS
  // ==========================================================================
  public listAgentLogs(
    locationId: string,
    filter: { product?: string; search?: string }
  ): CrmAgentLogEntry[] {
    this.ensureSeeded(locationId);
    const q = (filter.search || '').trim().toLowerCase();
    return this.state.logs.filter((l) => {
      if (l.locationId !== locationId) return false;
      if (filter.product && filter.product !== 'all' && l.product !== filter.product) return false;
      if (!q) return true;
      return (
        l.agentName.toLowerCase().includes(q) ||
        l.contactName.toLowerCase().includes(q) ||
        l.channel.toLowerCase().includes(q)
      );
    });
  }

  // ==========================================================================
  // AI USAGE & SPENDING LIMIT
  // ==========================================================================
  public getAiUsageOverview(locationId: string, period: AiUsagePeriod = '30d'): CrmAiUsageOverview {
    this.ensureSeeded(locationId);
    const wallet = crmStore.getOrCreateLocationWallet(locationId);
    const convAgents = this.state.conversationAgents.filter((c) => c.locationId === locationId);
    const voiceAgents = this.state.voiceAgents.filter((v) => v.locationId === locationId);
    const managedAgents = this.state.managedAgents.filter((m) => m.locationId === locationId);
    const kbs = this.state.knowledgeBases.filter((k) => k.locationId === locationId);
    const logs = this.state.logs.filter((l) => l.locationId === locationId);

    const convSteps = [
      { id: 'c1', label: 'Create a conversation agent', done: convAgents.length > 0 },
      { id: 'c2', label: 'Attach a Knowledge Base', done: kbs.length > 0 },
      { id: 'c3', label: 'Connect SMS / WhatsApp / Live Chat', done: convAgents.some((c) => c.channels.length > 0) },
      { id: 'c4', label: 'Switch agent to Auto-Pilot', done: convAgents.some((c) => c.mode === 'auto_pilot') },
    ];
    const voiceSteps = [
      { id: 'v1', label: 'Create a voice agent', done: voiceAgents.length > 0 },
      { id: 'v2', label: 'Make a test call', done: voiceAgents.some((v) => v.testCallsCount > 0) },
      { id: 'v3', label: 'Answer your first real call', done: voiceAgents.some((v) => v.liveCallsCount > 0) },
    ];
    const managedSteps = [
      { id: 'm1', label: 'Create a managed agent', done: managedAgents.length > 0 },
      { id: 'm2', label: 'Configure CRM tools', done: managedAgents.some((m) => m.tools.length > 0) },
      { id: 'm3', label: 'Run first autonomous task', done: managedAgents.some((m) => m.runCount > 0) },
    ];

    const convDone = convSteps.filter((s) => s.done).length;
    const voiceDone = voiceSteps.filter((s) => s.done).length;
    const managedDone = managedSteps.filter((s) => s.done).length;
    const liveCount =
      (convDone === convSteps.length ? 1 : 0) +
      (voiceDone === voiceSteps.length ? 1 : 0) +
      (managedDone === managedSteps.length ? 1 : 0);

    const days = period === '1d' ? 1 : period === '7d' ? 7 : period === '90d' ? 30 : 14;
    const series = Array.from({ length: days }, (_, idx) => {
      const i = days - 1 - idx;
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const dayLogs = logs.filter((l) => l.timestamp.slice(0, 10) === d);
      const costCents = dayLogs.reduce((a, l) => a + l.costCents, 0) + ((i % 3) + 1) * 2;
      const tokens = dayLogs.reduce((a, l) => a + l.tokensUsed, 0) + ((i % 4) + 1) * 650;
      const events = dayLogs.length + (i % 3) + 1;
      return { date: d, costCents, tokens, events };
    });

    return {
      period,
      plan: wallet?.aiPlan ?? 'pay_per_use',
      balanceCents: wallet?.balanceCents ?? 0,
      spentMonthCents: wallet?.aiSpentMonthCents ?? 0,
      spendingLimitCents: wallet?.aiSpendingLimitCents ?? 15000,
      checklist: {
        conversationAi: { done: convDone, total: convSteps.length, steps: convSteps },
        voiceAi: { done: voiceDone, total: voiceSteps.length, steps: voiceSteps },
        managedAgents: { done: managedDone, total: managedSteps.length, steps: managedSteps },
        liveCount,
      },
      series,
    };
  }

  // ==========================================================================
  // AI STUDIO [BETA] — LET'S VIBE (CONNECTED TO TURBO-STATIC)
  // ==========================================================================
  public listStudioProjects(locationId: string): CrmAiStudioProject[] {
    this.ensureSeeded(locationId);
    return this.state.studioProjects.filter((p) => p.locationId === locationId);
  }

  public async generateStudioProject(
    locationId: string,
    input: { prompt: string; assetType: AiStudioAssetType; title?: string; skipSpendCharge?: boolean }
  ): Promise<CrmAiStudioProject> {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const title = (input.title || input.prompt.slice(0, 48)).trim() || 'AI Generated Asset';
    let headline =
      input.assetType === 'email_campaign'
        ? `Exclusive Campaign: ${title}`
        : `Accelerate Results With ${title}`;
    let subheadline = `Generated by AI Studio from prompt: ${input.prompt.trim()}`;

    try {
      const llm = await executeLlmPrompt({
        provider: 'auto',
        systemInstruction:
          'You are an AI Studio architect. Given a prompt, reply with a concise 1-line headline (no markdown).',
        prompt: input.prompt.trim(),
      });
      if (llm.liveApiUsed && llm.output.trim()) {
        const firstLine = llm.output.trim().split(/\r?\n/)[0]?.replace(/^["'#*\s]+|["']+$/g, '').trim();
        if (firstLine && firstLine.length >= 6) {
          headline = firstLine.slice(0, 120);
        }
      }
    } catch {
      // Offline deterministic fallback
    }

    let turboStaticSiteId: string | null = null;
    let turboStaticSynced = false;
    if (input.assetType === 'funnel' || input.assetType === 'website') {
      try {
        const res = await turboStaticBridge.createFunnel(locationId, {
          name: title,
          site_kind: input.assetType,
          headline,
          subheadline,
        });
        turboStaticSiteId = String(res.id || res.site_id || '');
        turboStaticSynced = Boolean(turboStaticSiteId);
      } catch {
        // Graceful local blueprint fallback when Turbo-Static service is offline
      }
    }

    const project: CrmAiStudioProject = {
      id: makeId('vibe'),
      locationId,
      title,
      assetType: input.assetType,
      prompt: input.prompt.trim(),
      palette: { primary: '#2563eb', secondary: '#0f172a', background: '#f8fafc' },
      headline,
      subheadline,
      sections: [
        { id: 's1', heading: 'Hero / Core Hook', body: headline },
        { id: 's2', heading: 'Value Proposition', body: input.prompt.trim() },
        { id: 's3', heading: 'Call To Action', body: 'Direct integration with CRM Contacts, Calendars & Workflows.' },
      ],
      structuredJson: {
        assetType: input.assetType,
        title,
        headline,
        turboStaticSiteId,
        generatedAt: now,
      },
      turboStaticSiteId,
      turboStaticSynced,
      status: 'draft',
      messages: [
        { id: makeId('vmsg'), role: 'user', text: input.prompt.trim(), createdAt: now },
        {
          id: makeId('vmsg'),
          role: 'assistant',
          text: turboStaticSynced
            ? `Created ${input.assetType} blueprint and synced directly to Turbo-Static (${turboStaticSiteId}).`
            : `Created ${input.assetType} blueprint locally (ready to sync to Turbo-Static when online).`,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.state.studioProjects.unshift(project);
    if (!input.skipSpendCharge) {
      this.chargeAiUsage(locationId, 3, `AI Studio (${input.assetType}): ${title}`);
    }
    this.flushSync();
    return project;
  }

  public iterateStudioProject(
    locationId: string,
    projectId: string,
    instruction: string
  ): CrmAiStudioProject | null {
    this.ensureSeeded(locationId);
    const project = this.state.studioProjects.find(
      (p) => p.locationId === locationId && p.id === projectId
    );
    if (!project) return null;
    const now = new Date().toISOString();
    const lower = instruction.toLowerCase();

    if (lower.includes('emerald') || lower.includes('green') || lower.includes('verde')) {
      project.palette = { primary: '#059669', secondary: '#064e3b', background: '#ecfdf5' };
    } else if (lower.includes('indigo') || lower.includes('purple') || lower.includes('roxo')) {
      project.palette = { primary: '#4f46e5', secondary: '#1e1b4b', background: '#eef2ff' };
    } else if (lower.includes('headline') || lower.includes('titulo') || lower.includes('titular')) {
      project.headline = instruction.replace(/^(trocar|cambiar|change)\s+(a\s+|el\s+|the\s+)?(headline|titulo|titular)\s*[:para to-]*/i, '').trim() || project.headline;
    }

    project.sections.push({
      id: makeId('s'),
      heading: 'Refined Section',
      body: instruction.trim(),
    });
    project.messages.push(
      { id: makeId('vmsg'), role: 'user', text: instruction.trim(), createdAt: now },
      {
        id: makeId('vmsg'),
        role: 'assistant',
        text: 'Updated layout, palette and structured blueprint based on your feedback.',
        createdAt: now,
      }
    );
    project.updatedAt = now;
    this.chargeAiUsage(locationId, 1, `AI Studio Iteration: ${project.title}`);
    this.flushSync();
    return project;
  }

  public updateStudioProject(
    locationId: string,
    projectId: string,
    patch: { title?: string; headline?: string; subheadline?: string; status?: 'draft' | 'published' }
  ): CrmAiStudioProject | null {
    this.ensureSeeded(locationId);
    const project = this.state.studioProjects.find(
      (p) => p.locationId === locationId && p.id === projectId
    );
    if (!project) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) project.title = patch.title.trim();
    if (typeof patch.headline === 'string') project.headline = patch.headline;
    if (typeof patch.subheadline === 'string') project.subheadline = patch.subheadline;
    if (patch.status === 'draft' || patch.status === 'published') project.status = patch.status;
    project.updatedAt = new Date().toISOString();
    this.flushSync();
    return project;
  }

  public deleteStudioProject(locationId: string, projectId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.studioProjects.findIndex(
      (p) => p.locationId === locationId && p.id === projectId
    );
    if (idx === -1) return false;
    this.state.studioProjects.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public publishStudioProject(locationId: string, projectId: string): CrmAiStudioProject | null {
    this.ensureSeeded(locationId);
    const project = this.state.studioProjects.find(
      (p) => p.locationId === locationId && p.id === projectId
    );
    if (!project) return null;
    project.status = 'published';
    project.updatedAt = new Date().toISOString();
    this.flushSync();
    return project;
  }
}

export const crmS09Store = new CrmS09Store();
