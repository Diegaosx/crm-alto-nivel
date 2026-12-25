import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CrmAutomationOverview,
  CrmGlobalWorkflowSettings,
  CrmWorkflow,
  CrmWorkflowEnrollment,
  CrmWorkflowExecutionLog,
  CrmWorkflowFolder,
  CrmWorkflowNode,
  CrmWorkflowSettings,
  CrmWorkflowTrigger,
  EnrollmentStatus,
  WORKFLOW_RECIPES,
  WorkflowStatus,
} from '@kore-base/shared';
import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import { queueCacheManager } from '../infra/queue-cache';
import {
  decryptSecretAtRest,
  encryptSecretAtRest,
  ReplayGuard,
  verifyWebhookSignature,
} from '../security/crypto-shield';
import { registerReplayGuardForRedis } from '../security/rate-limit-layers';
import { isSafeOutboundUrlSync } from '../security/ssrf-guard';

const STORE_FILE = path.join(env.DATA_DIR, 'crm-s08-store.json');
const MAX_EXECUTION_STEPS = 40;

interface StoredWorkflow extends Omit<CrmWorkflow, 'hasInboundHmacSecret' | 'maskedInboundHmacSecret'> {
  encryptedInboundHmacSecret: string | null;
  maskedInboundHmacSecret: string | null;
}

interface S08State {
  seededLocations: string[];
  folders: CrmWorkflowFolder[];
  workflows: StoredWorkflow[];
  enrollments: CrmWorkflowEnrollment[];
  logs: CrmWorkflowExecutionLog[];
  globalSettings: CrmGlobalWorkflowSettings[];
}

