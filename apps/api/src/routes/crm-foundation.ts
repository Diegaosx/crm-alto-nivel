import { RequestHandler, Response, Router } from 'express';
import {
  AgencyPlanTier,
  CrmAgencyRole,
  CrmLocationRole,
  CrmWalletTransactionType,
  Locale,
  UserRole,
  getCrmTranslations,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { crmS04Store } from '../db/crm-s04-store';
import { crmS05Store } from '../db/crm-s05-store';
import { crmS06Store } from '../db/crm-s06-store';
import { crmS07Store } from '../db/crm-s07-store';
import { crmS08Store } from '../db/crm-s08-store';
import { crmS10Store } from '../db/crm-s10-store';
import { dbRepo } from '../db/repository';
import { queueCacheManager } from '../infra/queue-cache';
import { ReplayGuard, sanitizeInput } from '../security/crypto-shield';
import { registerReplayGuardForRedis } from '../security/rate-limit-layers';
import { isSafeLogoUrl } from '../security/ssrf-guard';
import { asyncHandler } from '../utils/async-handler';
import {
  CrmAuthenticatedRequest,
  isSiteOwnedByLocation,
  requireAgencyAccess,
  requireLocationAccess,
  resolveAllowedParentOrigin,
} from '../security/crm-rbac';
import {
  TurboStaticBridgeError,
  isKnownTurboStaticEvent,
  turboStaticBridge,
  verifyTurboStaticWebhookSignature,
} from '../services/turbo-static-bridge';

const WEBHOOK_REPLAY_TOLERANCE_SECONDS = 300;
const VALID_AGENCY_TIERS = new Set<AgencyPlanTier>([
  'starter_97',
  'unlimited_297',
  'saas_pro_497',
]);
const VALID_AGENCY_ROLES = new Set<CrmAgencyRole>([
  'agency_owner',
  'agency_admin',
  'agency_user',
]);
const VALID_LOCATION_ROLES = new Set<CrmLocationRole>(['ACCOUNT_ADMIN', 'ACCOUNT_USER']);
const VALID_WALLET_TX_TYPES = new Set<CrmWalletTransactionType>([
  'welcome_credit',
  'quick_win_bonus',
  'onboarding_call_bonus',
  'trial_skip_bonus',
  'topup',
  'sms_usage',
  'voice_usage',
  'email_usage',
  'ai_usage',
  'workflow_pro',
  'refund',
]);

function getClientIp(req: CrmAuthenticatedRequest): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function getReqLocale(req: CrmAuthenticatedRequest): Locale {
  const q = req.query?.locale;
  if (typeof q === 'string' && q.trim()) return normalizeCrmLocale(q);
  const accept = req.headers['accept-language'];
  if (typeof accept === 'string' && accept.trim()) {
    return normalizeCrmLocale(accept.split(',')[0]);
  }
  return 'pt-BR';
}

function auditCrm(
  req: CrmAuthenticatedRequest,
  start: number,
  entry: {
    action: string;
    category: 'crm' | 'agency' | 'wallet' | 'turbo_static';
    resource: string;
    status: 'success' | 'warning' | 'error';
    metadata?: Record<string, string | number | boolean | null>;
  }
): void {
  dbRepo.appendAuditLog({
    actorId: req.auth?.sub ?? null,
    actorEmail: req.auth?.email ?? 'turbo-static-webhook',
    actorRole: req.auth?.role ?? 'external',
    action: entry.action,
    category: entry.category,
    resource: entry.resource,
    status: entry.status,
    ipAddress: getClientIp(req),
    latencyMs: Math.max(1, Date.now() - start),
    agencyId: req.crmAgency?.id ?? req.crmLocation?.agencyId ?? null,
    locationId: req.crmLocation?.id ?? null,
    metadata: entry.metadata ?? {},
  });
}

// ============================================================================
// PUBLIC HMAC-VERIFIED WEBHOOK RECEIVER (/api/v1/webhooks/turbo-static)
// ============================================================================
export function createTurboStaticWebhookRouter(options: { secret?: string } = {}): Router {
  const router = Router();
  const replayGuard = new ReplayGuard(WEBHOOK_REPLAY_TOLERANCE_SECONDS * 1000);
  registerReplayGuardForRedis(replayGuard, 'kore:replay:turbo_wh');

  router.post(
    '/turbo-static',
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
    const start = Date.now();
    const t = getCrmTranslations(getReqLocale(req));
    const secret = options.secret ?? env.TURBO_STATIC_WEBHOOK_SECRET;
    const signature = String(req.headers['x-turbo-signature'] || '');
    const timestamp = String(req.headers['x-turbo-timestamp'] || '');
    const eventIdHeader = sanitizeInput(req.headers['x-turbo-event-id'], 120);
    const eventTypeHeader = sanitizeInput(req.headers['x-turbo-event-type'], 64);
    const locationIdHeader = sanitizeInput(req.headers['x-turbo-location-id'], 80);
    const rawBody =
      req.rawBody ??
      Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');

    const sigCheck = verifyTurboStaticWebhookSignature({
      secret,
      timestamp,
      rawBody,
      signature,
      maxSkewSeconds: WEBHOOK_REPLAY_TOLERANCE_SECONDS,
    });

    if (!sigCheck.ok) {
      auditCrm(req, start, {
        action: 'TURBO_STATIC_WEBHOOK_REJECTED',
        category: 'turbo_static',
        resource: '/api/v1/webhooks/turbo-static',
        status: 'error',
        metadata: { reason: sigCheck.reason ?? 'invalid_signature' },
      });
      res.status(401).json({ error: t.errors.invalidSignature, reason: sigCheck.reason });
      return;
    }

    const bodyObj =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const eventId =
      eventIdHeader ||
      (typeof bodyObj.event_id === 'string' ? sanitizeInput(bodyObj.event_id, 120) : '');
    const eventTypeRaw =
      eventTypeHeader ||
      (typeof bodyObj.event_type === 'string' ? sanitizeInput(bodyObj.event_type, 64) : '');
    const siteId = typeof bodyObj.site_id === 'string' ? sanitizeInput(bodyObj.site_id, 80) : '';
    const locationId =
      locationIdHeader ||
      (typeof bodyObj.location_id === 'string' ? sanitizeInput(bodyObj.location_id, 80) : '');

    if (!eventId || !isKnownTurboStaticEvent(eventTypeRaw)) {
      res.status(400).json({ error: 'Invalid Turbo-Static event_id or event_type' });
      return;
    }

    // Check DB idempotency first for exact event_id retries
    const existing = crmStore.findTurboWebhookEvent(eventId);
    if (existing) {
      res.status(200).json({ received: true, eventId, duplicate: true });
      return;
    }

    // Anti-replay guard for raw timestamp:signature reuse with a different event_id
    if (!(await replayGuard.checkAndRememberAsync(`${timestamp}:${signature}`))) {
      auditCrm(req, start, {
        action: 'TURBO_STATIC_WEBHOOK_REPLAY_BLOCKED',
        category: 'turbo_static',
        resource: '/api/v1/webhooks/turbo-static',
        status: 'warning',
        metadata: { eventId },
      });
      res.status(409).json({ error: t.errors.replayBlocked });
      return;
    }

    const payloadData =
      bodyObj.data && typeof bodyObj.data === 'object'
        ? (bodyObj.data as Record<string, unknown>)
        : {};

    const recorded = crmStore.recordTurboWebhookEvent({
      eventId,
      eventType: eventTypeRaw,
      siteId,
      locationId,
      signature,
      status: 'queued',
      payload: payloadData,
    });

    if (eventTypeRaw === 'chat.thread_message' && locationId) {
      crmS06Store.ingestLiveChatWebhook(locationId, payloadData);
    }

    if (
      (eventTypeRaw === 'checkout.step1_captured' ||
        eventTypeRaw === 'checkout.order_requested' ||
        eventTypeRaw === 'upsell.accepted') &&
      locationId
    ) {
      crmS07Store.ingestTurboStaticCheckoutWebhook(locationId, eventTypeRaw, payloadData);
    }

    if (locationId) {
      // Auto-create/match Contact and Opportunity on lead/capture/checkout/chat events
      const contactEvents = new Set([
        'form.submitted',
        'survey.submitted',
        'quiz.submitted',
        'webinar.registered',
        'chat.thread_message',
        'checkout.step1_captured',
        'checkout.order_requested',
      ]);
      const opportunityEvents = new Set([
        'form.submitted',
        'survey.submitted',
        'quiz.submitted',
        'checkout.step1_captured',
        'checkout.order_requested',
      ]);
      if (contactEvents.has(eventTypeRaw)) {
        const email = String(
          payloadData.email || payloadData.contactEmail || payloadData.customer_email || ''
        ).trim();
        const phone = String(payloadData.phone || payloadData.contactPhone || '').trim();
        const fullName = String(
          payloadData.name ||
            payloadData.contactName ||
            payloadData.customer_name ||
            payloadData.first_name ||
            'Turbo Lead'
        ).trim();
        let contactId: string | null = null;
        if (email) {
          const existingList = crmS04Store.listContacts(locationId, { search: email, pageSize: 5 });
          const matched = existingList.items.find(
            (c) => c.email.toLowerCase() === email.toLowerCase()
          );
          if (matched) {
            contactId = matched.id;
          }
        }
        if (!contactId && (email || phone || fullName)) {
          const created = crmS04Store.createContact(
            locationId,
            {
              name: fullName,
              email,
              phone,
              source: `turbo-static:${eventTypeRaw}`,
              tags: ['turbo-static', eventTypeRaw.split('.')[0]],
            },
            'turbo-static-webhook'
          );
          contactId = created.id;
        }
        if (opportunityEvents.has(eventTypeRaw)) {
          const rawAmount = Number(
            payloadData.amount_cents ?? payloadData.amountCents ?? payloadData.total_cents ?? 0
          );
          crmS05Store.createOpportunity(
            locationId,
            {
              title: `${fullName} — ${eventTypeRaw}`,
              contactId,
              contactName: fullName,
              source: `turbo-static:${eventTypeRaw}`,
              valueCents: Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 0,
              tags: ['turbo-static', eventTypeRaw.split('.')[0]],
            },
            'turbo-static-webhook'
          );
        }
      }

      crmS08Store.ingestTurboStaticTriggerEvent(locationId, eventTypeRaw, payloadData);
      crmS10Store.ingestTurboStaticSiteEvent(locationId, eventTypeRaw, payloadData);
    }

    const job = queueCacheManager.enqueueJob({
      queueName: 'webhook-delivery',
      name: `turbo-static:${eventTypeRaw}`,
      payload: {
        eventId,
        eventType: eventTypeRaw,
        siteId,
        locationId,
      },
    });

    auditCrm(req, start, {
      action: 'TURBO_STATIC_WEBHOOK_RECEIVED',
      category: 'turbo_static',
      resource: `/api/v1/webhooks/turbo-static`,
      status: 'success',
      metadata: {
        eventId,
        eventType: eventTypeRaw,
        siteId,
        locationId,
        jobId: job.id,
      },
    });

    res.status(200).json({
      received: true,
      eventId: recorded.record.eventId,
      duplicate: recorded.duplicate,
      jobId: job.id,
    });
    })
  );

  return router;
}

