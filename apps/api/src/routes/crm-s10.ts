import { Request, RequestHandler, Response, Router } from 'express';
import {
  CHAT_WIDGET_MODES,
  ChatWidgetMode,
  CrmSiteAsset,
  Locale,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { crmS10Store, isSafeTargetUrl } from '../db/crm-s10-store';
import { dbRepo } from '../db/repository';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import { turboStaticBridge } from '../services/turbo-static-bridge';

function auditS10(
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

export function createPublicS10Router(): Router {
  const router = Router();

  // Public QR code dynamic redirect + scan tracker
  router.get('/q/:shortCode', (req: Request, res: Response) => {
    const qr = crmS10Store.recordQrScan(req.params.shortCode);
    if (!qr || !isSafeTargetUrl(qr.targetUrl, false)) {
      res.status(404).json({ error: 'QR code not found' });
      return;
    }
    res.redirect(302, qr.targetUrl);
  });

  // Public shareable prospecting audit report
  router.get('/audit/:shareSlug', (req: Request, res: Response) => {
    const audit = crmS10Store.getPublicAuditBySlug(req.params.shareSlug);
    if (!audit) {
      res.status(404).json({ error: 'Audit report not found' });
      return;
    }
    res.json({ audit });
  });

  return router;
}

export function createCrmS10Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/marketing', requireAuth);
  router.use('/locations/:locationId/sites', requireAuth);

  // ==========================================================================
  // MARKETING (9 TABS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/marketing/social',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ posts: crmS10Store.listSocialPosts(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/social',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const caption = String(req.body?.caption || '').trim();
      if (!caption) {
        res.status(400).json({ error: 'caption is required' });
        return;
      }
      const post = crmS10Store.createSocialPost(req.crmLocation!.id, {
        ...req.body,
        caption,
      });
      res.status(201).json({ post });
    }
  );

  router.get(
    '/locations/:locationId/marketing/emails',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS10Store.getEmailOverview(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/marketing/emails/campaigns',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const subject = String(req.body?.subject || '').trim();
      if (!name || !subject) {
        res.status(400).json({ error: 'name and subject are required' });
        return;
      }
      const campaign = crmS10Store.createEmailCampaign(req.crmLocation!.id, {
        ...req.body,
        name,
        subject,
      });
      res.status(201).json({ campaign });
    }
  );

  router.post(
    '/locations/:locationId/marketing/emails/templates',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const template = crmS10Store.createEmailTemplate(req.crmLocation!.id, {
        name,
        subject: String(req.body?.subject || name),
        mode: req.body?.mode,
        bodyHtml: typeof req.body?.bodyHtml === 'string' ? req.body.bodyHtml : undefined,
      });
      res.status(201).json({ template });
    }
  );

  router.get(
    '/locations/:locationId/marketing/snippets',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ snippets: crmS10Store.listSnippets(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/snippets',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const body = String(req.body?.body || '').trim();
      if (!name || !body) {
        res.status(400).json({ error: 'name and body are required' });
        return;
      }
      const snippet = crmS10Store.createSnippet(req.crmLocation!.id, {
        name,
        body,
        folder: typeof req.body?.folder === 'string' ? req.body.folder : undefined,
        type: req.body?.type,
      });
      res.status(201).json({ snippet });
    }
  );

  router.get(
    '/locations/:locationId/marketing/timers',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ timers: crmS10Store.listTimers(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/timers',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const endDateOrDuration = String(req.body?.endDateOrDuration || '48h').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const timer = crmS10Store.createTimer(req.crmLocation!.id, {
        name,
        endDateOrDuration,
        type: req.body?.type,
        primaryColor: typeof req.body?.primaryColor === 'string' ? req.body.primaryColor : undefined,
        expiredAction: typeof req.body?.expiredAction === 'string' ? req.body.expiredAction : undefined,
      });
      res.status(201).json({ timer });
    }
  );

  router.get(
    '/locations/:locationId/marketing/trigger-links',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ links: crmS10Store.listTriggerLinks(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/trigger-links',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const targetUrl = String(req.body?.targetUrl || '').trim();
      if (!name || !targetUrl) {
        res.status(400).json({ error: 'name and targetUrl are required' });
        return;
      }
      const result = crmS10Store.createTriggerLink(req.crmLocation!.id, {
        name,
        targetUrl,
        folder: typeof req.body?.folder === 'string' ? req.body.folder : undefined,
      });
      if (result.error) {
        res.status(400).json({ error: 'Invalid URL protocol' });
        return;
      }
      res.status(201).json({ link: result.link });
    }
  );

  router.get(
    '/locations/:locationId/marketing/affiliates',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS10Store.getAffiliateOverview(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/marketing/affiliates/campaigns',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const funnelOrProduct = String(req.body?.funnelOrProduct || '').trim();
      if (!name || !funnelOrProduct) {
        res.status(400).json({ error: 'name and funnelOrProduct are required' });
        return;
      }
      const campaign = crmS10Store.createAffiliateCampaign(req.crmLocation!.id, {
        ...req.body,
        name,
        funnelOrProduct,
      });
      res.status(201).json({ campaign });
    }
  );

  router.get(
    '/locations/:locationId/marketing/brand-board',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ brandBoard: crmS10Store.getBrandBoard(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/marketing/brand-board',
    requireLocationAccess('marketing', 'write'),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const syncRemote = req.body?.syncTurboStatic !== false;
      const brandBoard = await crmS10Store.updateAndSyncBrandBoard(
        req.crmLocation!.id,
        req.body || {},
        syncRemote
      );
      auditS10(req, start, 'MARKETING_BRAND_BOARD_UPDATED', req.originalUrl, {
        turboStaticSynced: brandBoard.turboStaticSynced,
      });
      res.json({ brandBoard });
    }
  );

  router.get(
    '/locations/:locationId/marketing/ads',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ campaigns: crmS10Store.listAdCampaigns(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/ads',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const campaign = crmS10Store.createAdCampaign(req.crmLocation!.id, {
        platform: req.body?.platform === 'google' ? 'google' : 'meta',
        name,
        objective: req.body?.objective,
        dailyBudgetCents: req.body?.dailyBudgetCents,
      });
      res.status(201).json({ campaign });
    }
  );

  router.get(
    '/locations/:locationId/marketing/prospecting',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ audits: crmS10Store.listProspectAudits(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/prospecting',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const businessName = String(req.body?.businessName || '').trim();
      const website = String(req.body?.website || '').trim();
      const city = String(req.body?.city || '').trim();
      if (!businessName) {
        res.status(400).json({ error: 'businessName is required' });
        return;
      }
      const audit = crmS10Store.createProspectAudit(req.crmLocation!.id, {
        businessName,
        website: website || 'https://example.com',
        city: city || 'Remote',
      });
      res.status(201).json({ audit });
    }
  );

  // ==========================================================================
  // SITES (13 TABS + SETTINGS — TURBO-STATIC BACKED)
  // ==========================================================================
  router.get(
    '/locations/:locationId/sites/list',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
      const validKind =
        kind && ['funnel', 'website', 'store', 'webinar'].includes(kind)
          ? (kind as CrmSiteAsset['siteKind'])
          : undefined;
      res.json({ sites: crmS10Store.listSites(req.crmLocation!.id, validKind) });
    }
  );

  router.post(
    '/locations/:locationId/sites/list',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const siteKind = ['funnel', 'website', 'store', 'webinar'].includes(String(req.body?.siteKind))
        ? (String(req.body.siteKind) as CrmSiteAsset['siteKind'])
        : 'funnel';
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const site = crmS10Store.createSite(req.crmLocation!.id, {
        siteKind,
        name,
        folder: typeof req.body?.folder === 'string' ? req.body.folder : undefined,
        domain: typeof req.body?.domain === 'string' ? req.body.domain : undefined,
      });
      res.status(201).json({ site });
    }
  );

  router.patch(
    '/locations/:locationId/sites/list/:siteId',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const site = crmS10Store.updateSite(req.crmLocation!.id, req.params.siteId, req.body || {});
      if (!site) {
        res.status(404).json({ error: 'Site not found' });
        return;
      }
      auditS10(req, start, 'SITE_UPDATED', req.originalUrl, { siteId: site.id, status: site.status });
      res.json({ site });
    }
  );

  router.post(
    '/locations/:locationId/sites/list/:siteId/steps',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const stepPath = String(req.body?.path || '/step').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const site = crmS10Store.addFunnelStep(req.crmLocation!.id, req.params.siteId, {
        name,
        path: stepPath,
        kind: req.body?.kind,
      });
      if (!site) {
        res.status(404).json({ error: 'Funnel not found' });
        return;
      }
      res.status(201).json({ site });
    }
  );

  router.post(
    '/locations/:locationId/sites/list/:siteId/steps/:stepId/winner',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const variantId = String(req.body?.variantId || '').trim();
      const site = crmS10Store.declareWinningVariant(
        req.crmLocation!.id,
        req.params.siteId,
        req.params.stepId,
        variantId
      );
      if (!site) {
        res.status(404).json({ error: 'Funnel or step not found' });
        return;
      }
      res.json({ site });
    }
  );

  router.post(
    '/locations/:locationId/sites/sso',
    requireLocationAccess('sites', 'write'),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const siteId = String(req.body?.siteId || '').trim();
      if (!siteId) {
        res.status(400).json({ error: 'siteId is required' });
        return;
      }
      const locale: Locale = normalizeCrmLocale(String(req.body?.locale || 'pt-BR'));
      const session = await crmS10Store.createEmbedSsoLaunch(req.crmLocation!.id, {
        siteId,
        userEmail: req.auth?.email,
        locale,
        targetView: typeof req.body?.targetView === 'string' ? req.body.targetView : 'funnel-step-editor',
        parentOrigin: typeof req.body?.parentOrigin === 'string' ? req.body.parentOrigin : undefined,
      });
      auditS10(req, start, 'TURBO_STATIC_SSO_LAUNCHED', req.originalUrl, {
        siteId,
        remoteSynced: session.remoteSynced,
      });
      res.json({ session });
    }
  );

  router.get(
    '/locations/:locationId/sites/templates',
    requireLocationAccess('sites', 'read'),
    async (req: CrmAuthenticatedRequest, res: Response) => {
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      try {
        const remote = await turboStaticBridge.listTemplates({ type });
        res.json({ source: 'turbo_static', ...remote });
      } catch {
        res.json({
          source: 'fallback',
          templates: [
            { id: 'tpl_clinic_funnel', name: 'Dental Clinic Lead Funnel', type: 'funnel' },
            { id: 'tpl_agency_site', name: 'Agency Growth Website', type: 'website' },
            { id: 'tpl_ecom_store', name: 'Minimalist Storefront', type: 'store' },
          ],
        });
      }
    }
  );

  router.get(
    '/locations/:locationId/sites/analytics',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS10Store.getSiteAnalytics(req.crmLocation!.id));
    }
  );

  router.get(
    '/locations/:locationId/sites/blogs',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ posts: crmS10Store.listBlogPosts(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/sites/blogs',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      const post = crmS10Store.createBlogPost(req.crmLocation!.id, {
        title,
        category: req.body?.category,
        author: req.body?.author,
        excerpt: req.body?.excerpt,
      });
      res.status(201).json({ post });
    }
  );

  router.get(
    '/locations/:locationId/sites/wordpress',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ sites: crmS10Store.listWordpressSites(req.crmLocation!.id) });
    }
  );

  router.get(
    '/locations/:locationId/sites/client-portal',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ config: crmS10Store.getClientPortal(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/sites/client-portal',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const config = crmS10Store.updateClientPortal(req.crmLocation!.id, req.body || {});
      res.json({ config });
    }
  );

  router.get(
    '/locations/:locationId/sites/captures/:kind',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const kind = req.params.kind;
      if (!['form', 'survey', 'quiz'].includes(kind)) {
        res.status(400).json({ error: 'Invalid capture kind' });
        return;
      }
      res.json(crmS10Store.listCaptureAssets(req.crmLocation!.id, kind as 'form' | 'survey' | 'quiz'));
    }
  );

  router.post(
    '/locations/:locationId/sites/captures/:kind',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const kind = req.params.kind;
      const name = String(req.body?.name || '').trim();
      if (!['form', 'survey', 'quiz'].includes(kind) || !name) {
        res.status(400).json({ error: 'Valid kind and name required' });
        return;
      }
      const asset = crmS10Store.createCaptureAsset(
        req.crmLocation!.id,
        kind as 'form' | 'survey' | 'quiz',
        name
      );
      res.status(201).json({ asset });
    }
  );

  router.get(
    '/locations/:locationId/sites/chat-widget',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ widget: crmS10Store.getChatWidget(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/sites/chat-widget',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const mode = req.body?.mode as ChatWidgetMode | undefined;
      if (mode && !CHAT_WIDGET_MODES.includes(mode)) {
        res.status(400).json({ error: 'Invalid chat widget mode' });
        return;
      }
      const widget = crmS10Store.updateChatWidget(req.crmLocation!.id, req.body || {});
      res.json({ widget });
    }
  );

  router.get(
    '/locations/:locationId/sites/qr-codes',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ qrCodes: crmS10Store.listQrCodes(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/sites/qr-codes',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const targetUrl = String(req.body?.targetUrl || '').trim();
      if (!name || !targetUrl) {
        res.status(400).json({ error: 'name and targetUrl are required' });
        return;
      }
      const resQr = crmS10Store.createQrCode(req.crmLocation!.id, {
        ...req.body,
        name,
        targetUrl,
      });
      if (resQr.error) {
        res.status(400).json({ error: 'Invalid target URL' });
        return;
      }
      res.status(201).json({ qrCode: resQr.qr });
    }
  );

  router.post(
    '/locations/:locationId/sites/qr-codes/bulk',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      const result = crmS10Store.importQrCodesBulk(req.crmLocation!.id, rows);
      res.status(201).json(result);
    }
  );

  router.get(
    '/locations/:locationId/sites/qr-codes/export.csv',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="qr-codes.csv"');
      res.send(crmS10Store.exportQrCodesCsv(req.crmLocation!.id));
    }
  );

  router.get(
    '/locations/:locationId/sites/settings',
    requireLocationAccess('sites', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS10Store.getSiteSettings(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/sites/settings/domains',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const hostname = String(req.body?.hostname || '').trim();
      if (!hostname || !hostname.includes('.')) {
        res.status(400).json({ error: 'Valid hostname is required' });
        return;
      }
      const domain = crmS10Store.addDomain(req.crmLocation!.id, {
        hostname,
        recordType: req.body?.recordType,
        connectedAsset: req.body?.connectedAsset,
      });
      auditS10(req, start, 'SITE_DOMAIN_ADDED', req.originalUrl, { hostname: domain.hostname });
      res.status(201).json({ domain });
    }
  );

  router.post(
    '/locations/:locationId/sites/settings/domains/:domainId/verify',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const domain = crmS10Store.verifyDomain(req.crmLocation!.id, req.params.domainId);
      if (!domain) {
        res.status(404).json({ error: 'Domain not found' });
        return;
      }
      auditS10(req, start, 'SITE_DOMAIN_VERIFIED', req.originalUrl, { hostname: domain.hostname });
      res.json({ domain });
    }
  );

  router.post(
    '/locations/:locationId/sites/settings/redirects',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const sourcePath = String(req.body?.sourcePath || '').trim();
      const targetUrl = String(req.body?.targetUrl || '').trim();
      if (!sourcePath || !targetUrl) {
        res.status(400).json({ error: 'sourcePath and targetUrl are required' });
        return;
      }
      const result = crmS10Store.addRedirect(req.crmLocation!.id, {
        sourcePath,
        targetUrl,
        statusCode: req.body?.statusCode === 302 ? 302 : 301,
      });
      if (result.error) {
        res.status(400).json({ error: 'Invalid redirect target URL' });
        return;
      }
      res.status(201).json({ redirect: result.redirect });
    }
  );

  router.delete(
    '/locations/:locationId/sites/settings/redirects/:redirectId',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!crmS10Store.deleteRedirect(req.crmLocation!.id, req.params.redirectId)) {
        res.status(404).json({ error: 'Redirect not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  return router;
}
