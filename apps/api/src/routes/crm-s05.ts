import { Request, RequestHandler, Response, Router } from 'express';
import {
  OPPORTUNITY_BULK_OPERATIONS,
  OpportunityBulkOperation,
} from '@kore-base/shared';
import { crmS05Store } from '../db/crm-s05-store';
import { dbRepo } from '../db/repository';
import { isValidEmail } from '../security/crypto-shield';
import {
  CrmAuthenticatedRequest,
  isRestrictedToAssignedData,
  matchesAssignedUser,
  requireLocationAccess,
} from '../security/crm-rbac';
import {
  createPublicRouteRateLimitMiddleware,
  createResourceRateLimitMiddleware,
} from '../security/rate-limit-layers';

const OPP_BULK_SET = new Set<string>(OPPORTUNITY_BULK_OPERATIONS);

function assignedFilterFor(req: CrmAuthenticatedRequest): string[] | undefined {
  if (!isRestrictedToAssignedData(req) || !req.auth) return undefined;
  return [req.auth.email, req.auth.sub];
}

function assertOpportunityAccessible(req: CrmAuthenticatedRequest, res: Response, oppId: string): boolean {
  if (!isRestrictedToAssignedData(req)) return true;
  const opp = crmS05Store.getOpportunityById(req.crmLocation!.id, oppId);
  if (opp && !matchesAssignedUser(opp.assignedTo, req)) {
    res.status(403).json({ error: 'Access restricted to assigned records only' });
    return false;
  }
  return true;
}

function assertAppointmentAccessible(req: CrmAuthenticatedRequest, res: Response, apptId: string): boolean {
  if (!isRestrictedToAssignedData(req)) return true;
  const appt = crmS05Store.getAppointmentById(req.crmLocation!.id, apptId);
  if (appt && !matchesAssignedUser(appt.assignedTo, req)) {
    res.status(403).json({ error: 'Access restricted to assigned records only' });
    return false;
  }
  return true;
}