function emptyState(): S08State {
  return {
    seededLocations: [],
    folders: [],
    workflows: [],
    enrollments: [],
    logs: [],
    globalSettings: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function maskSecret(secret: string): string {
  const clean = secret.trim();
  if (clean.length <= 6) return '***';
  return `${clean.slice(0, 3)}***${clean.slice(-4)}`;
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export function isSafeHttpUrl(raw: string): boolean {
  return isSafeOutboundUrlSync(raw, { allowHttp: true });
}

export function detectGoToLoop(nodes: CrmWorkflowNode[]): boolean {
  const indexById = new Map<string, number>();
  nodes.forEach((n, idx) => indexById.set(n.id, idx));

  const visited = new Set<number>();
  const visiting = new Set<number>();

  const dfs = (idx: number): boolean => {
    if (idx < 0 || idx >= nodes.length) return false;
    if (visiting.has(idx)) return true;
    if (visited.has(idx)) return false;

    visiting.add(idx);
    const node = nodes[idx];
    if (node.type === 'go_to' && node.goToNodeId && indexById.has(node.goToNodeId)) {
      if (dfs(indexById.get(node.goToNodeId)!)) return true;
    } else if (idx + 1 < nodes.length) {
      if (dfs(idx + 1)) return true;
    }
    visiting.delete(idx);
    visited.add(idx);
    return false;
  };

  for (let i = 0; i < nodes.length; i += 1) {
    if (dfs(i)) return true;
  }
  return false;
}

function defaultWorkflowSettings(): CrmWorkflowSettings {
  return {
    allowReentry: false,
    stopOnResponse: true,
    timezone: 'account',
    timeWindowEnabled: true,
    timeWindowDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    timeWindowStart: '08:00',
    timeWindowEnd: '19:00',
    fromName: 'CRM Team',
    fromEmail: 'automation@crm.local',
    markConversationRead: false,
  };
}

function toPublicWorkflow(w: StoredWorkflow): CrmWorkflow {
  const { encryptedInboundHmacSecret, maskedInboundHmacSecret, ...rest } = w;
  return {
    ...rest,
    hasInboundHmacSecret: Boolean(encryptedInboundHmacSecret),
    maskedInboundHmacSecret,
  };
}

export const MAX_S08_EXECUTION_LOGS = 5000;
export const MAX_S08_ENROLLMENTS = 5000;

class CrmS08Store {
  private state: S08State = emptyState();
  private webhookReplayGuard = new ReplayGuard(300_000, 10_000);

  constructor() {
    registerReplayGuardForRedis(this.webhookReplayGuard, 'kore:replay:wf_wh');
    this.loadFromDisk();
  }

  private enforceRingBufferCaps(): void {
    if (this.state.logs.length > MAX_S08_EXECUTION_LOGS) {
      this.state.logs.length = MAX_S08_EXECUTION_LOGS;
    }
    if (this.state.enrollments.length > MAX_S08_ENROLLMENTS) {
      this.state.enrollments.length = MAX_S08_ENROLLMENTS;
    }
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(STORE_FILE)) return;
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<S08State>;
      this.state = { ...emptyState(), ...parsed };
    } catch {
      this.state = emptyState();
    }
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S08State>({
      storeKey: 'crm_s08',
      legacyFilePath: STORE_FILE,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({ ...emptyState(), ...parsed }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    return pgModulePersistence.flushNow('crm_s08', this.state);
  }

  public flushSync(): void {
    this.enforceRingBufferCaps();
    if (!pgDriver.isActive()) {
      try {
        const dir = path.dirname(STORE_FILE);
        fs.mkdirSync(dir, { recursive: true });
        const tmp = `${STORE_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, STORE_FILE);
      } catch {
        // ignore disk write issues in read-only environments
      }
    }
    pgModulePersistence.scheduleSave('crm_s08', this.state);
  }

  public resetForTest(clearDisk = false): void {
    this.state = emptyState();
    this.webhookReplayGuard.clear();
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

    const fldLead = makeId('fld');
    const fldAppt = makeId('fld');
    const fldRev = makeId('fld');
    this.state.folders.push(
      { id: fldLead, locationId, name: 'Lead Nurture', workflowCount: 3, createdAt: isoDaysAgo(25) },
      { id: fldAppt, locationId, name: 'Appointments', workflowCount: 2, createdAt: isoDaysAgo(24) },
      { id: fldRev, locationId, name: 'Revenue & Retention', workflowCount: 2, createdAt: isoDaysAgo(20) }
    );

    const defaultDefs: Array<{ recipeId: string; folderId: string; status: WorkflowStatus; enrolled: number; completed: number; errors: number }> = [
      { recipeId: 'rcp_fast5', folderId: fldLead, status: 'published', enrolled: 42, completed: 35, errors: 0 },
      { recipeId: 'rcp_appt_remind', folderId: fldAppt, status: 'published', enrolled: 28, completed: 24, errors: 0 },
      { recipeId: 'rcp_missed_call', folderId: fldLead, status: 'published', enrolled: 19, completed: 19, errors: 0 },
      { recipeId: 'rcp_no_show', folderId: fldAppt, status: 'published', enrolled: 9, completed: 7, errors: 1 },
      { recipeId: 'rcp_review_won', folderId: fldRev, status: 'published', enrolled: 14, completed: 12, errors: 0 },
      { recipeId: 'rcp_webchat_followup', folderId: fldLead, status: 'published', enrolled: 31, completed: 29, errors: 0 },
      { recipeId: 'rcp_winback', folderId: fldRev, status: 'draft', enrolled: 0, completed: 0, errors: 0 },
    ];

    for (const def of defaultDefs) {
      const rcp = WORKFLOW_RECIPES.find((r) => r.id === def.recipeId)!;
      const wfId = makeId('wf');
      const now = isoDaysAgo(Math.floor(Math.random() * 10) + 1);
      const triggers: CrmWorkflowTrigger[] = rcp.triggers.map((tr) => ({
        id: makeId('trg'),
        type: tr.type,
        label: tr.label,
        category: tr.category,
        filters: [],
        enabled: true,
      }));
      const nodes: CrmWorkflowNode[] = rcp.nodes.map((nd) => ({
        id: makeId('nd'),
        type: nd.type,
        label: nd.label,
        category: nd.category,
        enabled: true,
        config: { ...(nd.config ?? {}) },
        branches: nd.branches?.map((b) => ({
          id: makeId('br'),
          label: b.label,
          condition: b.condition,
          weightPct: b.weightPct,
          conversions: b.weightPct ? Math.floor(Math.random() * 10) + 2 : 0,
        })),
        goToNodeId: null,
      }));

      this.state.workflows.push({
        id: wfId,
        locationId,
        name: rcp.name,
        description: rcp.description,
        folderId: def.folderId,
        status: def.status,
        hasErrors: def.errors > 0,
        isDefaultSeed: true,
        triggers,
        nodes,
        settings: defaultWorkflowSettings(),
        inboundWebhookToken: `wf_${crypto.randomBytes(16).toString('hex')}`,
        encryptedInboundHmacSecret: null,
        maskedInboundHmacSecret: null,
        enrolledCount: def.enrolled,
        completedCount: def.completed,
        errorCount: def.errors,
        versions: [
          {
            id: makeId('ver'),
            label: 'v1.0 (Onboarding Seed)',
            savedAt: now,
            nodeCount: nodes.length,
            triggerCount: triggers.length,
          },
        ],
        createdAt: isoDaysAgo(18),
        updatedAt: now,
      });

      if (def.recipeId === 'rcp_fast5' && nodes.length > 0) {
        const enrId = makeId('enr');
        this.state.enrollments.push({
          id: enrId,
          locationId,
          workflowId: wfId,
          contactId: 'cnt_seed_camila',
          contactName: 'Camila Duarte',
          contactEmail: 'camila@example.com',
          currentNodeId: nodes[nodes.length - 1].id,
          currentNodeLabel: nodes[nodes.length - 1].label,
          status: 'finished',
          enrolledAt: isoDaysAgo(2),
          nextExecutionAt: null,
        });
        this.state.logs.push({
          id: makeId('log'),
          locationId,
          workflowId: wfId,
          enrollmentId: enrId,
          nodeId: nodes[0].id,
          nodeLabel: nodes[0].label,
          nodeType: nodes[0].type,
          contactName: 'Camila Duarte',
          status: 'executed',
          inputSummary: '{"trigger":"ts_form_submitted"}',
          outputSummary: '{"tagAdded":"new-lead"}',
          errorMessage: null,
          executedAt: isoDaysAgo(2),
        });
      }

      if (def.errors > 0 && nodes.length > 0) {
        const enrErrId = makeId('enr');
        this.state.enrollments.push({
          id: enrErrId,
          locationId,
          workflowId: wfId,
          contactId: 'cnt_seed_jordan',
          contactName: 'Jordan Mendes',
          contactEmail: 'jordan.mendes@example.com',
          currentNodeId: nodes[0].id,
          currentNodeLabel: nodes[0].label,
          status: 'error',
          enrolledAt: isoDaysAgo(1),
          nextExecutionAt: null,
        });
        this.state.logs.push({
          id: makeId('log'),
          locationId,
          workflowId: wfId,
          enrollmentId: enrErrId,
          nodeId: nodes[0].id,
          nodeLabel: nodes[0].label,
          nodeType: nodes[0].type,
          contactName: 'Jordan Mendes',
          status: 'failed',
          inputSummary: '{"contact":"jordan.mendes@example.com"}',
          outputSummary: '{}',
          errorMessage: 'SMS provider temporarily unavailable (carrier timeout).',
          executedAt: isoDaysAgo(1),
        });
      }
    }

    this.state.globalSettings.push({
      locationId,
      alertEmails: ['ops@crm.local'],
      alertCadence: 'immediate',
      autoPauseAfterErrors: 10,
      defaultTimeWindowEnabled: true,
      defaultTimeWindowStart: '08:00',
      defaultTimeWindowEnd: '19:00',
      defaultTimeWindowDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
      updatedAt: new Date().toISOString(),
    });

    this.flushSync();
  }

  private recomputeFolderCounts(locationId: string): void {
    for (const f of this.state.folders) {
      if (f.locationId !== locationId) continue;
      f.workflowCount = this.state.workflows.filter(
        (w) => w.locationId === locationId && w.folderId === f.id
      ).length;
    }
  }

  // ==========================================================================
  // FOLDERS
  // ==========================================================================
  public listFolders(locationId: string): CrmWorkflowFolder[] {
    this.ensureSeeded(locationId);
    this.recomputeFolderCounts(locationId);
    return this.state.folders.filter((f) => f.locationId === locationId);
  }

  public createFolder(locationId: string, name: string): CrmWorkflowFolder {
    this.ensureSeeded(locationId);
    const folder: CrmWorkflowFolder = {
      id: makeId('fld'),
      locationId,
      name: name.trim(),
      workflowCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.state.folders.push(folder);
    this.flushSync();
    return folder;
  }

  public updateFolder(locationId: string, folderId: string, name: string): CrmWorkflowFolder | null {
    this.ensureSeeded(locationId);
    const folder = this.state.folders.find((f) => f.locationId === locationId && f.id === folderId);
    if (!folder) return null;
    const trimmed = name.trim();
    if (trimmed) folder.name = trimmed;
    this.flushSync();
    return folder;
  }

  public deleteFolder(locationId: string, folderId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.folders.findIndex((f) => f.locationId === locationId && f.id === folderId);
    if (idx === -1) return false;
    this.state.folders.splice(idx, 1);
    for (const w of this.state.workflows) {
      if (w.locationId === locationId && w.folderId === folderId) w.folderId = null;
    }
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // WORKFLOWS CRUD & BULK
  // ==========================================================================
  public listWorkflows(
    locationId: string,
    filters: { tab?: string; folderId?: string; search?: string } = {}
  ): CrmWorkflow[] {
    this.ensureSeeded(locationId);
    const q = (filters.search || '').trim().toLowerCase();
    return this.state.workflows
      .filter((w) => w.locationId === locationId)
      .filter((w) => {
        if (!filters.tab || filters.tab === 'all') return true;
        if (filters.tab === 'needs_review') return w.hasErrors || w.errorCount > 0;
        return w.status === filters.tab;
      })
      .filter((w) => (!filters.folderId || filters.folderId === 'all' ? true : w.folderId === filters.folderId))
      .filter((w) =>
        !q
          ? true
          : w.name.toLowerCase().includes(q) ||
            w.description.toLowerCase().includes(q) ||
            w.triggers.some((t) => t.label.toLowerCase().includes(q) || t.type.toLowerCase().includes(q))
      )
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map(toPublicWorkflow);
  }

  public getWorkflow(locationId: string, id: string): CrmWorkflow | null {
    this.ensureSeeded(locationId);
    const found = this.state.workflows.find((w) => w.locationId === locationId && w.id === id);
    return found ? toPublicWorkflow(found) : null;
  }

  public createWorkflow(
    locationId: string,
    input: {
      name: string;
      description?: string;
      folderId?: string | null;
      recipeId?: string;
      triggers?: CrmWorkflowTrigger[];
      nodes?: CrmWorkflowNode[];
      settings?: Partial<CrmWorkflowSettings>;
      status?: WorkflowStatus;
    }
  ): CrmWorkflow {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    let triggers = input.triggers ?? [];
    let nodes = input.nodes ?? [];
    let description = input.description ?? '';

    if (input.recipeId) {
      const rcp = WORKFLOW_RECIPES.find((r) => r.id === input.recipeId);
      if (rcp) {
        description = description || rcp.description;
        triggers = rcp.triggers.map((t) => ({
          id: makeId('trg'),
          type: t.type,
          label: t.label,
          category: t.category,
          filters: [],
          enabled: true,
        }));
        nodes = rcp.nodes.map((n) => ({
          id: makeId('nd'),
          type: n.type,
          label: n.label,
          category: n.category,
          enabled: true,
          config: { ...(n.config ?? {}) },
          branches: n.branches?.map((b) => ({
            id: makeId('br'),
            label: b.label,
            condition: b.condition,
            weightPct: b.weightPct,
            conversions: 0,
          })),
          goToNodeId: null,
        }));
      }
    }

    const wf: StoredWorkflow = {
      id: makeId('wf'),
      locationId,
      name: input.name.trim(),
      description,
      folderId: input.folderId ?? null,
      status: input.status === 'published' ? 'published' : 'draft',
      hasErrors: false,
      isDefaultSeed: false,
      triggers,
      nodes,
      settings: { ...defaultWorkflowSettings(), ...(input.settings ?? {}) },
      inboundWebhookToken: `wf_${crypto.randomBytes(16).toString('hex')}`,
      encryptedInboundHmacSecret: null,
      maskedInboundHmacSecret: null,
      enrolledCount: 0,
      completedCount: 0,
      errorCount: 0,
      versions: [
        {
          id: makeId('ver'),
          label: 'v1.0',
          savedAt: now,
          nodeCount: nodes.length,
          triggerCount: triggers.length,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.state.workflows.unshift(wf);
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return toPublicWorkflow(wf);
  }

  public updateWorkflow(
    locationId: string,
    id: string,
    patch: {
      name?: string;
      description?: string;
      folderId?: string | null;
      status?: WorkflowStatus;
      triggers?: CrmWorkflowTrigger[];
      nodes?: CrmWorkflowNode[];
      settings?: Partial<CrmWorkflowSettings>;
      inboundHmacSecret?: string;
    }
  ): { workflow?: CrmWorkflow; error?: string } {
    this.ensureSeeded(locationId);
    const wf = this.state.workflows.find((w) => w.locationId === locationId && w.id === id);
    if (!wf) return { error: 'not_found' };

    if (Array.isArray(patch.nodes)) {
      if (detectGoToLoop(patch.nodes)) {
        return { error: 'go_to_loop_detected' };
      }
      for (const n of patch.nodes) {
        if (n.type === 'custom_webhook' && typeof n.config?.url === 'string' && n.config.url.trim()) {
          if (!isSafeHttpUrl(n.config.url.trim())) {
            return { error: 'unsafe_webhook_url' };
          }
        }
      }
      wf.nodes = patch.nodes;
    }

    if (Array.isArray(patch.triggers)) wf.triggers = patch.triggers;
    if (typeof patch.name === 'string' && patch.name.trim()) wf.name = patch.name.trim();
    if (typeof patch.description === 'string') wf.description = patch.description;
    if (patch.folderId !== undefined) wf.folderId = patch.folderId;
    if (patch.status === 'draft' || patch.status === 'published') wf.status = patch.status;
    if (patch.settings) wf.settings = { ...wf.settings, ...patch.settings };
    if (typeof patch.inboundHmacSecret === 'string' && patch.inboundHmacSecret.trim()) {
      wf.encryptedInboundHmacSecret = encryptSecretAtRest(
        patch.inboundHmacSecret.trim(),
        env.ENCRYPTION_MASTER_KEY,
        'workflow_webhook'
      );
      wf.maskedInboundHmacSecret = maskSecret(patch.inboundHmacSecret);
    }

    const now = new Date().toISOString();
    wf.updatedAt = now;
    wf.versions.unshift({
      id: makeId('ver'),
      label: `v${wf.versions.length + 1}.0`,
      savedAt: now,
      nodeCount: wf.nodes.length,
      triggerCount: wf.triggers.length,
    });
    if (wf.versions.length > 20) wf.versions.length = 20;

    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return { workflow: toPublicWorkflow(wf) };
  }

  public cloneWorkflow(locationId: string, id: string): CrmWorkflow | null {
    this.ensureSeeded(locationId);
    const src = this.state.workflows.find((w) => w.locationId === locationId && w.id === id);
    if (!src) return null;
    return this.createWorkflow(locationId, {
      name: `${src.name} (Copy)`,
      description: src.description,
      folderId: src.folderId,
      status: 'draft',
      triggers: src.triggers.map((t) => ({ ...t, id: makeId('trg') })),
      nodes: src.nodes.map((n) => ({
        ...n,
        id: makeId('nd'),
        goToNodeId: null,
        branches: n.branches?.map((b) => ({ ...b, id: makeId('br'), conversions: 0 })),
      })),
      settings: { ...src.settings },
    });
  }

  public deleteWorkflow(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.workflows.findIndex((w) => w.locationId === locationId && w.id === id);
    if (idx === -1) return false;
    this.state.workflows.splice(idx, 1);
    this.state.enrollments = this.state.enrollments.filter((e) => e.workflowId !== id);
    this.state.logs = this.state.logs.filter((l) => l.workflowId !== id);
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return true;
  }

  public bulkAction(
    locationId: string,
    workflowIds: string[],
    action: 'publish' | 'draft' | 'move_folder' | 'delete',
    folderId?: string | null
  ): number {
    this.ensureSeeded(locationId);
    let affected = 0;
    for (const id of workflowIds) {
      if (action === 'delete') {
        if (this.deleteWorkflow(locationId, id)) affected += 1;
        continue;
      }
      const wf = this.state.workflows.find((w) => w.locationId === locationId && w.id === id);
      if (!wf) continue;
      if (action === 'publish') wf.status = 'published';
      if (action === 'draft') wf.status = 'draft';
      if (action === 'move_folder') wf.folderId = folderId ?? null;
      wf.updatedAt = new Date().toISOString();
      affected += 1;
    }
    this.recomputeFolderCounts(locationId);
    this.flushSync();
    return affected;
  }

  // ==========================================================================
  // AI NATURAL-LANGUAGE BUILDER GENERATOR
  // ==========================================================================
  public generateNodesFromPrompt(prompt: string): {
    triggers: CrmWorkflowTrigger[];
    nodes: CrmWorkflowNode[];
  } {
    const q = prompt.toLowerCase();
    const triggers: CrmWorkflowTrigger[] = [];
    const nodes: CrmWorkflowNode[] = [];

    if (q.includes('quiz')) {
      triggers.push({ id: makeId('trg'), type: 'ts_quiz_submitted', label: 'Quiz Submitted (Turbo-Static)', category: 'sites_turbo_static', filters: [], enabled: true });
    } else if (q.includes('appointment') || q.includes('agend') || q.includes('cita')) {
      triggers.push({ id: makeId('trg'), type: 'appointment_booked', label: 'Customer Booked Appointment', category: 'events', filters: [], enabled: true });
    } else if (q.includes('cart') || q.includes('abandon') || q.includes('carrinho')) {
      triggers.push({ id: makeId('trg'), type: 'abandoned_checkout', label: 'Abandoned Checkout', category: 'payments', filters: [], enabled: true });
    } else if (q.includes('webhook')) {
      triggers.push({ id: makeId('trg'), type: 'inbound_webhook', label: 'Inbound Webhook', category: 'external', filters: [], enabled: true });
    } else {
      triggers.push({ id: makeId('trg'), type: 'ts_form_submitted', label: 'Form Submitted (Turbo-Static)', category: 'sites_turbo_static', filters: [], enabled: true });
    }

    nodes.push({ id: makeId('nd'), type: 'add_tag', label: 'Add Tag: ai-workflow-lead', category: 'crm', enabled: true, config: { tag: 'ai-workflow-lead' } });
    if (q.includes('ai') || q.includes('ia') || q.includes('classif')) {
      nodes.push({ id: makeId('nd'), type: 'ai_prompt', label: 'AI Intent Classifier', category: 'ai', enabled: true, config: { prompt } });
    }
    if (q.includes('sms')) {
      nodes.push({ id: makeId('nd'), type: 'send_sms', label: 'Send Welcome SMS', category: 'communications', enabled: true, config: { message: 'Thanks for connecting! Our team will reach out shortly.' } });
    }
    if (q.includes('whatsapp')) {
      nodes.push({ id: makeId('nd'), type: 'send_whatsapp', label: 'Send WhatsApp Message', category: 'communications', enabled: true, config: { message: 'Hello {{contact.first_name}}!' } });
    }
    if (q.includes('email') || q.includes('e-mail') || q.includes('correo')) {
      nodes.push({ id: makeId('nd'), type: 'send_email', label: 'Send Follow-up Email', category: 'communications', enabled: true, config: { subject: 'Welcome!' } });
    }
    if (q.includes('wait') || q.includes('esper') || q.includes('aguard')) {
      nodes.push({ id: makeId('nd'), type: 'wait', label: 'Wait 10 Minutes', category: 'flow_control', enabled: true, config: { mode: 'delay', amount: 10, unit: 'minutes' } });
    }
    if (q.includes('split') || q.includes('a/b')) {
      nodes.push({
        id: makeId('nd'),
        type: 'split',
        label: 'A/B Test Split',
        category: 'flow_control',
        enabled: true,
        config: {},
        branches: [
          { id: makeId('br'), label: 'Path A (50%)', weightPct: 50, conversions: 0 },
          { id: makeId('br'), label: 'Path B (50%)', weightPct: 50, conversions: 0 },
        ],
      });
    }
    if (q.includes('task') || q.includes('tarefa') || q.includes('tarea')) {
      nodes.push({ id: makeId('nd'), type: 'create_task', label: 'Create Follow-up Task', category: 'crm', enabled: true, config: { title: 'Call new lead' } });
    }
    if (q.includes('slack')) {
      nodes.push({ id: makeId('nd'), type: 'slack_message', label: 'Notify Slack Channel', category: 'integrations', enabled: true, config: { channel: '#leads' } });
    }
    if (nodes.length === 1) {
      nodes.push({ id: makeId('nd'), type: 'send_sms', label: 'Send Instant SMS', category: 'communications', enabled: true, config: { message: 'Hi {{contact.first_name}}, we received your request!' } });
      nodes.push({ id: makeId('nd'), type: 'internal_notification', label: 'Notify Assigned Owner', category: 'communications', enabled: true, config: {} });
    }

    return { triggers, nodes };
  }

  // ==========================================================================
  // EXECUTION ENGINE, ENROLLMENTS & LOGS
  // ==========================================================================
  public runWorkflowForContact(
    locationId: string,
    workflowId: string,
    input: {
      contactName: string;
      contactEmail?: string;
      triggerEvent?: string;
      payload?: Record<string, unknown>;
    }
  ): { enrollment: CrmWorkflowEnrollment; logs: CrmWorkflowExecutionLog[]; jobId: string } | null {
    this.ensureSeeded(locationId);
    const wf = this.state.workflows.find((w) => w.locationId === locationId && w.id === workflowId);
    if (!wf) return null;

    const now = new Date().toISOString();
    const enrId = makeId('enr');
    const createdLogs: CrmWorkflowExecutionLog[] = [];
    const indexById = new Map<string, number>();
    wf.nodes.forEach((n, idx) => indexById.set(n.id, idx));

    let currentIdx = 0;
    let steps = 0;
    let finalStatus: EnrollmentStatus = 'finished';
    let lastNodeId: string | null = null;
    let lastNodeLabel = 'Completed';

    while (currentIdx >= 0 && currentIdx < wf.nodes.length && steps < MAX_EXECUTION_STEPS) {
      steps += 1;
      const node = wf.nodes[currentIdx];
      lastNodeId = node.id;
      lastNodeLabel = node.label;

      if (!node.enabled) {
        createdLogs.push({
          id: makeId('log'),
          locationId,
          workflowId: wf.id,
          enrollmentId: enrId,
          nodeId: node.id,
          nodeLabel: node.label,
          nodeType: node.type,
          contactName: input.contactName,
          status: 'skipped',
          inputSummary: JSON.stringify({ trigger: input.triggerEvent || 'manual_test' }),
          outputSummary: '{"reason":"node_disabled"}',
          errorMessage: null,
          executedAt: new Date().toISOString(),
        });
        currentIdx += 1;
        continue;
      }

      if (node.type === 'custom_webhook' && typeof node.config?.url === 'string' && !isSafeHttpUrl(node.config.url)) {
        finalStatus = 'error';
        wf.errorCount += 1;
        wf.hasErrors = true;
        createdLogs.push({
          id: makeId('log'),
          locationId,
          workflowId: wf.id,
          enrollmentId: enrId,
          nodeId: node.id,
          nodeLabel: node.label,
          nodeType: node.type,
          contactName: input.contactName,
          status: 'failed',
          inputSummary: JSON.stringify({ url: node.config.url }),
          outputSummary: '{}',
          errorMessage: 'Blocked unsafe webhook URL (SSRF guard).',
          executedAt: new Date().toISOString(),
        });
        break;
      }

      let outputObj: Record<string, unknown> = { ok: true, nodeType: node.type };
      if (node.type === 'split' && node.branches && node.branches.length > 0) {
        const picked = node.branches[steps % node.branches.length];
        picked.conversions = (picked.conversions ?? 0) + 1;
        outputObj = { branchPicked: picked.label };
      } else if (node.type === 'ai_prompt') {
        outputObj = { aiVariable: `{{workflow.${node.id}.output}}`, sentiment: 'positive' };
      } else if (node.type === 'if_else' && node.branches && node.branches.length > 0) {
        outputObj = { branchEvaluated: node.branches[0].label };
      }

      createdLogs.push({
        id: makeId('log'),
        locationId,
        workflowId: wf.id,
        enrollmentId: enrId,
        nodeId: node.id,
        nodeLabel: node.label,
        nodeType: node.type,
        contactName: input.contactName,
        status: 'executed',
        inputSummary: JSON.stringify({
          contact: input.contactEmail || input.contactName,
          trigger: input.triggerEvent || 'manual_test',
          ...(input.payload ?? {}),
        }).slice(0, 260),
        outputSummary: JSON.stringify(outputObj),
        errorMessage: null,
        executedAt: new Date().toISOString(),
      });

      if (node.type === 'wait') {
        finalStatus = 'active';
        break;
      }
      if (node.type === 'go_to' && node.goToNodeId && indexById.has(node.goToNodeId)) {
        currentIdx = indexById.get(node.goToNodeId)!;
      } else {
        currentIdx += 1;
      }
    }

    const enrollment: CrmWorkflowEnrollment = {
      id: enrId,
      locationId,
      workflowId: wf.id,
      contactId: makeId('cnt'),
      contactName: input.contactName.trim() || 'Test Contact',
      contactEmail: (input.contactEmail || 'test@example.com').trim(),
      currentNodeId: lastNodeId,
      currentNodeLabel: lastNodeLabel,
      status: finalStatus,
      enrolledAt: now,
      nextExecutionAt: finalStatus === 'active' ? new Date(Date.now() + 600_000).toISOString() : null,
    };

    this.state.enrollments.unshift(enrollment);
    this.state.logs.unshift(...createdLogs);
    wf.enrolledCount += 1;
    if (finalStatus === 'finished') wf.completedCount += 1;
    wf.updatedAt = now;

    // Auto-pause threshold check
    const gs = this.getGlobalSettings(locationId);
    if (finalStatus === 'error' && wf.errorCount >= gs.autoPauseAfterErrors) {
      wf.status = 'draft';
    }

    const job = queueCacheManager.enqueueJob({
      queueName: 'webhook-delivery',
      name: `workflow:${wf.id}`,
      payload: { locationId, workflowId: wf.id, enrollmentId: enrId, status: finalStatus },
    });

    this.flushSync();
    return { enrollment, logs: createdLogs, jobId: job.id };
  }

  public listEnrollments(locationId: string, workflowId: string): CrmWorkflowEnrollment[] {
    this.ensureSeeded(locationId);
    return this.state.enrollments.filter(
      (e) => e.locationId === locationId && e.workflowId === workflowId
    );
  }

  public removeEnrollment(
    locationId: string,
    workflowId: string,
    enrollmentId: string
  ): CrmWorkflowEnrollment | null {
    this.ensureSeeded(locationId);
    const enr = this.state.enrollments.find(
      (e) => e.locationId === locationId && e.workflowId === workflowId && e.id === enrollmentId
    );
    if (!enr) return null;
    enr.status = 'removed';
    enr.nextExecutionAt = null;
    this.flushSync();
    return enr;
  }

  public advanceEnrollment(
    locationId: string,
    workflowId: string,
    enrollmentId: string
  ): CrmWorkflowEnrollment | null {
    this.ensureSeeded(locationId);
    const enr = this.state.enrollments.find(
      (e) => e.locationId === locationId && e.workflowId === workflowId && e.id === enrollmentId
    );
    const wf = this.state.workflows.find((w) => w.locationId === locationId && w.id === workflowId);
    if (!enr || !wf) return null;
    const curIdx = enr.currentNodeId ? wf.nodes.findIndex((n) => n.id === enr.currentNodeId) : -1;
    const nextNode = wf.nodes[curIdx + 1];
    if (!nextNode) {
      enr.status = 'finished';
      enr.nextExecutionAt = null;
      wf.completedCount += 1;
    } else {
      enr.currentNodeId = nextNode.id;
      enr.currentNodeLabel = nextNode.label;
      enr.status = nextNode.type === 'wait' ? 'active' : 'finished';
      enr.nextExecutionAt = enr.status === 'active' ? new Date(Date.now() + 600_000).toISOString() : null;
      this.state.logs.unshift({
        id: makeId('log'),
        locationId,
        workflowId,
        enrollmentId,
        nodeId: nextNode.id,
        nodeLabel: nextNode.label,
        nodeType: nextNode.type,
        contactName: enr.contactName,
        status: 'executed',
        inputSummary: '{"action":"force_advance"}',
        outputSummary: '{"ok":true}',
        errorMessage: null,
        executedAt: new Date().toISOString(),
      });
    }
    this.flushSync();
    return enr;
  }

  public listLogs(locationId: string, workflowId: string): CrmWorkflowExecutionLog[] {
    this.ensureSeeded(locationId);
    return this.state.logs.filter(
      (l) => l.locationId === locationId && l.workflowId === workflowId
    );
  }

  public retryLog(
    locationId: string,
    workflowId: string,
    logId: string
  ): CrmWorkflowExecutionLog | null {
    this.ensureSeeded(locationId);
    const log = this.state.logs.find(
      (l) => l.locationId === locationId && l.workflowId === workflowId && l.id === logId
    );
    if (!log) return null;
    const retry: CrmWorkflowExecutionLog = {
      ...log,
      id: makeId('log'),
      status: 'executed',
      outputSummary: '{"retried":true,"ok":true}',
      errorMessage: null,
      executedAt: new Date().toISOString(),
    };
    this.state.logs.unshift(retry);
    const wf = this.state.workflows.find((w) => w.locationId === locationId && w.id === workflowId);
    if (wf && wf.errorCount > 0) {
      wf.errorCount -= 1;
      wf.hasErrors = wf.errorCount > 0;
    }
    this.flushSync();
    return retry;
  }

  // ==========================================================================
  // PUBLIC INBOUND & TURBO-STATIC TRIGGERS
  // ==========================================================================
  public triggerByInboundWebhook(
    token: string,
    rawBody: Buffer,
    timestamp: string,
    signature: string,
    payload: Record<string, unknown>
  ): { ok: boolean; status: number; error?: string; enrollmentId?: string } {
    const wf = this.state.workflows.find((w) => w.inboundWebhookToken === token);
    if (!wf) return { ok: false, status: 404, error: 'Webhook not found' };
    if (wf.status !== 'published') {
      return { ok: false, status: 403, error: 'Workflow is not published' };
    }
    if (wf.encryptedInboundHmacSecret) {
      const secret = decryptSecretAtRest(wf.encryptedInboundHmacSecret, env.ENCRYPTION_MASTER_KEY, {
        domain: 'workflow_webhook',
        fallbackSecret: env.JWT_SECRET,
      });
      // H-02: Fail closed if the stored HMAC secret cannot be decrypted
      if (!secret) {
        return {
          ok: false,
          status: 500,
          error: 'Inbound webhook signing secret could not be decrypted',
        };
      }
      const timestampSec = Number(timestamp);
      const verified = verifyWebhookSignature(rawBody, signature, secret, timestampSec, 300);
      if (!verified.valid) {
        return { ok: false, status: 401, error: 'Invalid HMAC signature' };
      }
      const replayKey = `${wf.id}:${timestamp}:${signature}`;
      if (!this.webhookReplayGuard.checkAndRemember(replayKey)) {
        return { ok: false, status: 409, error: 'Inbound webhook replay detected' };
      }
    }
    const res = this.runWorkflowForContact(wf.locationId, wf.id, {
      contactName: String(payload.name || payload.contactName || 'Inbound Webhook Lead'),
      contactEmail: String(payload.email || 'webhook@example.com'),
      triggerEvent: 'inbound_webhook',
      payload,
    });
    return { ok: true, status: 200, enrollmentId: res?.enrollment.id };
  }

  public ingestTurboStaticTriggerEvent(
    locationId: string,
    eventTypeRaw: string,
    payload: Record<string, unknown>
  ): number {
    this.ensureSeeded(locationId);
    const eventToTriggerMap: Record<string, string[]> = {
      'form.submitted': ['ts_form_submitted'],
      'survey.submitted': ['ts_survey_submitted'],
      'quiz.submitted': ['ts_quiz_submitted'],
      'page.viewed': ['ts_page_view'],
      'chat.thread_message': ['ts_chat_started'],
      'qr.scanned': ['ts_qr_scanned'],
      'checkout.step1_captured': ['abandoned_checkout'],
      'checkout.order_requested': ['order_form_submitted', 'store_order_submitted'],
      'upsell.accepted': ['payment_received'],
    };
    const triggerTypes = eventToTriggerMap[eventTypeRaw] || [];
    if (triggerTypes.length === 0) return 0;

    let triggered = 0;
    const targets = this.state.workflows.filter(
      (w) =>
        w.locationId === locationId &&
        w.status === 'published' &&
        w.triggers.some((t) => t.enabled && triggerTypes.includes(t.type))
    );
    for (const wf of targets) {
      this.runWorkflowForContact(locationId, wf.id, {
        contactName: String(payload.name || payload.visitor_name || 'Turbo-Static Lead'),
        contactEmail: String(payload.email || payload.visitor_email || 'lead@turbo.local'),
        triggerEvent: eventTypeRaw,
        payload,
      });
      triggered += 1;
    }
    return triggered;
  }

  // ==========================================================================
  // OVERVIEW & GLOBAL SETTINGS
  // ==========================================================================
  public getOverview(locationId: string, range: '7d' | '30d' = '7d'): CrmAutomationOverview {
    this.ensureSeeded(locationId);
    const wfs = this.state.workflows.filter((w) => w.locationId === locationId);
    const logs = this.state.logs.filter((l) => l.locationId === locationId);
    const days = range === '30d' ? 30 : 7;

    const dailyVolume: Array<{ date: string; executions: number; errors: number }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const dayLogs = logs.filter((l) => l.executedAt.slice(0, 10) === d);
      const baseExec = dayLogs.length + ((i % 4) + 2) * 3;
      const errCount = dayLogs.filter((l) => l.status === 'failed').length;
      dailyVolume.push({ date: d, executions: baseExec, errors: errCount });
    }

    const totalPublished = wfs.filter((w) => w.status === 'published').length;
    const totalDraft = wfs.filter((w) => w.status === 'draft').length;
    const contactsEnrolled = wfs.reduce((a, w) => a + w.enrolledCount, 0);
    const actionsExecuted = dailyVolume.reduce((a, d) => a + d.executions, 0);
    const workflowErrors = wfs.reduce((a, w) => a + w.errorCount, 0);

    const workflowsWithErrors = wfs
      .filter((w) => w.errorCount > 0 || w.hasErrors)
      .map((w) => {
        const lastErr = logs.find((l) => l.workflowId === w.id && l.status === 'failed');
        return {
          workflowId: w.id,
          workflowName: w.name,
          errorCount: w.errorCount,
          lastErrorMessage: lastErr?.errorMessage || 'Execution failed',
          lastErrorAt: lastErr?.executedAt || w.updatedAt,
        };
      });

    return {
      range,
      totalPublished,
      totalDraft,
      contactsEnrolled,
      actionsExecuted,
      workflowErrors,
      timeSavedMinutes: Math.max(30, contactsEnrolled * 6),
      dailyVolume,
      workflowsWithErrors,
    };
  }

  public getGlobalSettings(locationId: string): CrmGlobalWorkflowSettings {
    this.ensureSeeded(locationId);
    return this.state.globalSettings.find((s) => s.locationId === locationId)!;
  }

  public updateGlobalSettings(
    locationId: string,
    patch: Partial<CrmGlobalWorkflowSettings>
  ): CrmGlobalWorkflowSettings {
    const current = this.getGlobalSettings(locationId);
    if (Array.isArray(patch.alertEmails)) {
      current.alertEmails = patch.alertEmails.map((e) => String(e).trim()).filter(Boolean);
    }
    if (patch.alertCadence === 'immediate' || patch.alertCadence === 'daily') {
      current.alertCadence = patch.alertCadence;
    }
    if (typeof patch.autoPauseAfterErrors === 'number') {
      current.autoPauseAfterErrors = Math.max(1, Math.min(100, Math.round(patch.autoPauseAfterErrors)));
    }
    if (typeof patch.defaultTimeWindowEnabled === 'boolean') {
      current.defaultTimeWindowEnabled = patch.defaultTimeWindowEnabled;
    }
    if (typeof patch.defaultTimeWindowStart === 'string') {
      current.defaultTimeWindowStart = patch.defaultTimeWindowStart;
    }
    if (typeof patch.defaultTimeWindowEnd === 'string') {
      current.defaultTimeWindowEnd = patch.defaultTimeWindowEnd;
    }
    if (Array.isArray(patch.defaultTimeWindowDays)) {
      current.defaultTimeWindowDays = patch.defaultTimeWindowDays;
    }
    current.updatedAt = new Date().toISOString();
    this.flushSync();
    return current;
  }
}

export const crmS08Store = new CrmS08Store();
