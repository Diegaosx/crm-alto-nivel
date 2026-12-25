import { RequestHandler, Response, Router } from 'express';
import {
  CONTACT_BULK_ACTION_TYPES,
  ContactBulkActionType,
  DASHBOARD_CATALOG_TOTAL_COUNT,
  DASHBOARD_THEMES,
  DASHBOARD_WIDGET_CATEGORIES,
  Locale,
  buildDashboardWidgetCatalog,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { crmS04Store } from '../db/crm-s04-store';
import { dbRepo } from '../db/repository';
import {
  CrmAuthenticatedRequest,
  isRestrictedToAssignedData,
  matchesAssignedUser,
  requireLocationAccess,
} from '../security/crm-rbac';
import { createResourceRateLimitMiddleware } from '../security/rate-limit-layers';

const BULK_ACTION_SET = new Set<string>(CONTACT_BULK_ACTION_TYPES);

function assignedFilterFor(req: CrmAuthenticatedRequest): string[] | undefined {
  if (!isRestrictedToAssignedData(req) || !req.auth) return undefined;
  return [req.auth.email, req.auth.sub];
}

function assertContactAccessible(req: CrmAuthenticatedRequest, res: Response, contactId: string): boolean {
  if (!isRestrictedToAssignedData(req)) return true;
  const contact = crmS04Store.getContactById(req.crmLocation!.id, contactId);
  if (contact && !matchesAssignedUser(contact.assignedTo, req)) {
    res.status(403).json({ error: 'Access restricted to assigned records only' });
    return false;
  }
  return true;
}

function getReqLocale(req: CrmAuthenticatedRequest): Locale {
  const q = req.query?.locale;
  if (typeof q === 'string' && q.trim()) return normalizeCrmLocale(q);
  const accept = req.headers['accept-language'];
  if (typeof accept === 'string' && accept.trim()) return normalizeCrmLocale(accept.split(',')[0]);
  return req.crmLocation?.platformLocale ?? 'pt-BR';
}

function auditS04(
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

export function createCrmS04Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/dashboards', requireAuth);
  router.use('/locations/:locationId/contacts', requireAuth);
  router.use('/locations/:locationId/contacts-export', requireAuth);
  router.use('/locations/:locationId/contacts-restore', requireAuth);
  router.use('/locations/:locationId/smart-lists', requireAuth);
  router.use('/locations/:locationId/bulk-actions', requireAuth);
  router.use('/locations/:locationId/tasks', requireAuth);
  router.use('/locations/:locationId/companies', requireAuth);

  // --------------------------------------------------------------------------
  // DASHBOARDS & 235-WIDGET CATALOG
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/dashboards/catalog',
    requireLocationAccess('dashboard', 'read'),
    (_req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        totalCount: DASHBOARD_CATALOG_TOTAL_COUNT,
        categories: DASHBOARD_WIDGET_CATEGORIES,
        themes: DASHBOARD_THEMES,
        widgets: buildDashboardWidgetCatalog(),
      });
    }
  );

  router.post(
    '/locations/:locationId/dashboards/clear-examples',
    requireLocationAccess('dashboard', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS04Store.clearExampleRecords(req.crmLocation!.id);
      auditS04(req, start, 'DASHBOARD_EXAMPLES_CLEARED', req.originalUrl, result);
      res.json(result);
    }
  );

  router.get(
    '/locations/:locationId/dashboards',
    requireLocationAccess('dashboard', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const locId = req.crmLocation!.id;
      const dashboards = crmS04Store.listDashboards(locId);
      const metrics = crmS04Store.getDashboardMetrics(locId);
      const allTasks = crmS04Store.listTasks(locId);
      const tasks = isRestrictedToAssignedData(req)
        ? allTasks.filter((t) => matchesAssignedUser(t.assignedTo, req))
        : allTasks;
      res.json({ dashboards, metrics, tasks });
    }
  );

  router.post(
    '/locations/:locationId/dashboards',
    requireLocationAccess('dashboard', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const created = crmS04Store.createDashboard(
        req.crmLocation!.id,
        String(req.body?.name || 'New Dashboard'),
        req.body?.theme || 'clean_light'
      );
      auditS04(req, start, 'DASHBOARD_CREATED', req.originalUrl, { dashboardId: created.id });
      res.status(201).json({ dashboard: created });
    }
  );

  router.get(
    '/locations/:locationId/dashboards/:dashboardId',
    requireLocationAccess('dashboard', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const dashboard = crmS04Store.getDashboard(req.crmLocation!.id, req.params.dashboardId);
      if (!dashboard) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      res.json({ dashboard });
    }
  );

  router.patch(
    '/locations/:locationId/dashboards/:dashboardId',
    requireLocationAccess('dashboard', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS04Store.updateDashboard(
        req.crmLocation!.id,
        req.params.dashboardId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      auditS04(req, start, 'DASHBOARD_UPDATED', req.originalUrl, { dashboardId: updated.id });
      res.json({ dashboard: updated });
    }
  );

  router.post(
    '/locations/:locationId/dashboards/:dashboardId/clone',
    requireLocationAccess('dashboard', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const cloned = crmS04Store.cloneDashboard(req.crmLocation!.id, req.params.dashboardId);
      if (!cloned) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      auditS04(req, start, 'DASHBOARD_CLONED', req.originalUrl, {
        sourceDashboardId: req.params.dashboardId,
        dashboardId: cloned.id,
      });
      res.status(201).json({ dashboard: cloned });
    }
  );

  router.delete(
    '/locations/:locationId/dashboards/:dashboardId',
    requireLocationAccess('dashboard', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const existing = crmS04Store.listDashboards(req.crmLocation!.id);
      if (!existing.some((d) => d.id === req.params.dashboardId)) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      if (existing.length <= 1) {
        res.status(400).json({ error: 'Cannot delete the last remaining dashboard' });
        return;
      }
      const ok = crmS04Store.deleteDashboard(req.crmLocation!.id, req.params.dashboardId);
      if (!ok) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      auditS04(req, start, 'DASHBOARD_DELETED', req.originalUrl, { dashboardId: req.params.dashboardId });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/dashboards/:dashboardId/summary',
    requireLocationAccess('dashboard', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const dashboard = crmS04Store.getDashboard(req.crmLocation!.id, req.params.dashboardId);
      if (!dashboard) {
        res.status(404).json({ error: 'Dashboard not found' });
        return;
      }
      const locale = getReqLocale(req);
      const metrics = crmS04Store.getDashboardMetrics(req.crmLocation!.id);
      const range = String(req.body?.dateRange || dashboard.dateRange || 'last_30_days');
      const summaries: Record<Locale, string> = {
        'pt-BR': `Resumo executivo — ${dashboard.name} (${range}): ${metrics.totalContacts} contato(s) ativos, ${metrics.pendingTasksCount} tarefa(s) pendentes, ${dashboard.widgets.length} widget(s) monitorados e conversão média estimada de 25% no funil. Recomendação: priorize o follow-up imediato nas tarefas atrasadas e acelere o canal com maior taxa de ganho.`,
        es: `Resumen ejecutivo — ${dashboard.name} (${range}): ${metrics.totalContacts} contacto(s) activos, ${metrics.pendingTasksCount} tarea(s) pendientes, ${dashboard.widgets.length} widget(s) monitoreados y conversión media estimada del 25%. Recomendación: priorice las tareas vencidas y escale la fuente con mayor tasa de cierre.`,
        en: `Executive summary — ${dashboard.name} (${range}): ${metrics.totalContacts} active contact(s), ${metrics.pendingTasksCount} pending task(s), ${dashboard.widgets.length} monitored widget(s), and an estimated 25% funnel conversion rate. Recommendation: prioritize overdue follow-ups and scale the highest win-rate lead source.`,
      };
      auditS04(req, start, 'DASHBOARD_SUMMARY_GENERATED', req.originalUrl, {
        dashboardId: dashboard.id,
        dateRange: range,
      });
      res.json({ summary: summaries[locale], metrics, generatedAt: new Date().toISOString() });
    }
  );

  // --------------------------------------------------------------------------
  // CONTACTS, 360 DETAIL, BULK ACTIONS & RESTORE
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/contacts',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const result = crmS04Store.listContacts(req.crmLocation!.id, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        smartListId: typeof req.query.smartListId === 'string' ? req.query.smartListId : undefined,
        tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
        source: typeof req.query.source === 'string' ? req.query.source : undefined,
        assignedTo: typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined,
        assignedToMatches: assignedFilterFor(req),
        sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
        order: req.query.order === 'asc' ? 'asc' : 'desc',
        page: Number(req.query.page) || 1,
        pageSize: Number(req.query.pageSize) || 25,
      });
      res.json(result);
    }
  );

  router.post(
    '/locations/:locationId/contacts',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const input = isRestrictedToAssignedData(req)
        ? { ...(req.body ?? {}), assignedTo: req.auth!.email }
        : req.body ?? {};
      const created = crmS04Store.createContact(
        req.crmLocation!.id,
        input,
        req.auth?.email ?? 'unknown'
      );
      auditS04(req, start, 'CONTACT_CREATED', req.originalUrl, { contactId: created.id });
      res.status(201).json({ contact: created });
    }
  );

  router.post(
    '/locations/:locationId/contacts/bulk',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const operation = String(req.body?.operation || '') as ContactBulkActionType;
      const contactIds = Array.isArray(req.body?.contactIds)
        ? (req.body.contactIds as string[]).filter((id) => typeof id === 'string')
        : [];
      if (!BULK_ACTION_SET.has(operation)) {
        res.status(400).json({ error: 'Invalid bulk action operation' });
        return;
      }
      if (isRestrictedToAssignedData(req)) {
        for (const cid of contactIds) {
          if (!assertContactAccessible(req, res, cid)) return;
        }
      }
      const record = crmS04Store.runBulkAction(
        req.crmLocation!.id,
        operation,
        contactIds,
        req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {},
        req.auth?.email ?? 'unknown'
      );
      auditS04(req, start, 'CONTACTS_BULK_ACTION', req.originalUrl, {
        operation,
        total: record.stats.total,
        success: record.stats.success,
      });
      res.status(201).json({ bulkAction: record });
    }
  );

  router.get(
    '/locations/:locationId/contacts-export',
    requireLocationAccess('contacts', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const csv = crmS04Store.exportContactsCsv(req.crmLocation!.id, assignedFilterFor(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/locations/:locationId/contacts-restore',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const result = crmS04Store.listContacts(req.crmLocation!.id, {
        onlyDeleted: true,
        assignedToMatches: assignedFilterFor(req),
        pageSize: 100,
      });
      res.json({ items: result.items, total: result.total });
    }
  );

  router.post(
    '/locations/:locationId/contacts-restore',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ids = Array.isArray(req.body?.contactIds)
        ? (req.body.contactIds as string[]).filter((id) => typeof id === 'string')
        : [];
      if (isRestrictedToAssignedData(req)) {
        for (const cid of ids) {
          if (!assertContactAccessible(req, res, cid)) return;
        }
      }
      const restoredCount = crmS04Store.restoreContacts(req.crmLocation!.id, ids);
      auditS04(req, start, 'CONTACTS_RESTORED', req.originalUrl, { restoredCount });
      res.json({ restoredCount });
    }
  );

  router.get(
    '/locations/:locationId/contacts/:contactId',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const detail = crmS04Store.getContactDetail(req.crmLocation!.id, req.params.contactId);
      if (!detail) {
        res.status(404).json({ error: 'Contact not found' });
        return;
      }
      res.json(detail);
    }
  );

  router.patch(
    '/locations/:locationId/contacts/:contactId',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      if (
        isRestrictedToAssignedData(req) &&
        typeof req.body?.assignedTo === 'string' &&
        req.body.assignedTo.trim() &&
        !matchesAssignedUser(req.body.assignedTo, req)
      ) {
        res.status(403).json({ error: 'Restricted users cannot reassign contacts to other users' });
        return;
      }
      const updated = crmS04Store.updateContact(
        req.crmLocation!.id,
        req.params.contactId,
        req.body ?? {},
        req.auth?.email ?? 'unknown'
      );
      if (!updated) {
        res.status(404).json({ error: 'Contact not found' });
        return;
      }
      auditS04(req, start, 'CONTACT_UPDATED', req.originalUrl, { contactId: updated.id });
      res.json({ contact: updated });
    }
  );

  router.delete(
    '/locations/:locationId/contacts/:contactId',
    requireLocationAccess('contacts', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const count = crmS04Store.softDeleteContacts(req.crmLocation!.id, [req.params.contactId]);
      if (count === 0) {
        res.status(404).json({ error: 'Contact not found' });
        return;
      }
      auditS04(req, start, 'CONTACT_SOFT_DELETED', req.originalUrl, { contactId: req.params.contactId });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/contacts/:contactId/notes',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const note = crmS04Store.addContactNote(
        req.crmLocation!.id,
        req.params.contactId,
        String(req.body?.body || ''),
        req.auth?.email ?? 'unknown'
      );
      if (!note) {
        res.status(404).json({ error: 'Contact not found' });
        return;
      }
      res.status(201).json({ note });
    }
  );

  router.patch(
    '/locations/:locationId/contacts/:contactId/notes/:noteId',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const body = String(req.body?.body ?? '').trim();
      if (!body) {
        res.status(400).json({ error: 'Note body is required' });
        return;
      }
      const note = crmS04Store.updateContactNote(
        req.crmLocation!.id,
        req.params.contactId,
        req.params.noteId,
        body
      );
      if (!note) {
        res.status(404).json({ error: 'Note not found' });
        return;
      }
      auditS04(req, start, 'CONTACT_NOTE_UPDATED', req.originalUrl, {
        contactId: req.params.contactId,
        noteId: req.params.noteId,
      });
      res.json({ note });
    }
  );

  router.delete(
    '/locations/:locationId/contacts/:contactId/notes/:noteId',
    requireLocationAccess('contacts', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const ok = crmS04Store.deleteContactNote(
        req.crmLocation!.id,
        req.params.contactId,
        req.params.noteId
      );
      if (!ok) {
        res.status(404).json({ error: 'Note not found' });
        return;
      }
      auditS04(req, start, 'CONTACT_NOTE_DELETED', req.originalUrl, {
        contactId: req.params.contactId,
        noteId: req.params.noteId,
      });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/contacts/:contactId/messages',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertContactAccessible(req, res, req.params.contactId)) return;
      const channel = req.body?.channel || 'sms';
      const activity = crmS04Store.addContactMessage(
        req.crmLocation!.id,
        req.params.contactId,
        channel,
        String(req.body?.body || ''),
        req.auth?.email ?? 'unknown'
      );
      if (!activity) {
        res.status(404).json({ error: 'Contact not found' });
        return;
      }
      res.status(201).json({ activity });
    }
  );

  // --------------------------------------------------------------------------
  // SMART LISTS, BULK ACTION HISTORY, TASKS & COMPANIES
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/smart-lists',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ smartLists: crmS04Store.listSmartLists(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/smart-lists',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const created = crmS04Store.createSmartList(
        req.crmLocation!.id,
        {
          name: String(req.body?.name || 'Smart List'),
          logic: req.body?.logic === 'OR' ? 'OR' : 'AND',
          filters: Array.isArray(req.body?.filters) ? req.body.filters : [],
          isShared: Boolean(req.body?.isShared ?? true),
        },
        req.auth?.email ?? 'unknown'
      );
      res.status(201).json({ smartList: created });
    }
  );

  router.patch(
    '/locations/:locationId/smart-lists/:listId',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS04Store.updateSmartList(req.crmLocation!.id, req.params.listId, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        logic: req.body?.logic === 'OR' ? 'OR' : req.body?.logic === 'AND' ? 'AND' : undefined,
        filters: Array.isArray(req.body?.filters) ? req.body.filters : undefined,
        isShared: typeof req.body?.isShared === 'boolean' ? req.body.isShared : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Smart list not found' });
        return;
      }
      auditS04(req, start, 'SMART_LIST_UPDATED', req.originalUrl, { listId: updated.id });
      res.json({ smartList: updated });
    }
  );

  router.delete(
    '/locations/:locationId/smart-lists/:listId',
    requireLocationAccess('contacts', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ok = crmS04Store.deleteSmartList(req.crmLocation!.id, req.params.listId);
      if (!ok) {
        res.status(404).json({ error: 'Smart list not found' });
        return;
      }
      auditS04(req, start, 'SMART_LIST_DELETED', req.originalUrl, { listId: req.params.listId });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/bulk-actions',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ bulkActions: crmS04Store.listBulkActions(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/bulk-actions/:actionId/undo',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS04Store.undoBulkAction(req.crmLocation!.id, req.params.actionId);
      if (!updated) {
        res.status(404).json({ error: 'Bulk action cannot be undone' });
        return;
      }
      res.json({ bulkAction: updated });
    }
  );

  router.get(
    '/locations/:locationId/tasks',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const allTasks = crmS04Store.listTasks(req.crmLocation!.id, status);
      const tasks = isRestrictedToAssignedData(req)
        ? allTasks.filter((t) => matchesAssignedUser(t.assignedTo, req))
        : allTasks;
      res.json({ tasks });
    }
  );

  router.post(
    '/locations/:locationId/tasks',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (isRestrictedToAssignedData(req) && typeof req.body?.contactId === 'string' && req.body.contactId) {
        if (!assertContactAccessible(req, res, req.body.contactId)) return;
      }
      const input = isRestrictedToAssignedData(req)
        ? { ...(req.body ?? {}), assignedTo: req.auth!.email }
        : req.body ?? {};
      const task = crmS04Store.createTask(
        req.crmLocation!.id,
        input,
        req.auth?.email ?? 'unknown'
      );
      res.status(201).json({ task });
    }
  );

  router.patch(
    '/locations/:locationId/tasks/:taskId',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (isRestrictedToAssignedData(req)) {
        const existing = crmS04Store.getTaskById(req.crmLocation!.id, req.params.taskId);
        if (existing && !matchesAssignedUser(existing.assignedTo, req)) {
          res.status(403).json({ error: 'Access restricted to assigned records only' });
          return;
        }
      }
      const updated = crmS04Store.updateTask(
        req.crmLocation!.id,
        req.params.taskId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      res.json({ task: updated });
    }
  );

  router.delete(
    '/locations/:locationId/tasks/:taskId',
    requireLocationAccess('contacts', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (isRestrictedToAssignedData(req)) {
        const existing = crmS04Store.getTaskById(req.crmLocation!.id, req.params.taskId);
        if (existing && !matchesAssignedUser(existing.assignedTo, req)) {
          res.status(403).json({ error: 'Access restricted to assigned records only' });
          return;
        }
      }
      const ok = crmS04Store.deleteTask(req.crmLocation!.id, req.params.taskId);
      if (!ok) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/companies',
    requireLocationAccess('contacts', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      res.json({ companies: crmS04Store.listCompanies(req.crmLocation!.id, search) });
    }
  );

  router.post(
    '/locations/:locationId/companies',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const company = crmS04Store.createCompany(
        req.crmLocation!.id,
        req.body ?? {},
        req.auth?.email ?? 'unknown'
      );
      res.status(201).json({ company });
    }
  );

  router.patch(
    '/locations/:locationId/companies/:companyId',
    requireLocationAccess('contacts', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS04Store.updateCompany(
        req.crmLocation!.id,
        req.params.companyId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Company not found' });
        return;
      }
      res.json({ company: updated });
    }
  );

  router.delete(
    '/locations/:locationId/companies/:companyId',
    requireLocationAccess('contacts', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const ok = crmS04Store.deleteCompany(req.crmLocation!.id, req.params.companyId);
      if (!ok) {
        res.status(404).json({ error: 'Company not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  return router;
}