function auditS05(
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

export function createCrmS05Router(requireAuth: RequestHandler): Router {
  const router = Router();
  const guardedPrefixes = [
    '/locations/:locationId/pipelines',
    '/locations/:locationId/opportunities',
    '/locations/:locationId/opportunities-export',
    '/locations/:locationId/calendars',
    '/locations/:locationId/calendar-groups',
    '/locations/:locationId/appointments',
    '/locations/:locationId/appointments-export',
    '/locations/:locationId/calendar-services',
    '/locations/:locationId/calendar-rentals',
    '/locations/:locationId/calendar-connections',
  ];
  for (const p of guardedPrefixes) router.use(p, requireAuth);

  // ==========================================================================
  // PIPELINES
  // ==========================================================================
  router.get(
    '/locations/:locationId/pipelines',
    requireLocationAccess('opportunities', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ pipelines: crmS05Store.listPipelines(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/pipelines',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const pipeline = crmS05Store.createPipeline(req.crmLocation!.id, req.body ?? {});
      auditS05(req, start, 'PIPELINE_CREATED', req.originalUrl, { pipelineId: pipeline.id });
      res.status(201).json({ pipeline });
    }
  );

  router.patch(
    '/locations/:locationId/pipelines/:pipelineId',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS05Store.updatePipeline(
        req.crmLocation!.id,
        req.params.pipelineId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Pipeline not found' });
        return;
      }
      res.json({ pipeline: updated });
    }
  );

  router.post(
    '/locations/:locationId/pipelines/:pipelineId/clone',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const cloned = crmS05Store.clonePipeline(req.crmLocation!.id, req.params.pipelineId);
      if (!cloned) {
        res.status(404).json({ error: 'Pipeline not found' });
        return;
      }
      res.status(201).json({ pipeline: cloned });
    }
  );

  router.delete(
    '/locations/:locationId/pipelines/:pipelineId',
    requireLocationAccess('opportunities', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const ok = crmS05Store.deletePipeline(req.crmLocation!.id, req.params.pipelineId);
      if (!ok) {
        res.status(404).json({ error: 'Pipeline not found or is default' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // OPPORTUNITIES, FORECAST & BULK ACTIONS
  // ==========================================================================
  router.get(
    '/locations/:locationId/opportunities/forecast',
    requireLocationAccess('opportunities', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const pipelineId = typeof req.query.pipelineId === 'string' ? req.query.pipelineId : undefined;
      const period = typeof req.query.period === 'string' ? req.query.period : 'current_month';
      const quotaCents = Number(req.query.quotaCents) || 3500000;
      const forecast = crmS05Store.getForecast(
        req.crmLocation!.id,
        pipelineId,
        period,
        quotaCents,
        assignedFilterFor(req)
      );
      res.json({ forecast });
    }
  );

  router.get(
    '/locations/:locationId/opportunities/bulk-actions',
    requireLocationAccess('opportunities', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ bulkActions: crmS05Store.listOpportunityBulkActions(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/opportunities/bulk',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const op = String(req.body?.operation || '') as OpportunityBulkOperation;
      if (!OPP_BULK_SET.has(op)) {
        res.status(400).json({ error: 'Invalid opportunity bulk operation' });
        return;
      }
      const ids = Array.isArray(req.body?.opportunityIds)
        ? (req.body.opportunityIds as string[]).filter((id) => typeof id === 'string')
        : [];
      if (isRestrictedToAssignedData(req)) {
        for (const oppId of ids) {
          if (!assertOpportunityAccessible(req, res, oppId)) return;
        }
      }
      const bulkAction = crmS05Store.runOpportunityBulkAction(
        req.crmLocation!.id,
        op,
        ids,
        req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {},
        req.auth?.email ?? 'unknown'
      );
      auditS05(req, start, 'OPPORTUNITIES_BULK_ACTION', req.originalUrl, {
        operation: op,
        total: bulkAction.stats.total,
      });
      res.status(201).json({ bulkAction });
    }
  );

  router.get(
    '/locations/:locationId/opportunities-export',
    requireLocationAccess('opportunities', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const csv = crmS05Store.exportOpportunitiesCsv(req.crmLocation!.id, assignedFilterFor(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="opportunities.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/locations/:locationId/opportunities',
    requireLocationAccess('opportunities', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const items = crmS05Store.listOpportunities(req.crmLocation!.id, {
        pipelineId: typeof req.query.pipelineId === 'string' ? req.query.pipelineId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
        assignedToMatches: assignedFilterFor(req),
      });
      res.json({ opportunities: items });
    }
  );

  router.post(
    '/locations/:locationId/opportunities',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const input = isRestrictedToAssignedData(req)
        ? { ...(req.body ?? {}), assignedTo: req.auth!.email }
        : req.body ?? {};
      const opp = crmS05Store.createOpportunity(
        req.crmLocation!.id,
        input,
        req.auth?.email ?? 'unknown'
      );
      auditS05(req, start, 'OPPORTUNITY_CREATED', req.originalUrl, { opportunityId: opp.id });
      res.status(201).json({ opportunity: opp });
    }
  );

  router.patch(
    '/locations/:locationId/opportunities/:oppId',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertOpportunityAccessible(req, res, req.params.oppId)) return;
      if (
        isRestrictedToAssignedData(req) &&
        typeof req.body?.assignedTo === 'string' &&
        req.body.assignedTo.trim() &&
        !matchesAssignedUser(req.body.assignedTo, req)
      ) {
        res.status(403).json({ error: 'Restricted users cannot reassign opportunities to other users' });
        return;
      }
      const updated = crmS05Store.updateOpportunity(
        req.crmLocation!.id,
        req.params.oppId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Opportunity not found' });
        return;
      }
      res.json({ opportunity: updated });
    }
  );

  router.post(
    '/locations/:locationId/opportunities/:oppId/move',
    requireLocationAccess('opportunities', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!assertOpportunityAccessible(req, res, req.params.oppId)) return;
      const moved = crmS05Store.moveOpportunity(req.crmLocation!.id, req.params.oppId, {
        stageId: typeof req.body?.stageId === 'string' ? req.body.stageId : undefined,
        status: req.body?.status,
      });
      if (!moved) {
        res.status(404).json({ error: 'Opportunity not found' });
        return;
      }
      auditS05(req, start, 'OPPORTUNITY_STAGE_CHANGED', req.originalUrl, {
        opportunityId: moved.id,
        stageId: moved.stageId,
        status: moved.status,
      });
      res.json({ opportunity: moved });
    }
  );

  router.delete(
    '/locations/:locationId/opportunities/:oppId',
    requireLocationAccess('opportunities', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertOpportunityAccessible(req, res, req.params.oppId)) return;
      const ok = crmS05Store.deleteOpportunity(req.crmLocation!.id, req.params.oppId);
      if (!ok) {
        res.status(404).json({ error: 'Opportunity not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // CALENDARS, GROUPS, APPOINTMENTS, SERVICES, RENTALS & CONNECTIONS
  // ==========================================================================
  router.get(
    '/locations/:locationId/calendar-groups',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ groups: crmS05Store.listCalendarGroups(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/calendar-groups',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const group = crmS05Store.createCalendarGroup(
        req.crmLocation!.id,
        String(req.body?.name || 'New Group'),
        String(req.body?.description || '')
      );
      auditS05(req, start, 'CALENDAR_GROUP_CREATED', req.originalUrl, { groupId: group.id });
      res.status(201).json({ group });
    }
  );

  router.patch(
    '/locations/:locationId/calendar-groups/:groupId',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const group = crmS05Store.updateCalendarGroup(req.crmLocation!.id, req.params.groupId, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      });
      if (!group) {
        res.status(404).json({ error: 'Calendar group not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_GROUP_UPDATED', req.originalUrl, { groupId: group.id });
      res.json({ group });
    }
  );

  router.delete(
    '/locations/:locationId/calendar-groups/:groupId',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS05Store.deleteCalendarGroup(req.crmLocation!.id, req.params.groupId)) {
        res.status(404).json({ error: 'Calendar group not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_GROUP_DELETED', req.originalUrl, { groupId: req.params.groupId });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/calendars',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ calendars: crmS05Store.listCalendars(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/calendars',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const calendar = crmS05Store.createCalendar(
        req.crmLocation!.id,
        req.body ?? {},
        req.auth?.email ?? 'unknown'
      );
      auditS05(req, start, 'CALENDAR_CREATED', req.originalUrl, { calendarId: calendar.id, type: calendar.type });
      res.status(201).json({ calendar });
    }
  );

  router.patch(
    '/locations/:locationId/calendars/:calendarId',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS05Store.updateCalendar(
        req.crmLocation!.id,
        req.params.calendarId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Calendar not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_UPDATED', req.originalUrl, { calendarId: updated.id });
      res.json({ calendar: updated });
    }
  );

  router.delete(
    '/locations/:locationId/calendars/:calendarId',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ok = crmS05Store.deleteCalendar(req.crmLocation!.id, req.params.calendarId);
      if (!ok) {
        res.status(404).json({ error: 'Calendar not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_DELETED', req.originalUrl, { calendarId: req.params.calendarId });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/appointments-export',
    requireLocationAccess('calendars', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const csv = crmS05Store.exportAppointmentsCsv(req.crmLocation!.id, assignedFilterFor(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="appointments.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/locations/:locationId/appointments',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const filter = typeof req.query.filter === 'string' ? req.query.filter : undefined;
      res.json({ appointments: crmS05Store.listAppointments(req.crmLocation!.id, filter, assignedFilterFor(req)) });
    }
  );

  router.post(
    '/locations/:locationId/appointments',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const input = isRestrictedToAssignedData(req)
        ? { ...(req.body ?? {}), assignedTo: req.auth!.email }
        : req.body ?? {};
      const appointment = crmS05Store.createAppointment(
        req.crmLocation!.id,
        input,
        req.auth?.email ?? 'unknown'
      );
      auditS05(req, start, 'APPOINTMENT_CREATED', req.originalUrl, {
        appointmentId: appointment.id,
        kind: appointment.kind,
      });
      res.status(201).json({ appointment });
    }
  );

  router.patch(
    '/locations/:locationId/appointments/:apptId',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertAppointmentAccessible(req, res, req.params.apptId)) return;
      const updated = crmS05Store.updateAppointment(
        req.crmLocation!.id,
        req.params.apptId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Appointment not found' });
        return;
      }
      res.json({ appointment: updated });
    }
  );

  router.delete(
    '/locations/:locationId/appointments/:apptId',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!assertAppointmentAccessible(req, res, req.params.apptId)) return;
      const ok = crmS05Store.deleteAppointment(req.crmLocation!.id, req.params.apptId);
      if (!ok) {
        res.status(404).json({ error: 'Appointment not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  // Services [New]
  router.get(
    '/locations/:locationId/calendar-services',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ services: crmS05Store.listServices(req.crmLocation!.id) });
    }
  );
  router.post(
    '/locations/:locationId/calendar-services',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const service = crmS05Store.createService(
        req.crmLocation!.id,
        req.body ?? {},
        req.auth?.email ?? 'unknown'
      );
      res.status(201).json({ service });
    }
  );
  router.patch(
    '/locations/:locationId/calendar-services/:id',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const service = crmS05Store.updateService(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!service) {
        res.status(404).json({ error: 'Service not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_SERVICE_UPDATED', req.originalUrl, { serviceId: service.id });
      res.json({ service });
    }
  );
  router.delete(
    '/locations/:locationId/calendar-services/:id',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS05Store.deleteService(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Service not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_SERVICE_DELETED', req.originalUrl, { serviceId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Rentals [New]
  router.get(
    '/locations/:locationId/calendar-rentals',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ rentals: crmS05Store.listRentals(req.crmLocation!.id) });
    }
  );
  router.post(
    '/locations/:locationId/calendar-rentals',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const rental = crmS05Store.createRental(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ rental });
    }
  );
  router.patch(
    '/locations/:locationId/calendar-rentals/:id',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const rental = crmS05Store.updateRental(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!rental) {
        res.status(404).json({ error: 'Rental not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_RENTAL_UPDATED', req.originalUrl, { rentalId: rental.id });
      res.json({ rental });
    }
  );
  router.delete(
    '/locations/:locationId/calendar-rentals/:id',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS05Store.deleteRental(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Rental not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_RENTAL_DELETED', req.originalUrl, { rentalId: req.params.id });
      res.json({ deleted: true });
    }
  );

  // Connections
  router.get(
    '/locations/:locationId/calendar-connections',
    requireLocationAccess('calendars', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ connections: crmS05Store.listConnections(req.crmLocation!.id) });
    }
  );
  router.post(
    '/locations/:locationId/calendar-connections',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const conn = crmS05Store.upsertConnection(
        req.crmLocation!.id,
        req.body?.provider,
        {
          connected: Boolean(req.body?.connected),
          accountEmail: req.body?.accountEmail,
          syncMode: req.body?.syncMode,
        }
      );
      if (!conn) {
        res.status(404).json({ error: 'Provider connection not found' });
        return;
      }
      res.json({ connection: conn });
    }
  );
  router.patch(
    '/locations/:locationId/calendar-connections/:id',
    requireLocationAccess('calendars', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const conn = crmS05Store.updateConnectionById(req.crmLocation!.id, req.params.id, {
        connected: typeof req.body?.connected === 'boolean' ? req.body.connected : undefined,
        accountEmail: typeof req.body?.accountEmail === 'string' ? req.body.accountEmail : undefined,
        syncMode: req.body?.syncMode,
      });
      if (!conn) {
        res.status(404).json({ error: 'Provider connection not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_CONNECTION_UPDATED', req.originalUrl, { connectionId: conn.id });
      res.json({ connection: conn });
    }
  );
  router.delete(
    '/locations/:locationId/calendar-connections/:id',
    requireLocationAccess('calendars', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS05Store.deleteConnectionById(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Provider connection not found' });
        return;
      }
      auditS05(req, start, 'CALENDAR_CONNECTION_DELETED', req.originalUrl, { connectionId: req.params.id });
      res.json({ deleted: true });
    }
  );

  return router;
}

// Public Booking Widget endpoints (mounted at /api/public/booking)
export function createPublicBookingRouter(): Router {
  const router = Router();
  router.use(createPublicRouteRateLimitMiddleware('booking'));

  function isValidIsoCalendarDate(dateStr: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const parsedMs = Date.parse(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(parsedMs)) return false;
    return new Date(parsedMs).toISOString().slice(0, 10) === dateStr;
  }

  function isValidSlotTime(slot: string): boolean {
    if (!/^\d{2}:\d{2}$/.test(slot)) return false;
    const [hhStr, mmStr] = slot.split(':');
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    return Number.isInteger(hh) && Number.isInteger(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
  }

  router.get('/:slug', (req: Request, res: Response) => {
    const cal = crmS05Store.findCalendarBySlug(req.params.slug);
    if (!cal) {
      res.status(404).json({ error: 'Booking calendar not found' });
      return;
    }
    let dateStr = new Date().toISOString().slice(0, 10);
    if (typeof req.query.date === 'string' && req.query.date.trim()) {
      if (!isValidIsoCalendarDate(req.query.date.trim())) {
        res.status(400).json({ error: 'Invalid booking date format (expected YYYY-MM-DD)' });
        return;
      }
      dateStr = req.query.date.trim();
    }
    const slots = crmS05Store.getAvailableSlots(cal, dateStr);
    res.json({
      calendar: {
        id: cal.id,
        name: cal.name,
        slug: cal.slug,
        type: cal.type,
        description: cal.description,
        color: cal.color,
        durationMinutes: cal.meetingDetails.durationMinutes,
        timezone: cal.availability.timezone,
        collectPayment: cal.formsPayment.collectPayment,
        priceCents: cal.formsPayment.priceCents,
        currency: cal.formsPayment.currency,
        customization: cal.customization,
      },
      date: dateStr,
      slots,
    });
  });

  router.post('/:slug/book', (req: Request, res: Response) => {
    const cal = crmS05Store.findCalendarBySlug(req.params.slug);
    if (!cal) {
      res.status(404).json({ error: 'Booking calendar not found' });
      return;
    }
    const dateStr = String(req.body?.date || '').trim();
    const slot = String(req.body?.slot || '').trim();
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidIsoCalendarDate(dateStr) || !isValidSlotTime(slot) || !name || !isValidEmail(email)) {
      res.status(400).json({ error: 'Valid date, slot (HH:mm), name, and email are required' });
      return;
    }
    const startMs = Date.parse(`${dateStr}T${slot}:00.000Z`);
    if (Number.isNaN(startMs)) {
      res.status(400).json({ error: 'Invalid date or slot timestamp' });
      return;
    }
    // Validate requested slot against actual calendar availability & prevent double-booking
    const availableSlots = crmS05Store.getAvailableSlots(cal, dateStr);
    if (!availableSlots.includes(slot)) {
      res.status(409).json({
        error: 'Requested booking slot is unavailable or already booked',
        code: 'SLOT_UNAVAILABLE',
      });
      return;
    }
    const endIso = new Date(startMs + cal.meetingDetails.durationMinutes * 60_000).toISOString();
    const appointment = crmS05Store.createAppointment(
      cal.locationId,
      {
        calendarId: cal.id,
        title: `${cal.name} - ${name}`,
        kind: 'appointment',
        contactName: name,
        contactEmail: email,
        contactPhone: String(req.body?.phone || ''),
        assignedTo: cal.meetingDetails.assignedUsers[0] || 'team@crm.local',
        status: 'confirmed',
        startTime: `${dateStr}T${slot}:00.000Z`,
        endTime: endIso,
        meetingUrl: cal.meetingDetails.meetingLocationUrl,
        notes: String(req.body?.notes || ''),
      },
      'public-widget'
    );
    res.status(201).json({ appointment });
  });

  return router;
}
