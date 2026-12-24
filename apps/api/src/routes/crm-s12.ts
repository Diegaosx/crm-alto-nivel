import { RequestHandler, Response, Router } from 'express';
import {
  LLMProviderId,
  SNAPSHOT_ASSET_GROUPS,
  SnapshotAssetGroupKey,
} from '@kore-base/shared';
import { crmS12Store, isSafeHttpUrl, sanitizeCsvCell } from '../db/crm-s12-store';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import {
  CrmAuthenticatedRequest,
  requireAgencyAccess,
  requireLocationAccess,
} from '../security/crm-rbac';
import { executeLlmPrompt } from '../services/llm-gateway';
import { turboStaticBridge } from '../services/turbo-static-bridge';

function auditS12(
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

export function createCrmS12Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/settings-v2', requireAuth);
  router.use('/agencies/:agencyId', requireAuth);

  // ==========================================================================
  // 1. SUB-ACCOUNT SETTINGS (22 SCREENS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/settings-v2/business-profile',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ profile: crmS12Store.getBusinessProfile(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/settings-v2/business-profile',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const profile = crmS12Store.updateBusinessProfile(req.crmLocation!.id, req.body || {});
      auditS12(req, start, 'BUSINESS_PROFILE_UPDATED', req.originalUrl);
      res.json({ profile });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/services',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS12Store.getServicesState(req.crmLocation!.id));
    }
  );

  router.put(
    '/locations/:locationId/settings-v2/whatsapp',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ whatsapp: crmS12Store.updateWhatsapp(req.crmLocation!.id, req.body || {}) });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/objects',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ objects: crmS12Store.listCustomObjects(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/objects',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const singularLabel = String(req.body?.singularLabel || '').trim();
      const pluralLabel = String(req.body?.pluralLabel || '').trim();
      if (!singularLabel || !pluralLabel) {
        res.status(400).json({ error: 'singularLabel and pluralLabel are required' });
        return;
      }
      res.status(201).json({
        object: crmS12Store.createCustomObject(req.crmLocation!.id, { singularLabel, pluralLabel }),
      });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/custom-fields',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS12Store.listCustomFields(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/custom-fields',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const scope = req.body?.scope;
      if (!name || !['contact', 'opportunity', 'company'].includes(scope)) {
        res.status(400).json({ error: 'Valid name and scope are required' });
        return;
      }
      res.status(201).json({
        field: crmS12Store.createCustomField(req.crmLocation!.id, {
          scope,
          name,
          folder: req.body?.folder,
          fieldType: req.body?.fieldType,
        }),
      });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/custom-values',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ values: crmS12Store.listCustomValues(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/custom-values',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      res.status(201).json({
        value: crmS12Store.createCustomValue(req.crmLocation!.id, {
          name,
          folder: req.body?.folder,
          value: String(req.body?.value ?? ''),
        }),
      });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/custom-values/sync-turbo-static',
    requireLocationAccess('settings', 'write'),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const values = crmS12Store.listCustomValues(req.crmLocation!.id);
      const map: Record<string, string> = {};
      for (const v of values) map[v.key] = v.value;
      let bridged = false;
      try {
        await turboStaticBridge.syncCustomValues(req.crmLocation!.id, map);
        bridged = true;
      } catch {
        bridged = false;
      }
      crmS12Store.markCustomValuesSynced(req.crmLocation!.id);
      auditS12(req, start, 'CUSTOM_VALUES_SYNCED_TURBO_STATIC', req.originalUrl, {
        count: values.length,
        bridged,
      });
      res.json({ synced: true, bridged, values: crmS12Store.listCustomValues(req.crmLocation!.id) });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/scoring',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ profiles: crmS12Store.getScoringProfiles(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/scoring/rules',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const action = String(req.body?.action || '').trim();
      if (!action) {
        res.status(400).json({ error: 'action is required' });
        return;
      }
      const profile = crmS12Store.addScoringRule(req.crmLocation!.id, {
        action,
        calculation: req.body?.calculation === 'subtract' ? 'subtract' : 'add',
        points: Number(req.body?.points ?? 1),
      });
      res.status(201).json({ profile });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/tags',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS12Store.listTags(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/tags',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      res.status(201).json({
        tag: crmS12Store.createTag(req.crmLocation!.id, {
          name,
          description: req.body?.description,
          category: req.body?.category,
        }),
      });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/external-tracking',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ tracking: crmS12Store.getExternalTracking(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/settings-v2/external-tracking',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const mode = req.body?.mode === 'iframe' ? 'iframe' : 'html';
      const enabled = Boolean(req.body?.enabled ?? true);
      res.json({
        tracking: crmS12Store.updateExternalTracking(req.crmLocation!.id, mode, enabled),
      });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/integrations',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ integrations: crmS12Store.listIntegrations(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/integrations/:id/connect',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const secret = typeof req.body?.secret === 'string' ? req.body.secret : undefined;
      auditS12(req, start, 'INTEGRATION_CONNECTED', req.originalUrl, { integrationId: req.params.id });
      res.json({
        integrations: crmS12Store.connectIntegration(req.crmLocation!.id, req.params.id, secret),
      });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/labs',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ labs: crmS12Store.listLabs(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/labs/:key/toggle',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ labs: crmS12Store.toggleLab(req.crmLocation!.id, req.params.key) });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/private-tokens',
    requireLocationAccess('settings', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ tokens: crmS12Store.listPrivateTokens(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/settings-v2/private-tokens',
    requireLocationAccess('settings', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      const scopes = Array.isArray(req.body?.scopes) ? req.body.scopes.map(String) : ['contacts.readonly'];
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const created = crmS12Store.createPrivateToken(req.crmLocation!.id, {
        name,
        description: req.body?.description,
        scopes,
      });
      auditS12(req, start, 'PRIVATE_TOKEN_CREATED', req.originalUrl, { tokenId: created.token.id });
      res.status(201).json(created);
    }
  );

  router.delete(
    '/locations/:locationId/settings-v2/private-tokens/:id',
    requireLocationAccess('settings', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS12Store.revokePrivateToken(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Token not found' });
        return;
      }
      auditS12(req, start, 'PRIVATE_TOKEN_REVOKED', req.originalUrl, { tokenId: req.params.id });
      res.json({ revoked: true });
    }
  );

  router.get(
    '/locations/:locationId/settings-v2/audit-logs',
    requireLocationAccess('settings', 'read'),
    (_req: CrmAuthenticatedRequest, res: Response) => {
      const logs = dbRepo.listAuditLogs({ limit: 100 }).map((l) => ({
        ...l,
        createdAt: l.timestamp,
      }));
      res.json({ logs });
    }
  );

  // ==========================================================================
  // 2. AGENCY VIEW (20 MODULES) & AGENCY SETTINGS (21 SCREENS)
  // ==========================================================================
  router.get(
    '/agencies/:agencyId/overview',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const agencyId = req.crmAgency!.id;
      const locations = crmStore.listLocationsByAgency(agencyId);
      const settings = crmS12Store.getAgencySettings(agencyId);
      const defaultLimitCents = crmS12Store.getAiSuiteDefaultLimit(agencyId);
      res.json({
        agency: req.crmAgency,
        locationsCount: locations.length,
        locations: locations.map((l) => ({
          id: l.id,
          friendlyName: l.friendlyName,
          email: l.email,
          niche: l.niche,
          currency: l.currency,
          timezone: l.timezone,
          status: l.status,
          aiLimitCents: defaultLimitCents,
        })),
        settings,
        aiSuiteDefaultLimitCents: defaultLimitCents,
      });
    }
  );

  router.get(
    '/agencies/:agencyId/settings',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS12Store.getAgencySettings(req.crmAgency!.id) });
    }
  );

  router.put(
    '/agencies/:agencyId/settings',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const settings = crmS12Store.updateAgencySettings(req.crmAgency!.id, req.body || {});
      auditS12(req, start, 'AGENCY_SETTINGS_UPDATED', req.originalUrl);
      res.json({ settings });
    }
  );

  router.post(
    '/agencies/:agencyId/settings/stripe/connect',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const apiKey = String(req.body?.apiKey || '').trim();
      if (!apiKey || apiKey.length < 8) {
        res.status(400).json({ error: 'Valid Stripe secret key is required' });
        return;
      }
      const settings = crmS12Store.connectAgencyStripe(req.crmAgency!.id, apiKey);
      auditS12(req, start, 'AGENCY_STRIPE_CONNECTED', req.originalUrl);
      res.json({ settings });
    }
  );

  router.post(
    '/agencies/:agencyId/settings/custom-menu-links',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      const url = String(req.body?.url || '').trim();
      if (!title || !isSafeHttpUrl(url)) {
        res.status(400).json({ error: 'Valid title and http(s) URL are required' });
        return;
      }
      const link = crmS12Store.addAgencyCustomMenuLink(req.crmAgency!.id, {
        title,
        url,
        openMode: ['iframe', 'new_tab', 'current'].includes(req.body?.openMode) ? req.body.openMode : 'new_tab',
        visibility: req.body?.visibility === 'agency_only' ? 'agency_only' : 'all',
      });
      res.status(201).json({ link });
    }
  );

  router.post(
    '/agencies/:agencyId/settings/announcements',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      const body = String(req.body?.body || '').trim();
      if (!title || !body) {
        res.status(400).json({ error: 'title and body are required' });
        return;
      }
      const announcement = crmS12Store.addAgencyAnnouncement(req.crmAgency!.id, {
        title,
        body,
        placement: ['banner', 'popup', 'changelog'].includes(req.body?.placement) ? req.body.placement : 'changelog',
      });
      res.status(201).json({ announcement });
    }
  );

  router.get(
    '/agencies/:agencyId/settings/private-tokens',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ tokens: crmS12Store.listAgencyPrivateTokens(req.crmAgency!.id) });
    }
  );

  router.post(
    '/agencies/:agencyId/settings/private-tokens',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      const scopes = Array.isArray(req.body?.scopes) ? req.body.scopes.map(String) : ['locations.readonly'];
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const created = crmS12Store.createAgencyPrivateToken(req.crmAgency!.id, { name, scopes });
      auditS12(req, start, 'AGENCY_PRIVATE_TOKEN_CREATED', req.originalUrl, { tokenId: created.token.id });
      res.status(201).json(created);
    }
  );

  router.get(
    '/agencies/:agencyId/settings/audit-logs/export.csv',
    requireAgencyAccess({ requireAdmin: true }),
    (_req: CrmAuthenticatedRequest, res: Response) => {
      const logs = dbRepo.listAuditLogs({ limit: 200 });
      const header = ['ID', 'Actor', 'Role', 'Action', 'Category', 'Resource', 'Status', 'Created At'];
      const lines = [header.map(sanitizeCsvCell).join(',')];
      for (const l of logs) {
        lines.push(
          [l.id, l.actorEmail, l.actorRole, l.action, l.category, l.resource, l.status, l.timestamp]
            .map(sanitizeCsvCell)
            .join(',')
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="agency-audit-logs.csv"');
      res.send(lines.join('\n'));
    }
  );

  router.put(
    '/agencies/:agencyId/ai-suite/defaults',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const limitCents = crmS12Store.setAiSuiteDefaultLimit(
        req.crmAgency!.id,
        Number(req.body?.limitCents ?? 15000)
      );
      res.json({ defaultLimitCents: limitCents });
    }
  );

  router.post(
    '/agencies/:agencyId/sub-accounts',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const friendlyName = String(req.body?.friendlyName || '').trim();
      if (!friendlyName) {
        res.status(400).json({ error: 'friendlyName is required' });
        return;
      }
      const location = crmStore.createLocation({
        agencyId: req.crmAgency!.id,
        ownerUserId: req.auth!.sub,
        friendlyName,
        email: req.body?.email,
        niche: req.body?.niche,
        timezone: req.body?.timezone || 'UTC',
      });
      auditS12(req, start, 'SUB_ACCOUNT_CREATED', req.originalUrl, { locationId: location.id });
      res.status(201).json({ location });
    }
  );

  router.get(
    '/agencies/:agencyId/snapshots',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        snapshots: crmS12Store.listSnapshots(req.crmAgency!.id),
        assetGroups: SNAPSHOT_ASSET_GROUPS,
      });
    }
  );

  router.post(
    '/agencies/:agencyId/snapshots',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const groups = Array.isArray(req.body?.assetGroups)
        ? (req.body.assetGroups.filter((g: string) =>
            (SNAPSHOT_ASSET_GROUPS as readonly string[]).includes(g)
          ) as SnapshotAssetGroupKey[])
        : [...SNAPSHOT_ASSET_GROUPS];
      res.status(201).json({
        snapshot: crmS12Store.createSnapshot(req.crmAgency!.id, {
          name,
          assetGroups: groups,
          kind: req.body?.kind,
        }),
      });
    }
  );

  router.post(
    '/agencies/:agencyId/snapshots/:snapshotId/share',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const snapshot = crmS12Store.shareSnapshot(req.crmAgency!.id, req.params.snapshotId);
      if (!snapshot) {
        res.status(404).json({ error: 'Snapshot not found' });
        return;
      }
      res.json({ snapshot });
    }
  );

  router.get(
    '/agencies/:agencyId/reselling',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ products: crmS12Store.listResellProducts(req.crmAgency!.id) });
    }
  );

  router.put(
    '/agencies/:agencyId/reselling/:key',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const product = crmS12Store.updateResellProduct(req.crmAgency!.id, req.params.key, req.body || {});
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      res.json({ product });
    }
  );

  router.get(
    '/agencies/:agencyId/templates',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';
      res.json({ templates: crmS12Store.listTemplates(req.crmAgency!.id, scope as 'all' | 'mine' | 'shared' | 'marketplace') });
    }
  );

  router.post(
    '/agencies/:agencyId/templates',
    requireAgencyAccess({ requireAdmin: true }),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      let synced = false;
      try {
        await turboStaticBridge.createTemplate({
          agencyId: req.crmAgency!.id,
          title,
          category: req.body?.category,
          type: req.body?.type,
        });
        synced = true;
      } catch {
        synced = false;
      }
      const template = crmS12Store.createTemplate(
        req.crmAgency!.id,
        {
          title,
          category: String(req.body?.category || 'Technology & SaaS'),
          type: req.body?.type || 'Funnel',
        },
        synced
      );
      res.status(201).json({ template });
    }
  );

  router.get(
    '/agencies/:agencyId/ideas',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ ideas: crmS12Store.listIdeas(req.crmAgency!.id) });
    }
  );

  router.post(
    '/agencies/:agencyId/ideas/:id/vote',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const idea = crmS12Store.toggleIdeaVote(req.crmAgency!.id, req.params.id);
      if (!idea) {
        res.status(404).json({ error: 'Idea not found' });
        return;
      }
      res.json({ idea });
    }
  );

  router.get(
    '/agencies/:agencyId/desktop-app',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ desktopApp: crmS12Store.getDesktopApp(req.crmAgency!.id) });
    }
  );

  router.put(
    '/agencies/:agencyId/desktop-app',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ desktopApp: crmS12Store.updateDesktopApp(req.crmAgency!.id, req.body || {}) });
    }
  );

  router.get(
    '/agencies/:agencyId/mobile-app',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ mobileApp: crmS12Store.getMobileApp(req.crmAgency!.id) });
    }
  );

  router.put(
    '/agencies/:agencyId/mobile-app',
    requireAgencyAccess({ requireAdmin: true }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ mobileApp: crmS12Store.updateMobileApp(req.crmAgency!.id, req.body || {}) });
    }
  );

  // ==========================================================================
  // 3. AGENCY LAUNCHPAD & ASK AI COPILOT THREADS (CRUD + HUBAGY/OPENROUTER)
  // ==========================================================================
  router.get(
    '/agencies/:agencyId/launchpad',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const agencyId = req.crmAgency!.id;
      const launchpad = crmS12Store.getAgencyLaunchpad(agencyId);
      const settings = crmS12Store.getAgencySettings(agencyId);
      const locations = crmStore.listLocationsByAgency(agencyId);
      const snapshots = crmS12Store.listSnapshots(agencyId);
      const autoCompleted = new Set<string>(launchpad.completedTaskKeys);
      if (settings.stripeConnected) autoCompleted.add('connect_stripe_saas');
      if (settings.whiteLabelDomain) autoCompleted.add('setup_whitelabel_domain');
      if (settings.apiDomain) autoCompleted.add('setup_api_domain');
      if (settings.phoneConfigured) autoCompleted.add('setup_phone_services');
      if (locations.length > 0) autoCompleted.add('create_subaccount');
      if (snapshots.length > 0) autoCompleted.add('create_load_snapshot');
      res.json({
        launchpad: {
          ...launchpad,
          completedTaskKeys: Array.from(autoCompleted),
        },
        stats: {
          locationsCount: locations.length,
          snapshotsCount: snapshots.length,
          stripeConnected: settings.stripeConnected,
        },
      });
    }
  );

  router.put(
    '/agencies/:agencyId/launchpad/tasks/:taskKey',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const taskKey = String(req.params.taskKey || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);
      if (!taskKey) {
        res.status(400).json({ error: 'Invalid taskKey' });
        return;
      }
      const completed = Boolean(req.body?.completed);
      const launchpad = crmS12Store.setAgencyLaunchpadTask(req.crmAgency!.id, taskKey, completed);
      res.json({ launchpad });
    }
  );

  router.post(
    '/agencies/:agencyId/launchpad/book-call',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const launchpad = crmS12Store.setAgencyLaunchpadCallBooked(req.crmAgency!.id, true);
      res.json({ launchpad });
    }
  );

  router.get(
    '/agencies/:agencyId/ask-ai/threads',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const threads = crmS12Store.listAgencyAskAiThreads(req.crmAgency!.id);
      res.json({ threads });
    }
  );

  router.post(
    '/agencies/:agencyId/ask-ai/threads',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = typeof req.body?.title === 'string' ? req.body.title : 'New chat';
      const thread = crmS12Store.createAgencyAskAiThread(req.crmAgency!.id, title);
      res.status(201).json({ thread });
    }
  );

  router.patch(
    '/agencies/:agencyId/ask-ai/threads/:threadId',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      const thread = crmS12Store.renameAgencyAskAiThread(req.crmAgency!.id, req.params.threadId, title);
      if (!thread) {
        res.status(404).json({ error: 'Thread not found' });
        return;
      }
      res.json({ thread });
    }
  );

  router.delete(
    '/agencies/:agencyId/ask-ai/threads/:threadId',
    requireAgencyAccess({ requireAdmin: false }),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const deleted = crmS12Store.deleteAgencyAskAiThread(req.crmAgency!.id, req.params.threadId);
      if (!deleted) {
        res.status(404).json({ error: 'Thread not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  router.post(
    '/agencies/:agencyId/ask-ai/threads/:threadId/messages',
    requireAgencyAccess({ requireAdmin: false }),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const agencyId = req.crmAgency!.id;
      const threadId = req.params.threadId;
      const message = String(req.body?.message || '').trim().slice(0, 2000);
      if (!message) {
        res.status(400).json({ error: 'message is required' });
        return;
      }
      let existing = crmS12Store.getAgencyAskAiThread(agencyId, threadId);
      if (!existing) {
        res.status(404).json({ error: 'Thread not found' });
        return;
      }

      const askBeforeChanges = Boolean(req.body?.askBeforeChanges ?? true);
      const locale = String(req.body?.locale || 'en');
      const mentionedLocationIds = Array.isArray(req.body?.mentionedLocationIds)
        ? req.body.mentionedLocationIds.map(String).slice(0, 10)
        : [];
      const locations = crmStore.listLocationsByAgency(agencyId);
      const mentionedNames = locations
        .filter((l) => mentionedLocationIds.includes(l.id))
        .map((l) => `${l.friendlyName} (${l.id})`);

      const engineCfg = dbRepo.getSafePlatformAiSettings();
      const requestedProvider = String(req.body?.provider || 'auto');
      const allowedProviders: LLMProviderId[] = ['hubagy', 'openrouter', 'gemini', 'llama'];
      const selectedProvider: LLMProviderId | 'auto' =
        engineCfg.allowUserProviderOverride &&
        allowedProviders.includes(requestedProvider as LLMProviderId)
          ? (requestedProvider as LLMProviderId)
          : 'auto';

      const langName =
        locale === 'pt-BR'
          ? 'Português do Brasil (com acentuação correta)'
          : locale === 'es'
            ? 'Español natural'
            : 'English';

      const systemInstruction = [
        `You are Ask AI, the Agency Copilot inside CRM Alto Nível (GoHighLevel v2 compatible).`,
        `Always respond in ${langName}, concisely and accurately.`,
        `Agency: "${req.crmAgency!.name}" with ${locations.length} sub-account(s): ${locations.slice(0, 15).map((l) => l.friendlyName).join(', ') || 'none'}.`,
        mentionedNames.length > 0 ? `Focused sub-accounts mentioned with @: ${mentionedNames.join(', ')}.` : '',
        askBeforeChanges
          ? `Safety rule ACTIVE: "Ask before changes" is ON. Never assume mutating actions were executed; propose the exact change and ask for confirmation.`
          : `Auto-execution mode is enabled for approved operations.`,
      ]
        .filter(Boolean)
        .join(' ');

      const updatedWithUser = crmS12Store.appendAgencyAskAiMessage(agencyId, threadId, {
        role: 'user',
        text: message,
        mentionedLocationIds,
      });
      existing = updatedWithUser ?? existing;

      const requestedModel =
        typeof req.body?.model === 'string' && req.body.model.trim()
          ? req.body.model.trim().slice(0, 120)
          : existing.selectedModel || undefined;
      const requestedMode: 'chat' | 'agent' =
        req.body?.mode === 'agent' ? 'agent' : req.body?.mode === 'chat' ? 'chat' : existing.defaultMode || 'chat';

      const llmRes = await executeLlmPrompt({
        provider: selectedProvider,
        prompt: message,
        systemInstruction,
        messages: existing.messages.slice(-12).map((m) => ({
          role: m.role,
          content: m.text,
        })),
        modelOverride: requestedModel,
        conversationId: existing.hubagyConversationId,
        mode: requestedMode,
      });

      if (llmRes.conversationId || requestedModel || requestedMode) {
        crmS12Store.updateAgencyAskAiThreadMeta(agencyId, threadId, {
          ...(llmRes.conversationId ? { hubagyConversationId: llmRes.conversationId } : {}),
          ...(requestedModel ? { selectedModel: requestedModel } : {}),
          defaultMode: requestedMode,
        });
      }

      const mutatingHint = /\b(create|delete|remove|update|change|send|launch|pause|criar|excluir|apagar|alterar|enviar|borrar|cambiar|crear)\b/i.test(
        message
      );
      let replyText = llmRes.output;
      if (!llmRes.liveApiUsed) {
        const focusLabel =
          mentionedNames.length > 0
            ? mentionedNames.join(', ')
            : `${locations.length} sub-account(s)`;
        replyText =
          locale === 'pt-BR'
            ? askBeforeChanges && mutatingHint
              ? `Modo seguro ativo ("Perguntar antes de alterar"). Analisei seu pedido para ${focusLabel}: "${message}". Confirme para prosseguir. (Configure HubAgy ou OpenRouter ao vivo em Configurações → Motor de IA.)`
              : `Entendi sua solicitação sobre ${focusLabel}: "${message}". A agência possui ${locations.length} sub-conta(s) ativa(s). Para respostas geradas por IA ao vivo (HubAgy gemini-helium-low / OpenRouter), ative a chave em Configurações → Motor de IA.`
            : locale === 'es'
              ? askBeforeChanges && mutatingHint
                ? `Modo seguro activo ("Preguntar antes de cambiar"). Analicé tu solicitud para ${focusLabel}: "${message}". Confirma para continuar.`
                : `Entendí tu solicitud sobre ${focusLabel}: "${message}". La agencia tiene ${locations.length} subcuenta(s). Configura HubAgy u OpenRouter en Configuración → Motor de IA para respuestas en vivo.`
              : askBeforeChanges && mutatingHint
                ? `Safe mode is ON ("Ask before changes"). I prepared a plan for ${focusLabel} based on: "${message}". Please confirm before executing.`
                : `I reviewed your request across ${focusLabel}: "${message}". Your agency currently manages ${locations.length} sub-account(s). Configure HubAgy (gemini-helium-low) or OpenRouter in Settings → AI Engine for live AI responses.`;
      }

      const finalThread = crmS12Store.appendAgencyAskAiMessage(agencyId, threadId, {
        role: 'assistant',
        text: replyText,
        provider: llmRes.provider,
        model: llmRes.model,
        liveApiUsed: llmRes.liveApiUsed,
        requiresConfirmation: askBeforeChanges && mutatingHint,
      });

      auditS12(req, start, 'AGENCY_ASK_AI_CHAT', req.originalUrl, {
        threadId,
        provider: llmRes.provider,
        model: llmRes.model,
        liveApiUsed: llmRes.liveApiUsed,
      });

      res.json({
        thread: finalThread,
        aiMeta: {
          provider: llmRes.provider,
          model: llmRes.model,
          liveApiUsed: llmRes.liveApiUsed,
          latencyMs: llmRes.latencyMs,
          conversationId: llmRes.conversationId || finalThread?.hubagyConversationId,
          mode: requestedMode,
        },
      });
    }
  );

  return router;
}
