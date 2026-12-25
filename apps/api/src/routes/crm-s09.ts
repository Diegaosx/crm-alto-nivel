import { RequestHandler, Response, Router } from 'express';
import {
  AGENT_TEMPLATES_CATALOG,
  AiStudioAssetType,
  AiUsagePeriod,
  ContentAiSource,
  ConversationAiMode,
  MANAGED_AGENT_TOOLS,
  MANAGED_AGENT_USE_CASES,
} from '@kore-base/shared';
import { crmS09Store } from '../db/crm-s09-store';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import { createAiGuardMiddleware } from '../security/rate-limit-layers';
import { asyncHandler } from '../utils/async-handler';

function auditS09(
  req: CrmAuthenticatedRequest,
  start: number,
  action: string,
  resource: string,
  metadata: Record<string, string | number | boolean | null> = {}
): void {
  dbRepo.appendAuditLog({
    actorId: req.auth?.sub ?? null,
    actorEmail: req.auth?.email ?? 'unknown',
    actorRole: req.auth?.role ?? 'unknown',
    action,
    category: 'crm',
    resource,
    status: 'success',
    ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
    latencyMs: Math.max(1, Date.now() - start),
    metadata,
  });
}

export function createCrmS09Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/ai-agents', requireAuth);
  router.use('/locations/:locationId/ai-studio', requireAuth);

  // ==========================================================================
  // AI AGENTS (8 TABS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/ai-agents/catalog',
    requireLocationAccess('ai_agents', 'read'),
    (_req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        useCases: MANAGED_AGENT_USE_CASES,
        tools: MANAGED_AGENT_TOOLS,
        templates: AGENT_TEMPLATES_CATALOG,
      });
    }
  );

  // Tab 1: Managed Agents
  router.get(
    '/locations/:locationId/ai-agents/managed',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        ...crmS09Store.listManagedAgents(req.crmLocation!.id),
        useCases: MANAGED_AGENT_USE_CASES,
        tools: MANAGED_AGENT_TOOLS,
      });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/managed/folders',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const folder = crmS09Store.createManagedFolder(req.crmLocation!.id, name);
      auditS09(req, start, 'AI_MANAGED_FOLDER_CREATED', req.originalUrl, { folderId: folder.id });
      res.status(201).json({ folder });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/managed/folders/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const folder = crmS09Store.updateManagedFolder(req.crmLocation!.id, req.params.id, name);
      if (!folder) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS09(req, start, 'AI_MANAGED_FOLDER_UPDATED', req.originalUrl, { folderId: folder.id });
      res.json({ folder });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/managed/folders/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteManagedFolder(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS09(req, start, 'AI_MANAGED_FOLDER_DELETED', req.originalUrl, { folderId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/managed',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const agent = crmS09Store.createManagedAgent(req.crmLocation!.id, {
        name: String(req.body?.name || ''),
        folderId: typeof req.body?.folderId === 'string' ? req.body.folderId : null,
        useCaseId: typeof req.body?.useCaseId === 'string' ? (req.body.useCaseId as never) : null,
        systemPrompt: typeof req.body?.systemPrompt === 'string' ? req.body.systemPrompt : undefined,
        model: typeof req.body?.model === 'string' ? req.body.model : undefined,
        knowledgeBaseIds: Array.isArray(req.body?.knowledgeBaseIds) ? req.body.knowledgeBaseIds : [],
        tools: Array.isArray(req.body?.tools) ? req.body.tools : undefined,
        triggerType: req.body?.triggerType,
        autonomy: req.body?.autonomy,
      });
      auditS09(req, start, 'AI_MANAGED_AGENT_CREATED', req.originalUrl, { agentId: agent.id });
      res.status(201).json({ agent });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/managed/:id/run',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS09Store.runManagedAgent(req.crmLocation!.id, req.params.id);
      if (!result) {
        res.status(404).json({ error: 'Managed agent not found' });
        return;
      }
      auditS09(req, start, 'AI_MANAGED_AGENT_RUN', req.originalUrl, { agentId: result.agent.id });
      res.json(result);
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/managed/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const agent = crmS09Store.updateManagedAgent(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!agent) {
        res.status(404).json({ error: 'Managed agent not found' });
        return;
      }
      auditS09(req, start, 'AI_MANAGED_AGENT_UPDATED', req.originalUrl, { agentId: agent.id });
      res.json({ agent });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/managed/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteManagedAgent(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Managed agent not found' });
        return;
      }
      auditS09(req, start, 'AI_MANAGED_AGENT_DELETED', req.originalUrl, { agentId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Tab 2: Voice AI
  router.get(
    '/locations/:locationId/ai-agents/voice',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ agents: crmS09Store.listVoiceAgents(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/voice',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const agent = crmS09Store.createVoiceAgent(req.crmLocation!.id, {
        ...req.body,
        name,
      });
      auditS09(req, start, 'AI_VOICE_AGENT_CREATED', req.originalUrl, { agentId: agent.id });
      res.status(201).json({ agent });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/voice/:id/test-call',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS09Store.runVoiceTestCall(req.crmLocation!.id, req.params.id);
      if (!result) {
        res.status(404).json({ error: 'Voice agent not found' });
        return;
      }
      auditS09(req, start, 'AI_VOICE_TEST_CALL', req.originalUrl, { agentId: result.agent.id });
      res.json(result);
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/voice/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const agent = crmS09Store.updateVoiceAgent(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!agent) {
        res.status(404).json({ error: 'Voice agent not found' });
        return;
      }
      auditS09(req, start, 'AI_VOICE_AGENT_UPDATED', req.originalUrl, { agentId: agent.id });
      res.json({ agent });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/voice/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteVoiceAgent(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Voice agent not found' });
        return;
      }
      auditS09(req, start, 'AI_VOICE_AGENT_DELETED', req.originalUrl, { agentId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Tab 3: Conversation AI
  router.get(
    '/locations/:locationId/ai-agents/conversation',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS09Store.getConversationAiOverview(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/conversation',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const agent = crmS09Store.createConversationAgent(req.crmLocation!.id, {
        ...req.body,
        name,
      });
      auditS09(req, start, 'AI_CONVERSATION_AGENT_CREATED', req.originalUrl, { agentId: agent.id });
      res.status(201).json({ agent });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/conversation/:id/mode',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const mode = String(req.body?.mode || '') as ConversationAiMode;
      if (!['off', 'suggestive', 'auto_pilot'].includes(mode)) {
        res.status(400).json({ error: 'Invalid mode' });
        return;
      }
      const agent = crmS09Store.updateConversationAgentMode(
        req.crmLocation!.id,
        req.params.id,
        mode
      );
      if (!agent) {
        res.status(404).json({ error: 'Conversation agent not found' });
        return;
      }
      res.json({ agent });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/conversation/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const body = req.body ?? {};
      if (body.mode !== undefined && !['off', 'suggestive', 'auto_pilot'].includes(String(body.mode))) {
        res.status(400).json({ error: 'Invalid mode' });
        return;
      }
      const agent = crmS09Store.updateConversationAgent(req.crmLocation!.id, req.params.id, body);
      if (!agent) {
        res.status(404).json({ error: 'Conversation agent not found' });
        return;
      }
      auditS09(req, start, 'AI_CONVERSATION_AGENT_UPDATED', req.originalUrl, { agentId: agent.id });
      res.json({ agent });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/conversation/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteConversationAgent(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Conversation agent not found' });
        return;
      }
      auditS09(req, start, 'AI_CONVERSATION_AGENT_DELETED', req.originalUrl, { agentId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Tab 4: Knowledge Base
  router.get(
    '/locations/:locationId/ai-agents/knowledge-bases',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ knowledgeBases: crmS09Store.listKnowledgeBases(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/knowledge-bases',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const kb = crmS09Store.createKnowledgeBase(req.crmLocation!.id, {
        name,
        description: typeof req.body?.description === 'string' ? req.body.description : '',
      });
      res.status(201).json({ knowledgeBase: kb });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/knowledge-bases/search',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const q = String(req.body?.query || '').trim();
      res.json(crmS09Store.searchKnowledgeBases(req.crmLocation!.id, q));
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/sources',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const type = String(req.body?.type || 'url') as 'url' | 'sitemap' | 'text' | 'file';
      const contentOrUrl = String(req.body?.contentOrUrl || '').trim();
      if (!contentOrUrl) {
        res.status(400).json({ error: 'contentOrUrl is required' });
        return;
      }
      const result = crmS09Store.addKbSource(req.crmLocation!.id, req.params.id, {
        type,
        title: String(req.body?.title || contentOrUrl),
        contentOrUrl,
      });
      if (result.error === 'not_found') {
        res.status(404).json({ error: 'Knowledge base not found' });
        return;
      }
      if (result.error === 'unsafe_url') {
        res.status(400).json({ error: 'Unsafe URL blocked by SSRF guard' });
        return;
      }
      res.status(201).json({ knowledgeBase: result.kb });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/faqs',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const question = String(req.body?.question || '').trim();
      const answer = String(req.body?.answer || '').trim();
      if (!question || !answer) {
        res.status(400).json({ error: 'question and answer are required' });
        return;
      }
      const kb = crmS09Store.addKbFaq(req.crmLocation!.id, req.params.id, question, answer);
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base not found' });
        return;
      }
      res.status(201).json({ knowledgeBase: kb });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/knowledge-bases/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kb = crmS09Store.updateKnowledgeBase(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base not found' });
        return;
      }
      auditS09(req, start, 'AI_KB_UPDATED', req.originalUrl, { kbId: kb.id });
      res.json({ knowledgeBase: kb });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/knowledge-bases/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteKnowledgeBase(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Knowledge base not found' });
        return;
      }
      auditS09(req, start, 'AI_KB_DELETED', req.originalUrl, { kbId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/sources/:sourceId',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS09Store.updateKbSource(
        req.crmLocation!.id,
        req.params.id,
        req.params.sourceId,
        req.body ?? {}
      );
      if (result.error === 'not_found') {
        res.status(404).json({ error: 'Knowledge base or source not found' });
        return;
      }
      if (result.error === 'unsafe_url') {
        res.status(400).json({ error: 'Unsafe URL blocked by SSRF guard' });
        return;
      }
      auditS09(req, start, 'AI_KB_SOURCE_UPDATED', req.originalUrl, {
        kbId: req.params.id,
        sourceId: req.params.sourceId,
      });
      res.json({ knowledgeBase: result.kb });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/sources/:sourceId',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kb = crmS09Store.deleteKbSource(
        req.crmLocation!.id,
        req.params.id,
        req.params.sourceId
      );
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base or source not found' });
        return;
      }
      auditS09(req, start, 'AI_KB_SOURCE_DELETED', req.originalUrl, {
        kbId: req.params.id,
        sourceId: req.params.sourceId,
      });
      res.json({ knowledgeBase: kb });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/faqs/:faqId',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kb = crmS09Store.updateKbFaq(
        req.crmLocation!.id,
        req.params.id,
        req.params.faqId,
        req.body ?? {}
      );
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base or FAQ not found' });
        return;
      }
      auditS09(req, start, 'AI_KB_FAQ_UPDATED', req.originalUrl, {
        kbId: req.params.id,
        faqId: req.params.faqId,
      });
      res.json({ knowledgeBase: kb });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/faqs/:faqId',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kb = crmS09Store.deleteKbFaq(
        req.crmLocation!.id,
        req.params.id,
        req.params.faqId
      );
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base or FAQ not found' });
        return;
      }
      auditS09(req, start, 'AI_KB_FAQ_DELETED', req.originalUrl, {
        kbId: req.params.id,
        faqId: req.params.faqId,
      });
      res.json({ knowledgeBase: kb });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/knowledge-bases/:id/gaps/:gapId/resolve',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const answer = String(req.body?.answer || '').trim();
      const kb = crmS09Store.resolveKbGapToFaq(
        req.crmLocation!.id,
        req.params.id,
        req.params.gapId,
        answer
      );
      if (!kb) {
        res.status(404).json({ error: 'Knowledge base or gap not found' });
        return;
      }
      res.json({ knowledgeBase: kb });
    }
  );

  // Tab 5: Agent Templates
  router.get(
    '/locations/:locationId/ai-agents/templates',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const kind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
      const q = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const pricing = typeof req.query.pricing === 'string' ? req.query.pricing : 'all';
      const templates = AGENT_TEMPLATES_CATALOG.filter((tpl) => {
        if (kind !== 'all' && tpl.kind !== kind) return false;
        if (pricing !== 'all' && tpl.pricing !== pricing) return false;
        if (!q) return true;
        return (
          tpl.name.toLowerCase().includes(q) ||
          tpl.description.toLowerCase().includes(q) ||
          tpl.niche.toLowerCase().includes(q) ||
          tpl.useCase.toLowerCase().includes(q)
        );
      });
      res.json({ templates });
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/templates/:templateId/install',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const installed = crmS09Store.installTemplate(req.crmLocation!.id, req.params.templateId);
      if (!installed) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      auditS09(req, start, 'AI_AGENT_TEMPLATE_INSTALLED', req.originalUrl, {
        templateId: req.params.templateId,
        kind: installed.kind,
      });
      res.status(201).json(installed);
    }
  );

  // Tab 6: Content AI
  router.get(
    '/locations/:locationId/ai-agents/content',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const kind =
        req.query.kind === 'text' || req.query.kind === 'image' ? req.query.kind : undefined;
      const source =
        typeof req.query.source === 'string' ? (req.query.source as ContentAiSource) : 'all';
      res.json(crmS09Store.listContentAi(req.crmLocation!.id, { kind, source }));
    }
  );

  router.post(
    '/locations/:locationId/ai-agents/content/generate',
    requireLocationAccess('ai_agents', 'write'),
    createAiGuardMiddleware({
      endpointTag: 'content_ai_generate',
      estimatedCostCents: (req) => (req.body?.kind === 'image' ? 5 : 1),
    }),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'prompt is required' });
        return;
      }
      const kind = req.body?.kind === 'image' ? 'image' : 'text';
      const source = (
        typeof req.body?.source === 'string' && req.body.source !== 'all'
          ? req.body.source
          : 'social_planner'
      ) as Exclude<ContentAiSource, 'all'>;
      const item = await crmS09Store.generateContentAiWithLlm(req.crmLocation!.id, {
        kind,
        source,
        prompt,
        variations: typeof req.body?.variations === 'number' ? req.body.variations : 2,
        skipSpendCharge: true,
      });
      auditS09(req, start, 'AI_CONTENT_GENERATED', req.originalUrl, {
        itemId: item.id,
        kind,
        source,
      });
      res.status(201).json({ item });
    })
  );

  router.patch(
    '/locations/:locationId/ai-agents/content/:id',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const item = crmS09Store.updateContentAi(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!item) {
        res.status(404).json({ error: 'Content item not found' });
        return;
      }
      auditS09(req, start, 'AI_CONTENT_UPDATED', req.originalUrl, { itemId: item.id });
      res.json({ item });
    }
  );

  router.delete(
    '/locations/:locationId/ai-agents/content/:id',
    requireLocationAccess('ai_agents', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteContentAi(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Content item not found' });
        return;
      }
      auditS09(req, start, 'AI_CONTENT_DELETED', req.originalUrl, { itemId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Tab 7: Agent Logs
  router.get(
    '/locations/:locationId/ai-agents/logs',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        logs: crmS09Store.listAgentLogs(req.crmLocation!.id, {
          product: typeof req.query.product === 'string' ? req.query.product : 'all',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        }),
      });
    }
  );

  // Tab 8: AI Usage
  router.get(
    '/locations/:locationId/ai-agents/usage',
    requireLocationAccess('ai_agents', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const period = (typeof req.query.period === 'string' ? req.query.period : '30d') as AiUsagePeriod;
      res.json({ usage: crmS09Store.getAiUsageOverview(req.crmLocation!.id, period) });
    }
  );

  router.patch(
    '/locations/:locationId/ai-agents/usage/limit',
    requireLocationAccess('ai_agents', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const limitCents = Number(req.body?.spendingLimitCents);
      if (!Number.isFinite(limitCents) || limitCents < 0) {
        res.status(400).json({ error: 'Valid spendingLimitCents is required' });
        return;
      }
      const updated = crmStore.updateWalletSettings(req.crmLocation!.id, {
        aiSpendingLimitCents: Math.floor(limitCents),
        ...(req.body?.aiPlan === 'unlimited' || req.body?.aiPlan === 'pay_per_use'
          ? { aiPlan: req.body.aiPlan }
          : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Wallet not found' });
        return;
      }
      auditS09(req, start, 'AI_SPENDING_LIMIT_UPDATED', req.originalUrl, {
        aiSpendingLimitCents: updated.aiSpendingLimitCents,
        aiPlan: updated.aiPlan,
      });
      res.json({ usage: crmS09Store.getAiUsageOverview(req.crmLocation!.id, '30d') });
    }
  );

  // ==========================================================================
  // AI STUDIO [BETA] — LET'S VIBE
  // ==========================================================================
  router.get(
    '/locations/:locationId/ai-studio/projects',
    requireLocationAccess('ai_studio', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ projects: crmS09Store.listStudioProjects(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/ai-studio/projects/generate',
    requireLocationAccess('ai_studio', 'write'),
    createAiGuardMiddleware({
      endpointTag: 'ai_studio_generate',
      estimatedCostCents: 3,
    }),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'prompt is required' });
        return;
      }
      const assetType = (
        ['funnel', 'website', 'workflow', 'email_campaign', 'form'].includes(
          String(req.body?.assetType)
        )
          ? String(req.body.assetType)
          : 'funnel'
      ) as AiStudioAssetType;
      const project = await crmS09Store.generateStudioProject(req.crmLocation!.id, {
        prompt,
        assetType,
        title: typeof req.body?.title === 'string' ? req.body.title : undefined,
        skipSpendCharge: true,
      });
      auditS09(req, start, 'AI_STUDIO_PROJECT_GENERATED', req.originalUrl, {
        projectId: project.id,
        assetType,
        turboStaticSynced: project.turboStaticSynced,
      });
      res.status(201).json({ project });
    })
  );

  router.post(
    '/locations/:locationId/ai-studio/projects/:id/iterate',
    requireLocationAccess('ai_studio', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const instruction = String(req.body?.instruction || '').trim();
      if (!instruction) {
        res.status(400).json({ error: 'instruction is required' });
        return;
      }
      const project = crmS09Store.iterateStudioProject(
        req.crmLocation!.id,
        req.params.id,
        instruction
      );
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      res.json({ project });
    }
  );

  router.post(
    '/locations/:locationId/ai-studio/projects/:id/publish',
    requireLocationAccess('ai_studio', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const project = crmS09Store.publishStudioProject(req.crmLocation!.id, req.params.id);
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      auditS09(req, start, 'AI_STUDIO_PROJECT_PUBLISHED', req.originalUrl, {
        projectId: project.id,
      });
      res.json({ project });
    }
  );

  router.patch(
    '/locations/:locationId/ai-studio/projects/:id',
    requireLocationAccess('ai_studio', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const project = crmS09Store.updateStudioProject(
        req.crmLocation!.id,
        req.params.id,
        req.body ?? {}
      );
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      auditS09(req, start, 'AI_STUDIO_PROJECT_UPDATED', req.originalUrl, {
        projectId: project.id,
      });
      res.json({ project });
    }
  );

  router.delete(
    '/locations/:locationId/ai-studio/projects/:id',
    requireLocationAccess('ai_studio', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS09Store.deleteStudioProject(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      auditS09(req, start, 'AI_STUDIO_PROJECT_DELETED', req.originalUrl, {
        projectId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  return router;
}
