import { Request, RequestHandler, Response, Router } from 'express';
import { ACTION_CATALOG, TRIGGER_CATALOG, WORKFLOW_RECIPES } from '@kore-base/shared';
import { crmS08Store, detectGoToLoop, isSafeHttpUrl } from '../db/crm-s08-store';
import { dbRepo } from '../db/repository';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import { createPublicRouteRateLimitMiddleware } from '../security/rate-limit-layers';

function auditS08(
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

export function createCrmS08Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/automation', requireAuth);

  // Catalog (Triggers, Actions, 18 Recipes)
  router.get(
    '/locations/:locationId/automation/catalog',
    requireLocationAccess('automation', 'read'),
    (_req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        triggers: TRIGGER_CATALOG,
        actions: ACTION_CATALOG,
        recipes: WORKFLOW_RECIPES,
      });
    }
  );

  // Overview
  router.get(
    '/locations/:locationId/automation/overview',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const range = req.query.range === '30d' ? '30d' : '7d';
      res.json({ overview: crmS08Store.getOverview(req.crmLocation!.id, range) });
    }
  );

  // Global Workflow Settings
  router.get(
    '/locations/:locationId/automation/settings',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS08Store.getGlobalSettings(req.crmLocation!.id) });
    }
  );

  router.patch(
    '/locations/:locationId/automation/settings',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const settings = crmS08Store.updateGlobalSettings(req.crmLocation!.id, req.body ?? {});
      auditS08(req, start, 'AUTOMATION_GLOBAL_SETTINGS_UPDATED', req.originalUrl, {});
      res.json({ settings });
    }
  );

  // Folders
  router.get(
    '/locations/:locationId/automation/folders',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ folders: crmS08Store.listFolders(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/automation/folders',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const folder = crmS08Store.createFolder(req.crmLocation!.id, name);
      auditS08(req, start, 'AUTOMATION_FOLDER_CREATED', req.originalUrl, {
        folderId: folder.id,
      });
      res.status(201).json({ folder });
    }
  );

  router.patch(
    '/locations/:locationId/automation/folders/:id',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const folder = crmS08Store.updateFolder(req.crmLocation!.id, req.params.id, name);
      if (!folder) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_FOLDER_UPDATED', req.originalUrl, {
        folderId: folder.id,
      });
      res.json({ folder });
    }
  );

  router.delete(
    '/locations/:locationId/automation/folders/:id',
    requireLocationAccess('automation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS08Store.deleteFolder(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_FOLDER_DELETED', req.originalUrl, {
        folderId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  // Workflows CRUD & Bulk
  router.get(
    '/locations/:locationId/automation/workflows',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const workflows = crmS08Store.listWorkflows(req.crmLocation!.id, {
        tab: typeof req.query.tab === 'string' ? req.query.tab : undefined,
        folderId: typeof req.query.folderId === 'string' ? req.query.folderId : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json({
        workflows,
        folders: crmS08Store.listFolders(req.crmLocation!.id),
      });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      if (Array.isArray(req.body?.nodes)) {
        if (detectGoToLoop(req.body.nodes)) {
          res.status(400).json({ error: 'Infinite loop detected in Go To node' });
          return;
        }
        for (const n of req.body.nodes) {
          if (n?.type === 'custom_webhook' && typeof n?.config?.url === 'string' && n.config.url.trim()) {
            if (!isSafeHttpUrl(n.config.url.trim())) {
              res.status(400).json({ error: 'Unsafe webhook URL blocked by SSRF guard' });
              return;
            }
          }
        }
      }
      const workflow = crmS08Store.createWorkflow(req.crmLocation!.id, req.body ?? {});
      auditS08(req, start, 'AUTOMATION_WORKFLOW_CREATED', req.originalUrl, {
        workflowId: workflow.id,
      });
      res.status(201).json({ workflow });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/bulk',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ids = Array.isArray(req.body?.workflowIds) ? req.body.workflowIds.map(String) : [];
      const action = String(req.body?.action || '');
      if (
        ids.length === 0 ||
        !['publish', 'draft', 'move_folder', 'delete'].includes(action)
      ) {
        res.status(400).json({ error: 'workflowIds and valid action are required' });
        return;
      }
      const affected = crmS08Store.bulkAction(
        req.crmLocation!.id,
        ids,
        action as 'publish' | 'draft' | 'move_folder' | 'delete',
        typeof req.body?.folderId === 'string' ? req.body.folderId : null
      );
      auditS08(req, start, 'AUTOMATION_WORKFLOW_BULK', req.originalUrl, { action, affected });
      res.json({ affected });
    }
  );

  router.get(
    '/locations/:locationId/automation/workflows/:id',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const wf = crmS08Store.getWorkflow(req.crmLocation!.id, req.params.id);
      if (!wf) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      res.json({ workflow: wf });
    }
  );

  router.patch(
    '/locations/:locationId/automation/workflows/:id',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS08Store.updateWorkflow(
        req.crmLocation!.id,
        req.params.id,
        req.body ?? {}
      );
      if (result.error === 'not_found') {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      if (result.error === 'go_to_loop_detected') {
        res.status(400).json({ error: 'Infinite loop detected in Go To node' });
        return;
      }
      if (result.error === 'unsafe_webhook_url') {
        res.status(400).json({ error: 'Unsafe webhook URL blocked by SSRF guard' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_WORKFLOW_UPDATED', req.originalUrl, {
        workflowId: result.workflow!.id,
        status: result.workflow!.status,
      });
      res.json({ workflow: result.workflow });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/:id/clone',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const cloned = crmS08Store.cloneWorkflow(req.crmLocation!.id, req.params.id);
      if (!cloned) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_WORKFLOW_CLONED', req.originalUrl, {
        sourceId: req.params.id,
        workflowId: cloned.id,
      });
      res.status(201).json({ workflow: cloned });
    }
  );

  router.delete(
    '/locations/:locationId/automation/workflows/:id',
    requireLocationAccess('automation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS08Store.deleteWorkflow(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_WORKFLOW_DELETED', req.originalUrl, {
        workflowId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  // Build with AI & Test Runner
  router.post(
    '/locations/:locationId/automation/workflows/:id/build-with-ai',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'prompt is required' });
        return;
      }
      const generated = crmS08Store.generateNodesFromPrompt(prompt);
      const updated = crmS08Store.updateWorkflow(req.crmLocation!.id, req.params.id, generated);
      if (updated.error) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      res.json({ workflow: updated.workflow, generated });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/:id/test',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS08Store.runWorkflowForContact(req.crmLocation!.id, req.params.id, {
        contactName: String(req.body?.contactName || 'Test Contact'),
        contactEmail: String(req.body?.contactEmail || 'test@example.com'),
        triggerEvent: 'manual_test',
        payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {},
      });
      if (!result) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      auditS08(req, start, 'AUTOMATION_WORKFLOW_TESTED', req.originalUrl, {
        workflowId: req.params.id,
        enrollmentId: result.enrollment.id,
      });
      res.status(201).json(result);
    }
  );

  // Enrollment History & Execution Logs
  router.get(
    '/locations/:locationId/automation/workflows/:id/enrollments',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        enrollments: crmS08Store.listEnrollments(req.crmLocation!.id, req.params.id),
      });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/:id/enrollments/:enrollmentId/remove',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const enr = crmS08Store.removeEnrollment(
        req.crmLocation!.id,
        req.params.id,
        req.params.enrollmentId
      );
      if (!enr) {
        res.status(404).json({ error: 'Enrollment not found' });
        return;
      }
      res.json({ enrollment: enr });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/:id/enrollments/:enrollmentId/advance',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const enr = crmS08Store.advanceEnrollment(
        req.crmLocation!.id,
        req.params.id,
        req.params.enrollmentId
      );
      if (!enr) {
        res.status(404).json({ error: 'Enrollment not found' });
        return;
      }
      res.json({ enrollment: enr });
    }
  );

  router.get(
    '/locations/:locationId/automation/workflows/:id/logs',
    requireLocationAccess('automation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ logs: crmS08Store.listLogs(req.crmLocation!.id, req.params.id) });
    }
  );

  router.post(
    '/locations/:locationId/automation/workflows/:id/logs/:logId/retry',
    requireLocationAccess('automation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const retried = crmS08Store.retryLog(
        req.crmLocation!.id,
        req.params.id,
        req.params.logId
      );
      if (!retried) {
        res.status(404).json({ error: 'Log not found' });
        return;
      }
      res.status(201).json({ log: retried });
    }
  );

  return router;
}

// Public Inbound Workflow Webhook Receiver (/api/public/wf/:token)
export function createPublicWorkflowWebhookRouter(): Router {
  const router = Router();
  router.use(createPublicRouteRateLimitMiddleware('wf'));

  router.post('/:token', (req: Request & { rawBody?: Buffer }, res: Response) => {
    const rawBody =
      req.rawBody ??
      Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');
    const timestamp = String(req.headers['x-webhook-timestamp'] || '');
    const signature = String(req.headers['x-webhook-signature'] || '');
    const payload =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

    const result = crmS08Store.triggerByInboundWebhook(
      req.params.token,
      rawBody,
      timestamp,
      signature,
      payload
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ received: true, enrollmentId: result.enrollmentId });
  });

  return router;
}
