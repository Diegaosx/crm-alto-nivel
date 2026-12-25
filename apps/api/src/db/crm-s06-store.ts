import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CONVERSATION_CHANNELS,
  ConversationBulkOperation,
  ConversationChannel,
  CrmConversationMessage,
  CrmConversationThread,
  CrmConversationsAnalytics,
  CrmConversationsSettings,
  CrmManualAction,
  CrmSnippet,
  CrmTriggerLink,
  InboxQuickTab,
  InboxScope,
  ManualActionOutcome,
  ManualActionType,
  MessageDirection,
  SlaStatus,
} from '@kore-base/shared';

interface S06State {
  threads: CrmConversationThread[];
  messages: CrmConversationMessage[];
  manualActions: CrmManualAction[];
  snippets: CrmSnippet[];
  triggerLinks: CrmTriggerLink[];
  settings: CrmConversationsSettings[];
  seededLocations: string[];
}

const DATA_DIR = env.DATA_DIR;
const STORE_FILE = path.join(DATA_DIR, 'crm-s06-store.json');

function emptyState(): S06State {
  return {
    threads: [],
    messages: [],
    manualActions: [],
    snippets: [],
    triggerLinks: [],
    settings: [],
    seededLocations: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function makeShortCode(): string {
  return crypto.randomBytes(4).toString('base64url').slice(0, 6);
}

export class CrmS06Store {
  private readonly storeFile: string;
  private state: S06State = emptyState();
  private loaded = false;

  constructor(storeFile = STORE_FILE) {
    this.storeFile = storeFile;
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    try {
      if (fs.existsSync(this.storeFile)) {
        const raw = fs.readFileSync(this.storeFile, 'utf8');
        const parsed = JSON.parse(raw) as Partial<S06State>;
        this.state = {
          threads: Array.isArray(parsed.threads) ? parsed.threads : [],
          messages: Array.isArray(parsed.messages) ? parsed.messages : [],
          manualActions: Array.isArray(parsed.manualActions) ? parsed.manualActions : [],
          snippets: Array.isArray(parsed.snippets) ? parsed.snippets : [],
          triggerLinks: Array.isArray(parsed.triggerLinks) ? parsed.triggerLinks : [],
          settings: Array.isArray(parsed.settings) ? parsed.settings : [],
          seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
        };
      }
    } catch {
      this.state = emptyState();
    } finally {
      this.loaded = true;
    }
  }

  public async initializeFromPostgres() {
    // SEC-06 (Crit-2): Always load local disk state before delegating to PG coordinator
    // so local_json mode never wipes persisted threads/messages by prematurely setting loaded=true.
    this.ensureLoaded();
    const result = await pgModulePersistence.initializeStore<S06State>({
      storeKey: 'crm_s06',
      legacyFilePath: this.storeFile,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({
        threads: Array.isArray(parsed.threads) ? parsed.threads : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        manualActions: Array.isArray(parsed.manualActions) ? parsed.manualActions : [],
        snippets: Array.isArray(parsed.snippets) ? parsed.snippets : [],
        triggerLinks: Array.isArray(parsed.triggerLinks) ? parsed.triggerLinks : [],
        settings: Array.isArray(parsed.settings) ? parsed.settings : [],
        seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
      }),
    });
    this.loaded = true;
    return result;
  }

  public async flushToPostgres(): Promise<boolean> {
    if (!this.loaded) return false;
    return pgModulePersistence.flushNow('crm_s06', this.state);
  }

  public flushSync(): void {
    if (!this.loaded) return;
    if (!pgDriver.isActive()) {
      try {
        const dir = path.dirname(this.storeFile);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        const tmp = `${this.storeFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, this.storeFile);
      } catch {
        // ignore disk errors in constrained environments
      }
    }
    pgModulePersistence.scheduleSave('crm_s06', this.state);
  }

  public resetForTest(clearDisk = false): void {
    this.state = emptyState();
    this.loaded = true;
    if (clearDisk && fs.existsSync(this.storeFile)) {
      try {
        fs.unlinkSync(this.storeFile);
      } catch {
        // ignore
      }
    }
  }

  private ensureSeeded(locationId: string): void {
    this.ensureLoaded();
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);

    const now = Date.now();
    const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

    const t1 = makeId('thr');
    const t2 = makeId('thr');
    const t3 = makeId('thr');
    const t4 = makeId('thr');

    this.state.threads.push(
      {
        id: t1,
        locationId,
        contactId: 'cnt_seed_taylor',
        contactName: 'Taylor Reynolds',
        contactEmail: 'taylor.reynolds@example.com',
        contactPhone: '+15552340011',
        assignedTo: 'sales@crm.local',
        followers: ['manager@crm.local'],
        channels: ['whatsapp', 'sms', 'voice_call', 'internal_comment'],
        lastChannel: 'whatsapp',
        lastDirection: 'inbound',
        lastMessagePreview: 'Can we move the Discovery Call to Thursday afternoon?',
        lastMessageAt: isoAgo(12),
        unreadCount: 2,
        starred: true,
        archived: false,
        slaStatus: 'warning',
        tags: ['vip', 'hot-lead'],
        dndEnabled: false,
        activeWorkflows: ['Discovery Call Confirmation', 'Lead Nurture 7-Day'],
        createdAt: isoAgo(180),
        updatedAt: isoAgo(12),
      },
      {
        id: t2,
        locationId,
        contactId: 'cnt_seed_jordan',
        contactName: 'Jordan Mendes',
        contactEmail: 'jordan.mendes@example.com',
        contactPhone: '+5511999990022',
        assignedTo: null,
        followers: [],
        channels: ['live_chat', 'email'],
        lastChannel: 'live_chat',
        lastDirection: 'inbound',
        lastMessagePreview: 'Hi! I saw your pricing page on Turbo-Static and have a question.',
        lastMessageAt: isoAgo(38),
        unreadCount: 1,
        starred: false,
        archived: false,
        slaStatus: 'breached',
        tags: ['turbo-static-chat', 'pricing'],
        dndEnabled: false,
        activeWorkflows: ['Live Chat Auto-Reply'],
        createdAt: isoAgo(95),
        updatedAt: isoAgo(38),
      },
      {
        id: t3,
        locationId,
        contactId: 'cnt_seed_camila',
        contactName: 'Camila Duarte',
        contactEmail: 'camila@example.com',
        contactPhone: '+5521988880033',
        assignedTo: 'sales@crm.local',
        followers: [],
        channels: ['email', 'payment'],
        lastChannel: 'payment',
        lastDirection: 'outbound',
        lastMessagePreview: 'Invoice #1042 sent ($1,490.00)',
        lastMessageAt: isoAgo(240),
        unreadCount: 0,
        starred: false,
        archived: false,
        slaStatus: 'ok',
        tags: ['proposal-sent'],
        dndEnabled: false,
        activeWorkflows: ['Invoice Follow-up'],
        createdAt: isoAgo(1440),
        updatedAt: isoAgo(240),
      },
      {
        id: t4,
        locationId,
        contactId: 'cnt_seed_lucas',
        contactName: 'Lucas Silva',
        contactEmail: 'lucas@example.com',
        contactPhone: '+15557778899',
        assignedTo: 'support@crm.local',
        followers: [],
        channels: ['ig_dm', 'review'],
        lastChannel: 'ig_dm',
        lastDirection: 'inbound',
        lastMessagePreview: 'Loved the onboarding walkthrough, thanks!',
        lastMessageAt: isoAgo(420),
        unreadCount: 0,
        starred: true,
        archived: false,
        slaStatus: 'ok',
        tags: ['promoter'],
        dndEnabled: false,
        activeWorkflows: ['Review Request Sequence'],
        createdAt: isoAgo(2200),
        updatedAt: isoAgo(420),
      }
    );

    this.state.messages.push(
      {
        id: makeId('msg'),
        locationId,
        threadId: t1,
        channel: 'sms',
        direction: 'outbound',
        status: 'delivered',
        body: 'Hi Taylor! Thanks for requesting a demo. Does tomorrow at 2 PM work?',
        authorName: 'Sales Team',
        authorEmail: 'sales@crm.local',
        createdAt: isoAgo(150),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t1,
        channel: 'voice_call',
        direction: 'outbound',
        status: 'delivered',
        body: 'Outbound Discovery Call completed.',
        authorName: 'Sales Team',
        durationSeconds: 184,
        transcript: 'Discussed multi-location setup, calendar sync, and pricing tiers.',
        createdAt: isoAgo(95),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t1,
        channel: 'internal_comment',
        direction: 'internal',
        status: 'read',
        body: '@manager Lead requested Enterprise SLA addendum before closing.',
        authorName: 'Sales Team',
        authorEmail: 'sales@crm.local',
        createdAt: isoAgo(60),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t1,
        channel: 'whatsapp',
        direction: 'inbound',
        status: 'read',
        body: 'Can we move the Discovery Call to Thursday afternoon?',
        authorName: 'Taylor Reynolds',
        createdAt: isoAgo(12),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t2,
        channel: 'live_chat',
        direction: 'inbound',
        status: 'delivered',
        body: 'Hi! I saw your pricing page on Turbo-Static and have a question.',
        authorName: 'Jordan Mendes',
        createdAt: isoAgo(38),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t3,
        channel: 'email',
        direction: 'outbound',
        status: 'opened',
        subject: 'Your Growth Plan Proposal',
        body: 'Hi Camila, attached is the complete breakdown for your team rollout.',
        authorName: 'Sales Team',
        authorEmail: 'sales@crm.local',
        createdAt: isoAgo(320),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t3,
        channel: 'payment',
        direction: 'outbound',
        status: 'sent',
        body: 'Invoice #1042 sent ($1,490.00)',
        authorName: 'Billing Bot',
        paymentAmountCents: 149000,
        createdAt: isoAgo(240),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t4,
        channel: 'review',
        direction: 'inbound',
        status: 'read',
        body: 'Smooth migration and super responsive support team.',
        authorName: 'Lucas Silva',
        reviewRating: 5,
        createdAt: isoAgo(480),
      },
      {
        id: makeId('msg'),
        locationId,
        threadId: t4,
        channel: 'ig_dm',
        direction: 'inbound',
        status: 'read',
        body: 'Loved the onboarding walkthrough, thanks!',
        authorName: 'Lucas Silva',
        createdAt: isoAgo(420),
      }
    );

    this.state.manualActions.push(
      {
        id: makeId('ma'),
        locationId,
        workflowName: 'Speed to Lead 5-Min',
        contactId: 'cnt_seed_taylor',
        contactName: 'Taylor Reynolds',
        contactPhone: '+15552340011',
        assignedTo: 'sales@crm.local',
        type: 'call',
        status: 'pending',
        notes: 'Confirm Thursday availability and share calendar link.',
        dateAdded: isoAgo(45),
        completedAt: null,
      },
      {
        id: makeId('ma'),
        locationId,
        workflowName: 'Pricing Follow-up',
        contactId: 'cnt_seed_jordan',
        contactName: 'Jordan Mendes',
        contactPhone: '+5511999990022',
        assignedTo: 'sales@crm.local',
        type: 'sms',
        status: 'pending',
        notes: 'Send comparison sheet snippet.',
        dateAdded: isoAgo(30),
        completedAt: null,
      },
      {
        id: makeId('ma'),
        locationId,
        workflowName: 'Renewal Check-in',
        contactId: 'cnt_seed_camila',
        contactName: 'Camila Duarte',
        contactPhone: '+5521988880033',
        assignedTo: 'support@crm.local',
        type: 'call',
        status: 'answered',
        notes: 'Confirmed invoice receipt.',
        dateAdded: isoAgo(300),
        completedAt: isoAgo(260),
      }
    );

    this.state.snippets.push(
      {
        id: makeId('snp'),
        locationId,
        name: 'Quick Booking Reply',
        folder: 'Sales',
        type: 'text',
        subject: '',
        body: 'Hi {{contact.first_name}}, here is our link to pick a time that works best: /widget/booking/discovery-call',
        usageCount: 14,
        createdAt: isoAgo(2000),
        updatedAt: isoAgo(300),
      },
      {
        id: makeId('snp'),
        locationId,
        name: 'Proposal Follow-up Email',
        folder: 'Sales',
        type: 'email',
        subject: 'Quick check-in on your proposal, {{contact.first_name}}',
        body: 'Hello {{contact.first_name}},\n\nJust checking if you had any questions about the proposal sent by {{location.name}}.\n\nBest,\n{{user.name}}',
        usageCount: 9,
        createdAt: isoAgo(1800),
        updatedAt: isoAgo(200),
      }
    );

    this.state.triggerLinks.push(
      {
        id: makeId('trk'),
        locationId,
        name: 'Book Discovery Call',
        shortCode: `dc${locationId.slice(-4).replace(/[^a-zA-Z0-9]/g, 'x')}`,
        targetUrl: 'https://example.com/widget/booking/discovery-call',
        clickCount: 27,
        uniqueContacts: 19,
        lastClickedAt: isoAgo(50),
        createdAt: isoAgo(3000),
        updatedAt: isoAgo(50),
      },
      {
        id: makeId('trk'),
        locationId,
        name: 'Pricing & Plans Page',
        shortCode: `pr${locationId.slice(-4).replace(/[^a-zA-Z0-9]/g, 'x')}`,
        targetUrl: 'https://example.com/pricing',
        clickCount: 41,
        uniqueContacts: 31,
        lastClickedAt: isoAgo(19),
        createdAt: isoAgo(2800),
        updatedAt: isoAgo(19),
      }
    );

    this.state.settings.push({
      locationId,
      slaTargetMinutes: 15,
      slaAlertEnabled: true,
      defaultReplyChannel: 'sms',
      soundNotifications: true,
      desktopNotifications: false,
      showSystemMessages: true,
      turboStaticChatEnabled: true,
      updatedAt: new Date().toISOString(),
    });

    this.flushSync();
  }

  // ==========================================================================
  // THREADS & MESSAGES
  // ==========================================================================

  public listThreads(
    locationId: string,
    filters: {
      scope?: InboxScope;
      quickTab?: InboxQuickTab;
      search?: string;
      channel?: string;
      direction?: string;
      assignedTo?: string;
      assignedToMatches?: string[];
      slaStatus?: string;
      tag?: string;
      currentUserEmail?: string;
    } = {}
  ): CrmConversationThread[] {
    this.ensureSeeded(locationId);
    const scope = filters.scope || 'team_inbox';
    const quickTab = filters.quickTab || 'all';
    const search = (filters.search || '').trim().toLowerCase();
    const allowedOwners =
      filters.assignedToMatches && filters.assignedToMatches.length > 0
        ? new Set(filters.assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean))
        : null;

    return this.state.threads
      .filter((t) => t.locationId === locationId && !t.archived)
      .filter((t) => {
        if (allowedOwners) {
          return Boolean(t.assignedTo && allowedOwners.has(t.assignedTo.trim().toLowerCase()));
        }
        return true;
      })
      .filter((t) => {
        if (scope === 'my_inbox' && filters.currentUserEmail) {
          return t.assignedTo === filters.currentUserEmail;
        }
        if (scope === 'unassigned') return !t.assignedTo;
        return true;
      })
      .filter((t) => {
        if (quickTab === 'unread') return t.unreadCount > 0;
        if (quickTab === 'starred') return t.starred;
        return true;
      })
      .filter((t) => {
        if (filters.channel && filters.channel !== 'all') {
          return t.channels.includes(filters.channel as ConversationChannel);
        }
        return true;
      })
      .filter((t) => {
        if (filters.direction && filters.direction !== 'all') {
          return t.lastDirection === filters.direction;
        }
        return true;
      })
      .filter((t) => {
        if (filters.assignedTo && filters.assignedTo !== 'all') {
          if (filters.assignedTo === 'unassigned') return !t.assignedTo;
          return t.assignedTo === filters.assignedTo;
        }
        return true;
      })
      .filter((t) => {
        if (filters.slaStatus && filters.slaStatus !== 'all') {
          return t.slaStatus === filters.slaStatus;
        }
        return true;
      })
      .filter((t) => {
        if (filters.tag && filters.tag.trim()) {
          const target = filters.tag.trim().toLowerCase();
          return t.tags.some((tg) => tg.toLowerCase().includes(target));
        }
        return true;
      })
      .filter((t) => {
        if (!search) return true;
        return (
          t.contactName.toLowerCase().includes(search) ||
          t.contactEmail.toLowerCase().includes(search) ||
          t.contactPhone.toLowerCase().includes(search) ||
          t.lastMessagePreview.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
  }

  public getThreadWithMessages(
    locationId: string,
    threadId: string
  ): { thread: CrmConversationThread; messages: CrmConversationMessage[] } | null {
    this.ensureSeeded(locationId);
    const thread = this.state.threads.find(
      (t) => t.locationId === locationId && t.id === threadId
    );
    if (!thread) return null;
    const messages = this.state.messages
      .filter((m) => m.locationId === locationId && m.threadId === threadId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return { thread, messages };
  }

  public composeNewThread(
    locationId: string,
    input: {
      contactName: string;
      contactEmail?: string;
      contactPhone?: string;
      channel: ConversationChannel;
      subject?: string;
      body: string;
      authorName: string;
      authorEmail?: string;
      assignedTo?: string | null;
      tag?: string;
    }
  ): { thread: CrmConversationThread; message: CrmConversationMessage } {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const existing = input.contactEmail
      ? this.state.threads.find(
          (t) =>
            t.locationId === locationId &&
            t.contactEmail.toLowerCase() === input.contactEmail!.toLowerCase()
        )
      : undefined;

    if (existing) {
      const msg = this.addMessage(locationId, existing.id, {
        channel: input.channel,
        direction: input.channel === 'internal_comment' ? 'internal' : 'outbound',
        subject: input.subject,
        body: input.body,
        authorName: input.authorName,
        authorEmail: input.authorEmail,
      });
      return { thread: existing, message: msg! };
    }

    const threadId = makeId('thr');
    const thread: CrmConversationThread = {
      id: threadId,
      locationId,
      contactId: makeId('cnt'),
      contactName: input.contactName.trim(),
      contactEmail: (input.contactEmail || '').trim(),
      contactPhone: (input.contactPhone || '').trim(),
      assignedTo: input.assignedTo ?? input.authorEmail ?? null,
      followers: [],
      channels: [input.channel],
      lastChannel: input.channel,
      lastDirection: input.channel === 'internal_comment' ? 'internal' : 'outbound',
      lastMessagePreview: input.body.slice(0, 140),
      lastMessageAt: now,
      unreadCount: 0,
      starred: false,
      archived: false,
      slaStatus: 'ok',
      tags: input.tag ? [input.tag] : [],
      dndEnabled: false,
      activeWorkflows: [],
      createdAt: now,
      updatedAt: now,
    };
    this.state.threads.unshift(thread);
    const message = this.addMessage(locationId, threadId, {
      channel: input.channel,
      direction: input.channel === 'internal_comment' ? 'internal' : 'outbound',
      subject: input.subject,
      body: input.body,
      authorName: input.authorName,
      authorEmail: input.authorEmail,
    })!;
    this.flushSync();
    return { thread, message };
  }

  public addMessage(
    locationId: string,
    threadId: string,
    input: {
      channel: ConversationChannel;
      direction: MessageDirection;
      subject?: string;
      body: string;
      authorName: string;
      authorEmail?: string;
      attachments?: Array<{ name: string; url: string; sizeBytes?: number }>;
      paymentAmountCents?: number;
      scheduledFor?: string | null;
    }
  ): CrmConversationMessage | null {
    this.ensureSeeded(locationId);
    const thread = this.state.threads.find(
      (t) => t.locationId === locationId && t.id === threadId
    );
    if (!thread) return null;

    const now = new Date().toISOString();
    const message: CrmConversationMessage = {
      id: makeId('msg'),
      locationId,
      threadId,
      channel: input.channel,
      direction: input.direction,
      status: input.scheduledFor ? 'queued' : input.direction === 'internal' ? 'read' : 'sent',
      ...(input.subject ? { subject: input.subject } : {}),
      body: input.body,
      authorName: input.authorName,
      ...(input.authorEmail ? { authorEmail: input.authorEmail } : {}),
      ...(input.attachments?.length ? { attachments: input.attachments } : {}),
      ...(input.paymentAmountCents ? { paymentAmountCents: input.paymentAmountCents } : {}),
      scheduledFor: input.scheduledFor ?? null,
      createdAt: now,
    };

    this.state.messages.push(message);
    if (!thread.channels.includes(input.channel)) {
      thread.channels.push(input.channel);
    }
    thread.lastChannel = input.channel;
    thread.lastDirection = input.direction;
    thread.lastMessagePreview = input.body.slice(0, 140);
    thread.lastMessageAt = now;
    thread.updatedAt = now;

    if (input.direction === 'inbound') {
      thread.unreadCount += 1;
      thread.slaStatus = 'warning';
    } else if (input.direction === 'outbound') {
      thread.unreadCount = 0;
      thread.slaStatus = 'ok';
    }

    this.flushSync();
    return message;
  }

  public updateThread(
    locationId: string,
    threadId: string,
    patch: Partial<
      Pick<
        CrmConversationThread,
        'assignedTo' | 'followers' | 'starred' | 'archived' | 'unreadCount' | 'tags' | 'dndEnabled'
      >
    >
  ): CrmConversationThread | null {
    this.ensureSeeded(locationId);
    const thread = this.state.threads.find(
      (t) => t.locationId === locationId && t.id === threadId
    );
    if (!thread) return null;
    if (patch.assignedTo !== undefined) thread.assignedTo = patch.assignedTo;
    if (Array.isArray(patch.followers)) thread.followers = patch.followers;
    if (typeof patch.starred === 'boolean') thread.starred = patch.starred;
    if (typeof patch.archived === 'boolean') thread.archived = patch.archived;
    if (typeof patch.unreadCount === 'number') thread.unreadCount = Math.max(0, patch.unreadCount);
    if (Array.isArray(patch.tags)) thread.tags = patch.tags;
    if (typeof patch.dndEnabled === 'boolean') thread.dndEnabled = patch.dndEnabled;
    thread.updatedAt = new Date().toISOString();
    this.flushSync();
    return thread;
  }

  public deleteThread(locationId: string, threadId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.threads.findIndex(
      (t) => t.locationId === locationId && t.id === threadId
    );
    if (idx === -1) return false;
    this.state.threads.splice(idx, 1);
    this.state.messages = this.state.messages.filter(
      (m) => !(m.locationId === locationId && m.threadId === threadId)
    );
    this.flushSync();
    return true;
  }

  public runBulkThreadOperation(
    locationId: string,
    operation: ConversationBulkOperation,
    threadIds: string[],
    assignedTo?: string | null
  ): { affected: number } {
    this.ensureSeeded(locationId);
    let affected = 0;
    for (const id of threadIds) {
      if (operation === 'delete') {
        if (this.deleteThread(locationId, id)) affected += 1;
        continue;
      }
      const patch: Parameters<CrmS06Store['updateThread']>[2] = {};
      if (operation === 'mark_read') patch.unreadCount = 0;
      else if (operation === 'mark_unread') patch.unreadCount = 1;
      else if (operation === 'star') patch.starred = true;
      else if (operation === 'unstar') patch.starred = false;
      else if (operation === 'assign') patch.assignedTo = assignedTo ?? null;
      if (this.updateThread(locationId, id, patch)) affected += 1;
    }
    return { affected };
  }

  public ingestLiveChatWebhook(
    locationId: string,
    data: Record<string, unknown>
  ): CrmConversationThread | null {
    if (!locationId) return null;
    this.ensureSeeded(locationId);
    const settings = this.getSettings(locationId);
    if (!settings.turboStaticChatEnabled) return null;

    const visitorName = String(data.visitor_name || data.name || 'Website Visitor').slice(0, 120);
    const visitorEmail = String(data.visitor_email || data.email || '').slice(0, 120);
    const text = String(data.message || data.text || data.body || '').trim();
    if (!text) return null;

    const existing = visitorEmail
      ? this.state.threads.find(
          (t) =>
            t.locationId === locationId &&
            t.contactEmail.toLowerCase() === visitorEmail.toLowerCase()
        )
      : undefined;

    if (existing) {
      this.addMessage(locationId, existing.id, {
        channel: 'live_chat',
        direction: 'inbound',
        body: text,
        authorName: visitorName,
      });
      return existing;
    }

    const created = this.composeNewThread(locationId, {
      contactName: visitorName,
      contactEmail: visitorEmail,
      channel: 'live_chat',
      body: text,
      authorName: visitorName,
      assignedTo: null,
      tag: 'turbo-static-chat',
    });
    created.thread.lastDirection = 'inbound';
    created.thread.unreadCount = 1;
    created.thread.slaStatus = 'warning';
    const firstMsg = this.state.messages.find((m) => m.id === created.message.id);
    if (firstMsg) firstMsg.direction = 'inbound';
    this.flushSync();
    return created.thread;
  }

  // ==========================================================================
  // MANUAL ACTIONS (POWER DIALER / SMS QUEUE)
  // ==========================================================================

  public listManualActions(
    locationId: string,
    filters: { workflow?: string; assignee?: string; type?: string } = {}
  ): CrmManualAction[] {
    this.ensureSeeded(locationId);
    return this.state.manualActions
      .filter((a) => a.locationId === locationId)
      .filter((a) => (!filters.workflow || filters.workflow === 'all' ? true : a.workflowName === filters.workflow))
      .filter((a) => (!filters.assignee || filters.assignee === 'all' ? true : a.assignedTo === filters.assignee))
      .filter((a) => (!filters.type || filters.type === 'all' ? true : a.type === filters.type))
      .sort((a, b) => Date.parse(b.dateAdded) - Date.parse(a.dateAdded));
  }

  public createManualAction(
    locationId: string,
    input: {
      workflowName: string;
      contactName: string;
      contactPhone: string;
      assignedTo: string;
      type: ManualActionType;
      notes?: string;
    }
  ): CrmManualAction {
    this.ensureSeeded(locationId);
    const item: CrmManualAction = {
      id: makeId('ma'),
      locationId,
      workflowName: input.workflowName || 'Manual Outreach',
      contactId: makeId('cnt'),
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      assignedTo: input.assignedTo || 'sales@crm.local',
      type: input.type === 'sms' ? 'sms' : 'call',
      status: 'pending',
      notes: input.notes || '',
      dateAdded: new Date().toISOString(),
      completedAt: null,
    };
    this.state.manualActions.unshift(item);
    this.flushSync();
    return item;
  }

  public updateManualAction(
    locationId: string,
    id: string,
    patch: { status?: ManualActionOutcome; notes?: string }
  ): CrmManualAction | null {
    this.ensureSeeded(locationId);
    const item = this.state.manualActions.find((a) => a.locationId === locationId && a.id === id);
    if (!item) return null;
    if (patch.status) {
      item.status = patch.status;
      if (patch.status !== 'pending') item.completedAt = new Date().toISOString();
    }
    if (typeof patch.notes === 'string') item.notes = patch.notes;
    this.flushSync();
    return item;
  }

  public deleteManualAction(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.manualActions.findIndex((a) => a.locationId === locationId && a.id === id);
    if (idx === -1) return false;
    this.state.manualActions.splice(idx, 1);
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // SNIPPETS
  // ==========================================================================

  public listSnippets(locationId: string, folder?: string): CrmSnippet[] {
    this.ensureSeeded(locationId);
    return this.state.snippets
      .filter((s) => s.locationId === locationId)
      .filter((s) => (!folder || folder === 'all' ? true : s.folder === folder))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  public createSnippet(
    locationId: string,
    input: { name: string; folder?: string; type: 'text' | 'email'; subject?: string; body: string }
  ): CrmSnippet {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const snippet: CrmSnippet = {
      id: makeId('snp'),
      locationId,
      name: input.name.trim(),
      folder: (input.folder || 'General').trim(),
      type: input.type === 'email' ? 'email' : 'text',
      subject: (input.subject || '').trim(),
      body: input.body,
      usageCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.state.snippets.unshift(snippet);
    this.flushSync();
    return snippet;
  }

  public updateSnippet(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmSnippet, 'name' | 'folder' | 'type' | 'subject' | 'body'>>
  ): CrmSnippet | null {
    this.ensureSeeded(locationId);
    const snippet = this.state.snippets.find((s) => s.locationId === locationId && s.id === id);
    if (!snippet) return null;
    if (typeof patch.name === 'string') snippet.name = patch.name.trim();
    if (typeof patch.folder === 'string') snippet.folder = patch.folder.trim();
    if (patch.type === 'text' || patch.type === 'email') snippet.type = patch.type;
    if (typeof patch.subject === 'string') snippet.subject = patch.subject;
    if (typeof patch.body === 'string') snippet.body = patch.body;
    snippet.updatedAt = new Date().toISOString();
    this.flushSync();
    return snippet;
  }

  public deleteSnippet(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.snippets.findIndex((s) => s.locationId === locationId && s.id === id);
    if (idx === -1) return false;
    this.state.snippets.splice(idx, 1);
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // TRIGGER LINKS
  // ==========================================================================

  public listTriggerLinks(locationId: string): CrmTriggerLink[] {
    this.ensureSeeded(locationId);
    return this.state.triggerLinks
      .filter((l) => l.locationId === locationId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public createTriggerLink(
    locationId: string,
    input: { name: string; targetUrl: string }
  ): CrmTriggerLink {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const link: CrmTriggerLink = {
      id: makeId('trk'),
      locationId,
      name: input.name.trim(),
      shortCode: makeShortCode(),
      targetUrl: input.targetUrl.trim(),
      clickCount: 0,
      uniqueContacts: 0,
      lastClickedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.triggerLinks.unshift(link);
    this.flushSync();
    return link;
  }

  public updateTriggerLink(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmTriggerLink, 'name' | 'targetUrl'>>
  ): CrmTriggerLink | null {
    this.ensureSeeded(locationId);
    const link = this.state.triggerLinks.find((l) => l.locationId === locationId && l.id === id);
    if (!link) return null;
    if (typeof patch.name === 'string') link.name = patch.name.trim();
    if (typeof patch.targetUrl === 'string') link.targetUrl = patch.targetUrl.trim();
    link.updatedAt = new Date().toISOString();
    this.flushSync();
    return link;
  }

  public deleteTriggerLink(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.triggerLinks.findIndex((l) => l.locationId === locationId && l.id === id);
    if (idx === -1) return false;
    this.state.triggerLinks.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public recordTriggerLinkClick(shortCode: string): CrmTriggerLink | null {
    this.ensureLoaded();
    const link = this.state.triggerLinks.find((l) => l.shortCode === shortCode);
    if (!link) return null;
    link.clickCount += 1;
    link.uniqueContacts += 1;
    const now = new Date().toISOString();
    link.lastClickedAt = now;
    link.updatedAt = now;
    this.flushSync();
    return link;
  }

  // ==========================================================================
  // SETTINGS & ANALYTICS
  // ==========================================================================

  public getSettings(locationId: string): CrmConversationsSettings {
    this.ensureSeeded(locationId);
    let existing = this.state.settings.find((s) => s.locationId === locationId);
    if (!existing) {
      existing = {
        locationId,
        slaTargetMinutes: 15,
        slaAlertEnabled: true,
        defaultReplyChannel: 'sms',
        soundNotifications: true,
        desktopNotifications: false,
        showSystemMessages: true,
        turboStaticChatEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      this.state.settings.push(existing);
      this.flushSync();
    }
    return existing;
  }

  public updateSettings(
    locationId: string,
    patch: Partial<Omit<CrmConversationsSettings, 'locationId' | 'updatedAt'>>
  ): CrmConversationsSettings {
    const current = this.getSettings(locationId);
    if (typeof patch.slaTargetMinutes === 'number') {
      current.slaTargetMinutes = Math.max(1, Math.min(1440, patch.slaTargetMinutes));
    }
    if (typeof patch.slaAlertEnabled === 'boolean') current.slaAlertEnabled = patch.slaAlertEnabled;
    if (patch.defaultReplyChannel) current.defaultReplyChannel = patch.defaultReplyChannel;
    if (typeof patch.soundNotifications === 'boolean') {
      current.soundNotifications = patch.soundNotifications;
    }
    if (typeof patch.desktopNotifications === 'boolean') {
      current.desktopNotifications = patch.desktopNotifications;
    }
    if (typeof patch.showSystemMessages === 'boolean') {
      current.showSystemMessages = patch.showSystemMessages;
    }
    if (typeof patch.turboStaticChatEnabled === 'boolean') {
      current.turboStaticChatEnabled = patch.turboStaticChatEnabled;
    }
    current.updatedAt = new Date().toISOString();
    this.flushSync();
    return current;
  }

  public getManualActionById(locationId: string, id: string): CrmManualAction | null {
    this.ensureSeeded(locationId);
    const item = this.state.manualActions.find((m) => m.locationId === locationId && m.id === id);
    return item ? structuredClone(item) : null;
  }

  public getAnalytics(locationId: string, assignedToMatches?: string[]): CrmConversationsAnalytics {
    this.ensureSeeded(locationId);
    const allowedOwners =
      assignedToMatches && assignedToMatches.length > 0
        ? new Set(assignedToMatches.map((v) => v.trim().toLowerCase()).filter(Boolean))
        : null;
    const threads = this.state.threads.filter(
      (t) =>
        t.locationId === locationId &&
        (!allowedOwners || Boolean(t.assignedTo && allowedOwners.has(t.assignedTo.trim().toLowerCase())))
    );
    const allowedThreadIds = allowedOwners ? new Set(threads.map((t) => t.id)) : null;
    const msgs = this.state.messages.filter(
      (m) => m.locationId === locationId && (!allowedThreadIds || allowedThreadIds.has(m.threadId))
    );

    const byChannelMap = new Map<ConversationChannel, { inbound: number; outbound: number }>();
    for (const ch of CONVERSATION_CHANNELS) {
      byChannelMap.set(ch, { inbound: 0, outbound: 0 });
    }

    let inboundCount = 0;
    let outboundCount = 0;
    for (const m of msgs) {
      const entry = byChannelMap.get(m.channel);
      if (m.direction === 'inbound') {
        inboundCount += 1;
        if (entry) entry.inbound += 1;
      } else if (m.direction === 'outbound') {
        outboundCount += 1;
        if (entry) entry.outbound += 1;
      }
    }

    const okThreads = threads.filter((t) => t.slaStatus === 'ok').length;
    const slaCompliancePct =
      threads.length > 0 ? Math.round((okThreads / threads.length) * 100) : 100;

    const agentMap = new Map<
      string,
      { threads: number; messagesSent: number; okCount: number }
    >();
    for (const t of threads) {
      const key = t.assignedTo || 'Unassigned';
      const cur = agentMap.get(key) ?? { threads: 0, messagesSent: 0, okCount: 0 };
      cur.threads += 1;
      if (t.slaStatus === 'ok') cur.okCount += 1;
      agentMap.set(key, cur);
    }
    for (const m of msgs) {
      if (m.direction !== 'outbound') continue;
      const key = m.authorEmail || m.authorName || 'System';
      const cur = agentMap.get(key) ?? { threads: 0, messagesSent: 0, okCount: 0 };
      cur.messagesSent += 1;
      agentMap.set(key, cur);
    }

    return {
      totalMessages: msgs.length,
      inboundCount,
      outboundCount,
      avgFirstResponseMinutes: threads.length > 0 ? 11 : 0,
      avgResolutionMinutes: threads.length > 0 ? 48 : 0,
      slaCompliancePct,
      byChannel: CONVERSATION_CHANNELS.map((channel) => ({
        channel,
        ...(byChannelMap.get(channel) ?? { inbound: 0, outbound: 0 }),
      })).filter((c) => c.inbound > 0 || c.outbound > 0),
      byAgent: Array.from(agentMap.entries()).map(([agent, stat]) => ({
        agent,
        threads: stat.threads,
        messagesSent: stat.messagesSent,
        avgResponseMinutes: stat.threads > 0 ? 9 + (stat.threads % 6) : 0,
        slaPct: stat.threads > 0 ? Math.round((stat.okCount / stat.threads) * 100) : 100,
      })),
    };
  }
}

export const crmS06Store = new CrmS06Store();
export type { SlaStatus };