// ============================================================================
// AUTHENTICATED CRM MULTI-TENANT FOUNDATION ROUTER (/api/v1/*)
// ============================================================================
export function createCrmFoundationRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.use(requireAuth);

  // --------------------------------------------------------------------------
  // i18n Dictionary (pt-BR, es, en)
  // --------------------------------------------------------------------------
  router.get('/crm/i18n/:locale', (req: CrmAuthenticatedRequest, res: Response) => {
    const locale = normalizeCrmLocale(req.params.locale);
    res.json(getCrmTranslations(locale));
  });

  // --------------------------------------------------------------------------
  // Agencies & Agency Members
  // --------------------------------------------------------------------------
  router.get('/agencies', (req: CrmAuthenticatedRequest, res: Response) => {
    const isAdmin = req.auth!.role === UserRole.ADMIN;
    const agencies = crmStore.listAgenciesForUser(req.auth!.sub, isAdmin);
    res.json({ agencies });
  });

  router.post('/agencies', (req: CrmAuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const name = sanitizeInput(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Agency name is required' });
      return;
    }
    const rawTier = String(req.body?.planTier || 'starter_97') as AgencyPlanTier;
    const planTier =
      req.auth!.role === UserRole.ADMIN && VALID_AGENCY_TIERS.has(rawTier)
        ? rawTier
        : 'starter_97';

    const agency = crmStore.createAgency({
      name,
      slug: typeof req.body?.slug === 'string' ? req.body.slug : undefined,
      ownerUserId: req.auth!.sub,
      planTier,
      whiteLabelDomain:
        typeof req.body?.whiteLabelDomain === 'string' ? req.body.whiteLabelDomain : null,
      apiDomain: typeof req.body?.apiDomain === 'string' ? req.body.apiDomain : null,
    });

    auditCrm(req, start, {
      action: 'AGENCY_CREATED',
      category: 'agency',
      resource: `/api/v1/agencies/${agency.id}`,
      status: 'success',
      metadata: { agencyId: agency.id, planTier: agency.planTier },
    });
    res.status(201).json({ agency });
  });

  router.get(
    '/agencies/:agencyId',
    requireAgencyAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ agency: req.crmAgency });
    }
  );

  router.patch(
    '/agencies/:agencyId',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const body = req.body ?? {};
      if (body.logoUrl !== undefined && !isSafeLogoUrl(body.logoUrl)) {
        res.status(400).json({ error: 'logoUrl must be an http(s) URL or root-relative path' });
        return;
      }
      if (body.planTier !== undefined) {
        if (req.auth!.role !== UserRole.ADMIN) {
          res.status(403).json({ error: 'Only platform administrators may change agency planTier' });
          return;
        }
        if (typeof body.planTier !== 'string' || !VALID_AGENCY_TIERS.has(body.planTier as AgencyPlanTier)) {
          res.status(400).json({ error: 'Invalid planTier' });
          return;
        }
      }
      const updated = crmStore.updateAgency(req.crmAgency!.id, {
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
        ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl } : {}),
        ...(body.whiteLabelDomain !== undefined
          ? { whiteLabelDomain: body.whiteLabelDomain }
          : {}),
        ...(body.apiDomain !== undefined ? { apiDomain: body.apiDomain } : {}),
        ...(typeof body.customCss === 'string' ? { customCss: body.customCss } : {}),
        ...(typeof body.customJs === 'string' ? { customJs: body.customJs } : {}),
        ...(req.auth!.role === UserRole.ADMIN &&
        typeof body.planTier === 'string' &&
        VALID_AGENCY_TIERS.has(body.planTier as AgencyPlanTier)
          ? { planTier: body.planTier as AgencyPlanTier }
          : {}),
        ...(body.stripeConnectSecret !== undefined
          ? { stripeConnectSecret: body.stripeConnectSecret }
          : {}),
        ...(body.resellingConfig && typeof body.resellingConfig === 'object'
          ? { resellingConfig: body.resellingConfig }
          : {}),
        ...(body.complianceFlags && typeof body.complianceFlags === 'object'
          ? { complianceFlags: body.complianceFlags }
          : {}),
        ...(body.desktopAppConfig && typeof body.desktopAppConfig === 'object'
          ? { desktopAppConfig: body.desktopAppConfig }
          : {}),
        ...(body.mobileAppConfig && typeof body.mobileAppConfig === 'object'
          ? { mobileAppConfig: body.mobileAppConfig }
          : {}),
      });

      auditCrm(req, start, {
        action: 'AGENCY_UPDATED',
        category: 'agency',
        resource: `/api/v1/agencies/${req.crmAgency!.id}`,
        status: 'success',
        metadata: { agencyId: req.crmAgency!.id },
      });
      res.json({ agency: updated });
    }
  );

  router.get(
    '/agencies/:agencyId/members',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ members: crmStore.listAgencyMembers(req.crmAgency!.id) });
    }
  );

  router.post(
    '/agencies/:agencyId/members',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const userId = sanitizeInput(req.body?.userId, 64);
      const roleRaw = String(req.body?.role || 'agency_user') as CrmAgencyRole;
      if (!userId || !VALID_AGENCY_ROLES.has(roleRaw)) {
        res.status(400).json({ error: 'Valid userId and agency role are required' });
        return;
      }
      if (!dbRepo.findUserById(userId)) {
        res.status(404).json({ error: 'Target user not found' });
        return;
      }

      const roleRank = (r: CrmAgencyRole | null | undefined): number =>
        r === 'agency_owner' ? 3 : r === 'agency_admin' ? 2 : r === 'agency_user' ? 1 : 0;
      const isSystemAdmin = req.auth!.role === UserRole.ADMIN;
      const actorRank = isSystemAdmin
        ? 4
        : req.crmAgency!.ownerUserId === req.auth!.sub
          ? 3
          : roleRank(req.crmAgencyMember?.role);
      const targetCurrentMember = crmStore.getAgencyMember(req.crmAgency!.id, userId);
      const targetCurrentRank =
        req.crmAgency!.ownerUserId === userId ? 3 : roleRank(targetCurrentMember?.role);
      const requestedRank = roleRank(roleRaw);

      if (!isSystemAdmin) {
        // Prevent agency_admin from granting agency_owner or escalating above own rank
        if (requestedRank > actorRank || (roleRaw === 'agency_owner' && actorRank < 3)) {
          res.status(403).json({ error: 'Cannot assign an agency role higher than your own privileges' });
          return;
        }
        // Prevent self-escalation
        if (userId === req.auth!.sub && requestedRank > targetCurrentRank) {
          res.status(403).json({ error: 'Self role escalation is forbidden' });
          return;
        }
        // Prevent modifying/demoting a member with higher rank (e.g., agency_admin modifying agency_owner)
        if (targetCurrentRank > actorRank) {
          res.status(403).json({ error: 'Cannot modify an agency member with higher privileges' });
          return;
        }
      }

      const member = crmStore.upsertAgencyMember(req.crmAgency!.id, userId, roleRaw);
      res.status(201).json({ member });
    }
  );

  router.get(
    '/agencies/:agencyId/locations',
    requireAgencyAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const isAdmin = req.auth!.role === UserRole.ADMIN;
      const locations = crmStore.listLocationsForUser(
        req.auth!.sub,
        isAdmin,
        req.crmAgency!.id
      );
      res.json({ locations });
    }
  );

  // --------------------------------------------------------------------------
  // Locations (Sub-Accounts)
  // --------------------------------------------------------------------------
  router.get('/locations', (req: CrmAuthenticatedRequest, res: Response) => {
    const isAdmin = req.auth!.role === UserRole.ADMIN;
    const agencyId =
      typeof req.query?.agencyId === 'string' ? req.query.agencyId.trim() : undefined;
    const locations = crmStore.listLocationsForUser(req.auth!.sub, isAdmin, agencyId);
    res.json({ locations });
  });

  router.post('/locations', (req: CrmAuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const t = getCrmTranslations(getReqLocale(req));
    const agencyId = sanitizeInput(req.body?.agencyId || req.headers['x-agency-id'], 48);
    const friendlyName = sanitizeInput(req.body?.friendlyName, 180);

    if (!agencyId || !friendlyName) {
      res.status(400).json({ error: 'agencyId and friendlyName are required' });
      return;
    }

    const agency = crmStore.getAgencyById(agencyId);
    if (!agency) {
      res.status(404).json({ error: t.errors.agencyNotFound });
      return;
    }

    const agencyMember = crmStore.getAgencyMember(agency.id, req.auth!.sub);
    const canCreate =
      req.auth!.role === UserRole.ADMIN ||
      agency.ownerUserId === req.auth!.sub ||
      agencyMember?.role === 'agency_owner' ||
      agencyMember?.role === 'agency_admin';

    if (!canCreate) {
      res.status(403).json({ error: t.errors.crossTenantBlocked });
      return;
    }

    const location = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: req.auth!.sub,
      friendlyName,
      legalName: typeof req.body?.legalName === 'string' ? req.body.legalName : undefined,
      email: typeof req.body?.email === 'string' ? req.body.email : undefined,
      phone: typeof req.body?.phone === 'string' ? req.body.phone : undefined,
      website: typeof req.body?.website === 'string' ? req.body.website : undefined,
      niche: typeof req.body?.niche === 'string' ? req.body.niche : undefined,
      currency: typeof req.body?.currency === 'string' ? req.body.currency : 'USD',
      timezone: typeof req.body?.timezone === 'string' ? req.body.timezone : 'America/Sao_Paulo',
      platformLocale: normalizeCrmLocale(req.body?.platformLocale),
      outboundLocale: normalizeCrmLocale(req.body?.outboundLocale || req.body?.platformLocale),
      address: req.body?.address && typeof req.body.address === 'object' ? req.body.address : {},
    });

    const wallet = crmStore.getOrCreateLocationWallet(location.id);
    const onboarding = crmStore.getOrCreateOnboardingState(location.id);

    auditCrm(req, start, {
      action: 'LOCATION_CREATED',
      category: 'crm',
      resource: `/api/v1/locations/${location.id}`,
      status: 'success',
      metadata: {
        agencyId: agency.id,
        locationId: location.id,
        welcomeCreditCents: wallet?.balanceCents ?? 0,
      },
    });

    res.status(201).json({ location, wallet, onboarding });
  });

  router.get(
    '/locations/:locationId',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const wallet = crmStore.getOrCreateLocationWallet(req.crmLocation!.id);
      const onboarding = crmStore.getOrCreateOnboardingState(req.crmLocation!.id);
      res.json({
        location: req.crmLocation,
        wallet,
        onboarding,
        myMembership: req.crmLocationMember,
      });
    }
  );

  router.patch(
    '/locations/:locationId',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const body = req.body ?? {};
      if (body.logoUrl !== undefined && !isSafeLogoUrl(body.logoUrl)) {
        res.status(400).json({ error: 'logoUrl must be an http(s) URL or root-relative path' });
        return;
      }
      const updated = crmStore.updateLocation(req.crmLocation!.id, {
        ...(typeof body.friendlyName === 'string' ? { friendlyName: body.friendlyName } : {}),
        ...(typeof body.legalName === 'string' ? { legalName: body.legalName } : {}),
        ...(typeof body.email === 'string' ? { email: body.email } : {}),
        ...(typeof body.phone === 'string' ? { phone: body.phone } : {}),
        ...(typeof body.website === 'string' ? { website: body.website } : {}),
        ...(typeof body.niche === 'string' ? { niche: body.niche } : {}),
        ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
        ...(typeof body.timezone === 'string' ? { timezone: body.timezone } : {}),
        ...(typeof body.platformLocale === 'string'
          ? { platformLocale: normalizeCrmLocale(body.platformLocale) }
          : {}),
        ...(typeof body.outboundLocale === 'string'
          ? { outboundLocale: normalizeCrmLocale(body.outboundLocale) }
          : {}),
        ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl } : {}),
        ...(body.address && typeof body.address === 'object' ? { address: body.address } : {}),
        ...(body.generalFlags && typeof body.generalFlags === 'object'
          ? { generalFlags: body.generalFlags }
          : {}),
        ...(body.callVoicemail && typeof body.callVoicemail === 'object'
          ? { callVoicemail: body.callVoicemail }
          : {}),
        ...(body.missedCallTextback && typeof body.missedCallTextback === 'object'
          ? { missedCallTextback: body.missedCallTextback }
          : {}),
        ...(body.turboStaticSiteId !== undefined
          ? { turboStaticSiteId: body.turboStaticSiteId }
          : {}),
        ...(body.status === 'active' || body.status === 'paused' ? { status: body.status } : {}),
      });

      auditCrm(req, start, {
        action: 'LOCATION_UPDATED',
        category: 'crm',
        resource: `/api/v1/locations/${req.crmLocation!.id}`,
        status: 'success',
        metadata: { locationId: req.crmLocation!.id },
      });
      res.json({ location: updated });
    }
  );

  router.delete(
    '/locations/:locationId',
    requireLocationAccess('settings', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const agency = crmStore.getAgencyById(loc.agencyId);
      const isAgencyPrivileged =
        req.auth!.role === UserRole.ADMIN ||
        agency?.ownerUserId === req.auth!.sub ||
        req.crmAgencyMember?.role === 'agency_owner' ||
        req.crmAgencyMember?.role === 'agency_admin';
      if (!isAgencyPrivileged) {
        res.status(403).json({ error: 'Only agency administrators or system admins can delete a location' });
        return;
      }
      crmStore.softDeleteLocation(loc.id);
      auditCrm(req, start, {
        action: 'LOCATION_DELETED',
        category: 'crm',
        resource: `/api/v1/locations/${loc.id}`,
        status: 'warning',
        metadata: { locationId: loc.id, agencyId: loc.agencyId },
      });
      res.json({ deleted: true, locationId: loc.id });
    }
  );

  // --------------------------------------------------------------------------
  // Location Members & Granular RBAC
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/members',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ members: crmStore.listLocationMembers(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/members',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const userId = sanitizeInput(req.body?.userId, 64);
      const roleRaw = String(req.body?.role || 'ACCOUNT_USER') as CrmLocationRole;
      if (!userId || !VALID_LOCATION_ROLES.has(roleRaw)) {
        res.status(400).json({ error: 'Valid userId and role are required' });
        return;
      }
      if (!dbRepo.findUserById(userId)) {
        res.status(404).json({ error: 'Target user not found' });
        return;
      }

      const loc = req.crmLocation!;
      const agency = crmStore.getAgencyById(loc.agencyId);
      const isAgencyPrivileged =
        req.auth!.role === UserRole.ADMIN ||
        agency?.ownerUserId === req.auth!.sub ||
        req.crmAgencyMember?.role === 'agency_owner' ||
        req.crmAgencyMember?.role === 'agency_admin';
      const actorLocRole = req.crmLocationMember?.role;

      if (!isAgencyPrivileged) {
        if (actorLocRole !== 'ACCOUNT_ADMIN' && roleRaw === 'ACCOUNT_ADMIN') {
          res.status(403).json({ error: 'Cannot assign ACCOUNT_ADMIN without admin privileges' });
          return;
        }
        if (userId === req.auth!.sub && roleRaw === 'ACCOUNT_ADMIN' && actorLocRole !== 'ACCOUNT_ADMIN') {
          res.status(403).json({ error: 'Self role escalation is forbidden' });
          return;
        }
        const targetAgencyMember = crmStore.getAgencyMember(loc.agencyId, userId);
        if (
          agency?.ownerUserId === userId ||
          targetAgencyMember?.role === 'agency_owner' ||
          targetAgencyMember?.role === 'agency_admin'
        ) {
          res.status(403).json({ error: 'Cannot modify an agency administrator membership from sub-account scope' });
          return;
        }
      }

      const member = crmStore.upsertLocationMember({
        locationId: loc.id,
        userId,
        role: roleRaw,
        permissions:
          req.body?.permissions && typeof req.body.permissions === 'object'
            ? req.body.permissions
            : undefined,
        onlyAssignedData:
          typeof req.body?.onlyAssignedData === 'boolean'
            ? req.body.onlyAssignedData
            : undefined,
        extension: typeof req.body?.extension === 'string' ? req.body.extension : null,
      });
      res.status(201).json({ member });
    }
  );

  router.patch(
    '/locations/:locationId/members/:memberId',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const loc = req.crmLocation!;
      const target = crmStore.getLocationMemberById(loc.id, req.params.memberId);
      if (!target) {
        res.status(404).json({ error: 'Location member not found' });
        return;
      }
      const nextRole =
        typeof req.body?.role === 'string' && VALID_LOCATION_ROLES.has(req.body.role as CrmLocationRole)
          ? (req.body.role as CrmLocationRole)
          : target.role;

      const agency = crmStore.getAgencyById(loc.agencyId);
      const isAgencyPrivileged =
        req.auth!.role === UserRole.ADMIN ||
        agency?.ownerUserId === req.auth!.sub ||
        req.crmAgencyMember?.role === 'agency_owner' ||
        req.crmAgencyMember?.role === 'agency_admin';
      const actorLocRole = req.crmLocationMember?.role;

      if (!isAgencyPrivileged) {
        if (actorLocRole !== 'ACCOUNT_ADMIN' && nextRole === 'ACCOUNT_ADMIN') {
          res.status(403).json({ error: 'Cannot escalate role to ACCOUNT_ADMIN' });
          return;
        }
        if (
          target.userId === req.auth!.sub &&
          (nextRole === 'ACCOUNT_ADMIN' && actorLocRole !== 'ACCOUNT_ADMIN')
        ) {
          res.status(403).json({ error: 'Self role escalation is forbidden' });
          return;
        }
        if (
          target.userId === req.auth!.sub &&
          actorLocRole === 'ACCOUNT_USER' &&
          req.body?.onlyAssignedData === false &&
          req.crmLocationMember?.onlyAssignedData === true
        ) {
          res.status(403).json({ error: 'Cannot disable own onlyAssignedData restriction' });
          return;
        }
        const targetAgencyMember = crmStore.getAgencyMember(loc.agencyId, target.userId);
        if (
          agency?.ownerUserId === target.userId ||
          targetAgencyMember?.role === 'agency_owner' ||
          targetAgencyMember?.role === 'agency_admin'
        ) {
          res.status(403).json({ error: 'Cannot modify an agency administrator membership from sub-account scope' });
          return;
        }
      }

      const updated = crmStore.upsertLocationMember({
        locationId: loc.id,
        userId: target.userId,
        role: nextRole,
        permissions:
          req.body?.permissions && typeof req.body.permissions === 'object'
            ? req.body.permissions
            : undefined,
        onlyAssignedData:
          typeof req.body?.onlyAssignedData === 'boolean'
            ? req.body.onlyAssignedData
            : undefined,
        extension: req.body?.extension !== undefined ? req.body.extension : undefined,
        emailSignature:
          typeof req.body?.emailSignature === 'string' ? req.body.emailSignature : undefined,
      });
      res.json({ member: updated });
    }
  );

  router.delete(
    '/locations/:locationId/members/:memberId',
    requireLocationAccess('settings', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const loc = req.crmLocation!;
      const target = crmStore.getLocationMemberById(loc.id, req.params.memberId);
      if (!target) {
        res.status(404).json({ error: 'Location member not found' });
        return;
      }
      const agency = crmStore.getAgencyById(loc.agencyId);
      const isAgencyPrivileged =
        req.auth!.role === UserRole.ADMIN ||
        agency?.ownerUserId === req.auth!.sub ||
        req.crmAgencyMember?.role === 'agency_owner' ||
        req.crmAgencyMember?.role === 'agency_admin';
      if (!isAgencyPrivileged) {
        const targetAgencyMember = crmStore.getAgencyMember(loc.agencyId, target.userId);
        if (
          agency?.ownerUserId === target.userId ||
          targetAgencyMember?.role === 'agency_owner' ||
          targetAgencyMember?.role === 'agency_admin'
        ) {
          res.status(403).json({ error: 'Cannot remove an agency administrator from sub-account scope' });
          return;
        }
      }
      const removed = crmStore.removeLocationMember(loc.id, req.params.memberId);
      if (!removed) {
        res.status(404).json({ error: 'Location member not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/pin',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const pinned = Boolean(req.body?.pinned);
      const preferences = crmStore.toggleLocationPin(req.crmLocation!.id, req.auth!.sub, pinned);
      if (!preferences) {
        res.status(404).json({ error: 'Location not found' });
        return;
      }
      const member = crmStore.getLocationMember(req.crmLocation!.id, req.auth!.sub);
      res.json({ pinned, preferences, member });
    }
  );

  // --------------------------------------------------------------------------
  // Wallet & Transactions
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/wallet',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const wallet = crmStore.getOrCreateLocationWallet(req.crmLocation!.id);
      const transactions = crmStore.listWalletTransactions(req.crmLocation!.id, 50);
      res.json({ wallet, transactions });
    }
  );

  router.patch(
    '/locations/:locationId/wallet/settings',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmStore.updateWalletSettings(req.crmLocation!.id, {
        autoRechargeEnabled: req.body?.autoRechargeEnabled,
        autoRechargeThresholdCents: req.body?.autoRechargeThresholdCents,
        autoRechargeAmountCents: req.body?.autoRechargeAmountCents,
        aiSpendingLimitCents: req.body?.aiSpendingLimitCents,
        aiPlan: req.body?.aiPlan,
      });
      res.json({ wallet: updated });
    }
  );

  router.get(
    '/locations/:locationId/wallet/transactions',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const limit = Number(req.query?.limit) || 50;
      res.json({ transactions: crmStore.listWalletTransactions(req.crmLocation!.id, limit) });
    }
  );

  router.post(
    '/locations/:locationId/wallet/transactions',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const t = getCrmTranslations(getReqLocale(req));
      const txType = String(req.body?.type || '') as CrmWalletTransactionType;
      const amountCents = Number(req.body?.amountCents);
      if (!VALID_WALLET_TX_TYPES.has(txType) || !Number.isFinite(amountCents) || amountCents === 0) {
        res.status(400).json({ error: 'Valid transaction type and non-zero amountCents required' });
        return;
      }
      const isCreditTransaction =
        txType === 'topup' ||
        txType === 'welcome_credit' ||
        txType === 'refund' ||
        amountCents > 0;
      if (isCreditTransaction && req.auth!.role !== UserRole.ADMIN) {
        res.status(403).json({
          error: 'Only platform administrators or signed payment callbacks may credit a location wallet',
        });
        return;
      }

      const result = crmStore.recordWalletTransaction({
        locationId: req.crmLocation!.id,
        type: txType,
        amountCents,
        markupCents: Number(req.body?.markupCents) || 0,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        metadata:
          req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
      });

      if (result.ok === false) {
        const msg =
          result.code === 'AI_SPENDING_LIMIT_EXCEEDED'
            ? t.wallet.spendingLimitExceeded
            : t.wallet.insufficientBalance;
        res.status(402).json({ error: msg, code: result.code });
        return;
      }

      auditCrm(req, start, {
        action: 'WALLET_TRANSACTION_RECORDED',
        category: 'wallet',
        resource: `/api/v1/locations/${req.crmLocation!.id}/wallet`,
        status: 'success',
        metadata: {
          locationId: req.crmLocation!.id,
          type: txType,
          amountCents: result.transaction.amountCents,
          balanceCents: result.wallet.balanceCents,
        },
      });
      res.status(201).json({ wallet: result.wallet, transaction: result.transaction });
    }
  );

  // --------------------------------------------------------------------------
  // Onboarding State
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/onboarding',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ onboarding: crmStore.getOrCreateOnboardingState(req.crmLocation!.id) });
    }
  );

  router.patch(
    '/locations/:locationId/onboarding',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmStore.updateOnboardingState(req.crmLocation!.id, {
        answers:
          req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : undefined,
        provisionedAssets:
          req.body?.provisionedAssets && typeof req.body.provisionedAssets === 'object'
            ? req.body.provisionedAssets
            : undefined,
        quickWins:
          req.body?.quickWins && typeof req.body.quickWins === 'object'
            ? req.body.quickWins
            : undefined,
        completedAt:
          req.body?.completedAt !== undefined ? req.body.completedAt : undefined,
      });
      res.json({ onboarding: updated });
    }
  );

  // --------------------------------------------------------------------------
  // Snapshot Inspection & Deployment (Unified /agencies/:agencyId/snapshots
  // listing/creation lives in crm-s12.ts with SHA-256 verification — no shadowing)
  // --------------------------------------------------------------------------
  router.get('/snapshots/:snapshotId', (req: CrmAuthenticatedRequest, res: Response) => {
    const t = getCrmTranslations(getReqLocale(req));
    const snapshot = crmStore.getSnapshotById(req.params.snapshotId);
    if (!snapshot) {
      res.status(404).json({ error: 'Snapshot not found' });
      return;
    }
    const agency = crmStore.getAgencyById(snapshot.agencyId);
    const member = crmStore.getAgencyMember(snapshot.agencyId, req.auth!.sub);
    if (
      req.auth!.role !== UserRole.ADMIN &&
      agency?.ownerUserId !== req.auth!.sub &&
      !member
    ) {
      res.status(403).json({ error: t.errors.crossTenantBlocked });
      return;
    }
    res.json({ snapshot, checksumValid: crmStore.verifySnapshotChecksum(snapshot) });
  });

  router.post(
    '/snapshots/:snapshotId/deploy',
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const t = getCrmTranslations(getReqLocale(req));
      const snapshot = crmStore.getSnapshotById(req.params.snapshotId);
      if (!snapshot) {
        res.status(404).json({ error: 'Snapshot not found' });
        return;
      }
      const targetLocationId = sanitizeInput(req.body?.targetLocationId, 48);
      const targetLocation = crmStore.getLocationById(targetLocationId);
      if (!targetLocation || targetLocation.status === 'deleted') {
        res.status(404).json({ error: t.errors.locationNotFound });
        return;
      }
      if (targetLocation.agencyId !== snapshot.agencyId) {
        res.status(403).json({ error: t.errors.crossTenantBlocked });
        return;
      }
      const agencyMember = crmStore.getAgencyMember(snapshot.agencyId, req.auth!.sub);
      if (
        req.auth!.role !== UserRole.ADMIN &&
        agencyMember?.role !== 'agency_owner' &&
        agencyMember?.role !== 'agency_admin'
      ) {
        res.status(403).json({ error: t.errors.accessDenied });
        return;
      }
      if (!crmStore.verifySnapshotChecksum(snapshot)) {
        res.status(409).json({ error: t.snapshots.invalidChecksum });
        return;
      }

      const deployment = crmStore.recordSnapshotDeployment({
        snapshotId: snapshot.id,
        agencyId: snapshot.agencyId,
        targetLocationId: targetLocation.id,
        deployedByUserId: req.auth!.sub,
        status: 'completed',
        summary: {
          categoriesIncluded: Object.keys(snapshot.assetsManifest),
          hasTurboStaticManifest: Boolean(snapshot.turboStaticManifest),
        },
      });

      auditCrm(req, start, {
        action: 'SNAPSHOT_DEPLOYED',
        category: 'agency',
        resource: `/api/v1/snapshots/${snapshot.id}/deploy`,
        status: 'success',
        metadata: { snapshotId: snapshot.id, targetLocationId: targetLocation.id },
      });
      res.status(201).json({ deployment });
    }
  );

  // --------------------------------------------------------------------------
  // Turbo-Static Bridge Endpoints (Authenticated + Location Isolated)
  // --------------------------------------------------------------------------
  router.get(
    '/turbo-static/health',
    asyncHandler<CrmAuthenticatedRequest>(async (_req, res: Response) => {
      try {
        const health = await turboStaticBridge.healthCheck();
        res.json({ connected: true, health });
      } catch (err) {
        const status = err instanceof TurboStaticBridgeError ? err.statusCode : 502;
        res.status(status).json({
          connected: false,
          error: err instanceof Error ? err.message : 'Turbo-Static unavailable',
        });
      }
    })
  );

  router.get(
    '/locations/:locationId/turbo-static/events',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const limit = Number(req.query?.limit) || 50;
      res.json({ events: crmStore.listTurboWebhookEvents(req.crmLocation!.id, limit) });
    }
  );

  router.post(
    '/locations/:locationId/turbo-static/sso',
    requireLocationAccess('sites', 'read'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const t = getCrmTranslations(getReqLocale(req));
      const loc = req.crmLocation!;
      const siteId = sanitizeInput(
        req.body?.siteId || loc.turboStaticSiteId,
        80
      );
      if (!siteId) {
        res.status(400).json({ error: 'siteId is required for Turbo-Static SSO embed' });
        return;
      }
      // H-01: Prevent cross-tenant IDOR by verifying siteId belongs to this location
      const ownedSites = crmS10Store.listSites(loc.id);
      if (!isSiteOwnedByLocation(loc, siteId, ownedSites)) {
        res.status(403).json({ error: t.errors.crossTenantBlocked });
        return;
      }
      const originCheck = resolveAllowedParentOrigin(req.body?.parentOrigin);
      if (originCheck.ok === false) {
        res.status(400).json({ error: originCheck.error });
        return;
      }

      try {
        const session = await turboStaticBridge.createEmbedSsoSession(siteId, {
          locationId: loc.id,
          userEmail: req.auth!.email,
          locale: normalizeCrmLocale(req.body?.locale || loc.platformLocale),
          targetView:
            typeof req.body?.targetView === 'string'
              ? sanitizeInput(req.body.targetView, 64)
              : undefined,
          parentOrigin: originCheck.origin,
          ttlSeconds: 60,
          hideChrome: true,
        });
        res.json({ session });
      } catch (err) {
        const status = err instanceof TurboStaticBridgeError ? err.statusCode : 502;
        res.status(status).json({
          error: err instanceof Error ? err.message : t.errors.bridgeUnavailable,
        });
      }
    })
  );

  return router;
}
