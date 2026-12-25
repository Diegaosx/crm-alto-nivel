import { Request, RequestHandler, Response, Router } from 'express';
import {
  CONVERSATION_BULK_OPERATIONS,
  ConversationBulkOperation,
  ConversationChannel,
  InboxQuickTab,
  InboxScope,
  ManualActionOutcome,
  ManualActionType,
} from '@kore-base/shared';
import { crmS06Store } from '../db/crm-s06-store';
import { dbRepo } from '../db/repository';
import {
  CrmAuthenticatedRequest,
  isRestrictedToAssignedData,
  matchesAssignedUser,
  requireLocationAccess,
} from '../security/crm-rbac';
import { isSafeOutboundUrlSync } from '../security/ssrf-guard';
import { createPublicRouteRateLimitMiddleware } from '../security/rate-limit-layers';

const BULK_OP_SET = new Set<string>(CONVERSATION_BULK_OPERATIONS);

function assignedFilterFor(req: CrmAuthenticatedRequest): string[] | undefined {
  if (!isRestrictedToAssignedData(req) || !req.auth) return undefined;
  return [req.auth.email, req.auth.sub];
}

function assertThreadAccessible(req: CrmAuthenticatedRequest, res: Response, threadId: string): boolean {
  if (!isRestrictedToAssignedData(req)) return true;
  const found = crmS06Store.getThreadWithMessages(req.crmLocation!.id, threadId);
  if (found && !matchesAssignedUser(found.thread.assignedTo, req)) {
    res.status(403).json({ error: 'Access restricted to assigned records only' });
    return false;
  }
  return true;
}

function assertManualActionAccessible(req: CrmAuthenticatedRequest, res: Response, id: string): boolean {
  if (!isRestrictedToAssignedData(req)) return true;
  const item = crmS06Store.getManualActionById(req.crmLocation!.id, id);
  if (item && !matchesAssignedUser(item.assignedTo, req)) {
    res.status(403).json({ error: 'Access restricted to assigned records only' });
    return false;
  }
  return true;
}
const VALID_OUTCOMES = new Set<ManualActionOutcome>([
  'pending',
  'answered',
  'no_answer',
  'voicemail',
  'busy',
  'completed',
]);

function auditS06(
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

export function createCrmS06Router(requireAuth: RequestHandler): Router {
  const router = Router();
  const guardedPrefixes = [
    '/locations/:locationId/conversations',
    '/locations/:locationId/manual-actions',
    '/locations/:locationId/snippets',
    '/locations/:locationId/trigger-links',
  ];
  for (const p of guardedPrefixes) router.use(p, requireAuth);

  // ==========================================================================
  // CONVERSATIONS ANALYTICS & SETTINGS (MUST PRECEDE :threadId)
  // ==========================================================================
  router.get(
    '/locations/:locationId/conversations/analytics',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ analytics: crmS06Store.getAnalytics(req.crmLocation!.id, assignedFilterFor(req)) });
    }
  );

  router.get(
    '/locations/:locationId/conversations/settings',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS06Store.getSettings(req.crmLocation!.id) });
    }
  );

  router.patch(
    '/locations/:locationId/conversations/settings',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const settings = crmS06Store.updateSettings(req.crmLocation!.id, req.body ?? {});
      auditS06(req, start, 'CONVERSATIONS_SETTINGS_UPDATED', req.originalUrl, {
        slaTargetMinutes: settings.slaTargetMinutes,
        turboStaticChatEnabled: settings.turboStaticChatEnabled,
      });
      res.json({ settings });
    }
  );

  router.post(
    '/locations/:locationId/conversations/compose',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const contactName = String(req.body?.contactName || '').trim();
      const body = String(req.body?.body || '').trim();
      if (!contactName || !body) {
        res.status(400).json({ error: 'contactName and body are required' });
        return;
      }
      const result = crmS06Store.composeNewThread(req.crmLocation!.id, {
        contactName,
        contactEmail: typeof req.body?.contactEmail === 'string' ? req.body.contactEmail : '',
        contactPhone: typeof req.body?.contactPhone === 'string' ? req.body.contactPhone : '',
        channel: (req.body?.channel || 'sms') as ConversationChannel,
        subject: typeof req.body?.subject === 'string' ? req.body.subject : undefined,
        body,
        authorName: req.auth?.email ?? 'Team Member',
        authorEmail: req.auth?.email ?? undefined,
        assignedTo: isRestrictedToAssignedData(req)
          ? req.auth!.email
          : typeof req.body?.assignedTo === 'string'
            ? req.body.assignedTo
            : req.auth?.email ?? null,
      });
      auditS06(req, start, 'CONVERSATION_COMPOSED', req.originalUrl, {
        threadId: result.thread.id,
        channel: result.message.channel,
      });
      res.status(201).json(result);
    }
  );

  router.post(
    '/locations/:locationId/conversations/bulk',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const op = String(req.body?.operation || '') as ConversationBulkOperation;
      if (!BULK_OP_SET.has(op)) {
        res.status(400).json({ error: 'Invalid bulk operation' });
        return;
      }
      const threadIds = Array.isArray(req.body?.threadIds)
        ? (req.body.threadIds as string[]).filter((id) => typeof id === 'string')
        : [];
      if (isRestrictedToAssignedData(req)) {
        for (const tid of threadIds) {
          if (!assertThreadAccessible(req, res, tid)) return;
        }
      }
      const result = crmS06Store.runBulkThreadOperation(
        req.crmLocation!.id,
        op,
        threadIds,
        typeof req.body?.assignedTo === 'string' ? req.body.assignedTo : null
      );
      auditS06(req, start, 'CONVERSATIONS_BULK_ACTION', req.originalUrl, {
        operation: op,
        affected: result.affected,
      });
      res.json(result);
    }
  );

  // ==========================================================================
  // THREADS & MESSAGES
  // ==========================================================================
  router.get(
    '/locations/:locationId/conversations',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const restricted = assignedFilterFor(req);
      const threads = crmS06Store.listThreads(req.crmLocation!.id, {
        scope: (typeof req.query.scope === 'string' ? req.query.scope : 'team_inbox') as InboxScope,
        quickTab: (typeof req.query.quickTab === 'string'
          ? req.query.quickTab
          : 'all') as InboxQuickTab,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        channel: typeof req.query.channel === 'string' ? req.query.channel : undefined,
        direction: typeof req.query.direction === 'string' ? req.query.direction : undefined,
        assignedTo: typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined,
        assignedToMatches: restricted,
        slaStatus: typeof req.query.slaStatus === 'string' ? req.query.slaStatus : undefined,
        tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
        currentUserEmail: req.auth?.email,
      });
      const allForCounts = crmS06Store.listThreads(req.crmLocation!.id, {
        scope: 'all',
        quickTab: 'all',
        assignedToMatches: restricted,
      });
      res.json({
        threads,
        counts: {
          unread: allForCounts.filter((t) => t.unreadCount > 0).length,
          all: allForCounts.length,
          recent: allForCounts.length,
          starred: allForCounts.filter((t) => t.starred).length,
        },
      });
    }
  );

  router.get(
    '/locations/:locationId/conversations/:threadId',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertThreadAccessible(req, res, req.params.threadId)) return;
      const found = crmS06Store.getThreadWithMessages(req.crmLocation!.id, req.params.threadId);
      if (!found) {
        res.status(404).json({ error: 'Conversation thread not found' });
        return;
      }
      res.json(found);
    }
  );

  router.patch(
    '/locations/:locationId/conversations/:threadId',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertThreadAccessible(req, res, req.params.threadId)) return;
      const updated = crmS06Store.updateThread(
        req.crmLocation!.id,
        req.params.threadId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Conversation thread not found' });
        return;
      }
      res.json({ thread: updated });
    }
  );

  router.delete(
    '/locations/:locationId/conversations/:threadId',
    requireLocationAccess('conversations', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertThreadAccessible(req, res, req.params.threadId)) return;
      const ok = crmS06Store.deleteThread(req.crmLocation!.id, req.params.threadId);
      if (!ok) {
        res.status(404).json({ error: 'Conversation thread not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/conversations/:threadId/messages',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertThreadAccessible(req, res, req.params.threadId)) return;
      const body = String(req.body?.body || '').trim();
      if (!body) {
        res.status(400).json({ error: 'Message body is required' });
        return;
      }
      const channel = (req.body?.channel || 'sms') as ConversationChannel;
      const direction = channel === 'internal_comment' ? 'internal' : 'outbound';
      const message = crmS06Store.addMessage(req.crmLocation!.id, req.params.threadId, {
        channel,
        direction,
        subject: typeof req.body?.subject === 'string' ? req.body.subject : undefined,
        body,
        authorName: req.auth?.email ?? 'Team Member',
        authorEmail: req.auth?.email ?? undefined,
        attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : undefined,
        paymentAmountCents:
          typeof req.body?.paymentAmountCents === 'number'
            ? req.body.paymentAmountCents
            : undefined,
        scheduledFor:
          typeof req.body?.scheduledFor === 'string' ? req.body.scheduledFor : null,
      });
      if (!message) {
        res.status(404).json({ error: 'Conversation thread not found' });
        return;
      }
      auditS06(req, start, 'CONVERSATION_MESSAGE_SENT', req.originalUrl, {
        threadId: req.params.threadId,
        channel,
        direction,
      });
      res.status(201).json({ message });
    }
  );

  router.post(
    '/locations/:locationId/conversations/:threadId/ai-suggest',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertThreadAccessible(req, res, req.params.threadId)) return;
      const found = crmS06Store.getThreadWithMessages(req.crmLocation!.id, req.params.threadId);
      if (!found) {
        res.status(404).json({ error: 'Conversation thread not found' });
        return;
      }
      const locale = String(req.body?.locale || 'pt-BR');
      const firstName = found.thread.contactName.split(' ')[0] || found.thread.contactName;
      const suggestion = locale.startsWith('es')
        ? `Hola ${firstName}, con gusto te ayudamos con tu consulta. Podemos confirmarte el horario ideal hoy mismo o enviarte el enlace directo de reserva.`
        : locale.startsWith('en')
          ? `Hi ${firstName}, happy to help with that! We can confirm your preferred time today or send over the direct booking link right away.`
          : `Olá ${firstName}, podemos confirmar essa informação agora mesmo para você. Prefere escolher um novo horário pelo nosso link de agenda ou continuar por aqui?`;
      res.json({ suggestion });
    }
  );

  // ==========================================================================
  // MANUAL ACTIONS (POWER DIALER / SMS QUEUE)
  // ==========================================================================
  router.get(
    '/locations/:locationId/manual-actions',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const allItems = crmS06Store.listManualActions(req.crmLocation!.id, {
        workflow: typeof req.query.workflow === 'string' ? req.query.workflow : undefined,
        assignee: typeof req.query.assignee === 'string' ? req.query.assignee : undefined,
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
      });
      const items = isRestrictedToAssignedData(req)
        ? allItems.filter((item) => matchesAssignedUser(item.assignedTo, req))
        : allItems;
      res.json({ manualActions: items });
    }
  );

  router.post(
    '/locations/:locationId/manual-actions',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const item = crmS06Store.createManualAction(req.crmLocation!.id, {
        workflowName: String(req.body?.workflowName || 'Manual Outreach'),
        contactName: String(req.body?.contactName || 'Contact'),
        contactPhone: String(req.body?.contactPhone || ''),
        assignedTo: isRestrictedToAssignedData(req)
          ? req.auth!.email
          : String(req.body?.assignedTo || req.auth?.email || 'sales@crm.local'),
        type: (req.body?.type === 'sms' ? 'sms' : 'call') as ManualActionType,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : '',
      });
      res.status(201).json({ manualAction: item });
    }
  );

  router.patch(
    '/locations/:locationId/manual-actions/:id',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertManualActionAccessible(req, res, req.params.id)) return;
      const statusRaw = req.body?.status as ManualActionOutcome | undefined;
      if (statusRaw && !VALID_OUTCOMES.has(statusRaw)) {
        res.status(400).json({ error: 'Invalid manual action status' });
        return;
      }
      const updated = crmS06Store.updateManualAction(req.crmLocation!.id, req.params.id, {
        status: statusRaw,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Manual action not found' });
        return;
      }
      res.json({ manualAction: updated });
    }
  );

  router.delete(
    '/locations/:locationId/manual-actions/:id',
    requireLocationAccess('conversations', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertManualActionAccessible(req, res, req.params.id)) return;
      if (!crmS06Store.deleteManualAction(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Manual action not found' });
        return;
      }
      auditS06(req, start, 'MANUAL_ACTION_DELETED', req.originalUrl, { id: req.params.id });
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // SNIPPETS
  // ==========================================================================
  router.get(
    '/locations/:locationId/snippets',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const folder = typeof req.query.folder === 'string' ? req.query.folder : undefined;
      res.json({ snippets: crmS06Store.listSnippets(req.crmLocation!.id, folder) });
    }
  );

  router.post(
    '/locations/:locationId/snippets',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const body = String(req.body?.body || '').trim();
      if (!name || !body) {
        res.status(400).json({ error: 'name and body are required' });
        return;
      }
      const snippet = crmS06Store.createSnippet(req.crmLocation!.id, {
        name,
        folder: typeof req.body?.folder === 'string' ? req.body.folder : 'General',
        type: req.body?.type === 'email' ? 'email' : 'text',
        subject: typeof req.body?.subject === 'string' ? req.body.subject : '',
        body,
      });
      res.status(201).json({ snippet });
    }
  );

  router.patch(
    '/locations/:locationId/snippets/:id',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS06Store.updateSnippet(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Snippet not found' });
        return;
      }
      res.json({ snippet: updated });
    }
  );

  router.delete(
    '/locations/:locationId/snippets/:id',
    requireLocationAccess('conversations', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!crmS06Store.deleteSnippet(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Snippet not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // TRIGGER LINKS
  // ==========================================================================
  router.get(
    '/locations/:locationId/trigger-links',
    requireLocationAccess('conversations', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ triggerLinks: crmS06Store.listTriggerLinks(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/trigger-links',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const targetUrl = String(req.body?.targetUrl || '').trim();
      if (!name || !isSafeOutboundUrlSync(targetUrl, { allowHttp: true, allowLocalhostInDev: false })) {
        res.status(400).json({ error: 'Valid name and safe public http(s) targetUrl are required' });
        return;
      }
      const triggerLink = crmS06Store.createTriggerLink(req.crmLocation!.id, { name, targetUrl });
      res.status(201).json({ triggerLink });
    }
  );

  router.patch(
    '/locations/:locationId/trigger-links/:id',
    requireLocationAccess('conversations', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (
        typeof req.body?.targetUrl === 'string' &&
        !isSafeOutboundUrlSync(req.body.targetUrl.trim(), { allowHttp: true, allowLocalhostInDev: false })
      ) {
        res.status(400).json({ error: 'targetUrl must be a safe public http:// or https:// URL' });
        return;
      }
      const updated = crmS06Store.updateTriggerLink(
        req.crmLocation!.id,
        req.params.id,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Trigger link not found' });
        return;
      }
      res.json({ triggerLink: updated });
    }
  );

  router.delete(
    '/locations/:locationId/trigger-links/:id',
    requireLocationAccess('conversations', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!crmS06Store.deleteTriggerLink(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Trigger link not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  return router;
}

// Public Trigger Link click tracker (mounted at /api/public/t)
export function createPublicTriggerLinkRouter(): Router {
  const router = Router();
  router.use(createPublicRouteRateLimitMiddleware('t'));
  router.get('/:shortCode', (req: Request, res: Response) => {
    const link = crmS06Store.recordTriggerLinkClick(req.params.shortCode);
    if (!link || !isSafeOutboundUrlSync(link.targetUrl, { allowHttp: true, allowLocalhostInDev: false })) {
      res.status(404).json({ error: 'Trigger link not found' });
      return;
    }
    if (req.query.format === 'json') {
      const { locationId: _loc, ...publicLink } = link;
      res.json({ link: publicLink });
      return;
    }
    res.redirect(302, link.targetUrl);
  });
  return router;
}
