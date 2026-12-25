import { Request, RequestHandler, Response, Router } from 'express';
import {
  CHAT_WIDGET_MODES,
  ChatWidgetMode,
  CrmSiteAsset,
  Locale,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { crmS10Store, isSafeTargetUrl, toPublicProspectAuditDto } from '../db/crm-s10-store';
import { dbRepo } from '../db/repository';
import {
  CrmAuthenticatedRequest,
  isSiteOwnedByLocation,
  requireLocationAccess,
  resolveAllowedParentOrigin,
} from '../security/crm-rbac';
import { isSafeLogoUrl } from '../security/ssrf-guard';
import {
  createPublicRouteRateLimitMiddleware,
  createResourceRateLimitMiddleware,
} from '../security/rate-limit-layers';
import { turboStaticBridge } from '../services/turbo-static-bridge';
import { asyncHandler } from '../utils/async-handler';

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
    agencyId: req.crmAgency?.id ?? req.crmLocation?.agencyId ?? null,
    locationId: req.crmLocation?.id ?? null,
    metadata,
  });
}

export function createPublicS10Router(): Router {
  const router = Router();

  // Public QR code dynamic redirect + scan tracker
  router.get('/q/:shortCode', createPublicRouteRateLimitMiddleware('q'), (req: Request, res: Response) => {
    const qr = crmS10Store.recordQrScan(req.params.shortCode);
    if (!qr || !isSafeTargetUrl(qr.targetUrl, false)) {
      res.status(404).json({ error: 'QR code not found' });
      return;
    }
    res.redirect(302, qr.targetUrl);
  });

  // Public shareable prospecting audit report
  router.get('/audit/:shareSlug', createPublicRouteRateLimitMiddleware('audit'), (req: Request, res: Response) => {
    const audit = crmS10Store.getPublicAuditBySlug(req.params.shareSlug);
    if (!audit) {
      res.status(404).json({ error: 'Audit report not found' });
      return;
    }
    res.json({ audit: toPublicProspectAuditDto(audit) });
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
      res.json({
        posts: crmS10Store.listSocialPosts(req.crmLocation!.id),
        accounts: crmS10Store.listSocialAccounts(req.crmLocation!.id),
      });
    }
  );

  router.post(
    '/locations/:locationId/marketing/social',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const caption = String(req.body?.caption || '').trim();
      if (!caption) {
        res.status(400).json({ error: 'caption is required' });
        return;
      }
      const post = crmS10Store.createSocialPost(req.crmLocation!.id, {
        ...req.body,
        caption,
      });
      auditS10(req, start, 'MARKETING_SOCIAL_POST_CREATED', req.originalUrl, { postId: post.id });
      res.status(201).json({ post });
    }
  );

  router.post(
    '/locations/:locationId/marketing/social/bulk',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      const result = crmS10Store.importSocialPostsBulk(req.crmLocation!.id, rows);
      auditS10(req, start, 'MARKETING_SOCIAL_BULK_IMPORTED', req.originalUrl, {
        created: result.created.length,
        skipped: result.skipped,
      });
      res.status(201).json(result);
    }
  );

  router.get(
    '/locations/:locationId/marketing/social/accounts',
    requireLocationAccess('marketing', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ accounts: crmS10Store.listSocialAccounts(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketing/social/accounts',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const handle = String(req.body?.handle || '').trim();
      const platform = req.body?.platform;
      if (!handle) {
        res.status(400).json({ error: 'handle is required' });
        return;
      }
      const account = crmS10Store.createSocialAccount(req.crmLocation!.id, {
        platform,
        handle,
        displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
        status: req.body?.status,
      });
      auditS10(req, start, 'MARKETING_SOCIAL_ACCOUNT_CREATED', req.originalUrl, {
        accountId: account.id,
        platform: account.platform,
      });
      res.status(201).json({ account });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/social/accounts/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const account = crmS10Store.updateSocialAccount(req.crmLocation!.id, req.params.id, req.body || {});
      if (!account) {
        res.status(404).json({ error: 'Social account not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SOCIAL_ACCOUNT_UPDATED', req.originalUrl, {
        accountId: account.id,
        status: account.status,
      });
      res.json({ account });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/social/accounts/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteSocialAccount(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Social account not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SOCIAL_ACCOUNT_DELETED', req.originalUrl, { accountId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/social/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const post = crmS10Store.updateSocialPost(req.crmLocation!.id, req.params.id, req.body || {});
      if (!post) {
        res.status(404).json({ error: 'Social post not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SOCIAL_POST_UPDATED', req.originalUrl, {
        postId: post.id,
        status: post.status,
      });
      res.json({ post });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/social/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteSocialPost(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Social post not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SOCIAL_POST_DELETED', req.originalUrl, { postId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_EMAIL_CAMPAIGN_CREATED', req.originalUrl, { campaignId: campaign.id });
      res.status(201).json({ campaign });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/emails/campaigns/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const campaign = crmS10Store.updateEmailCampaign(req.crmLocation!.id, req.params.id, req.body || {});
      if (!campaign) {
        res.status(404).json({ error: 'Email campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_EMAIL_CAMPAIGN_UPDATED', req.originalUrl, { campaignId: campaign.id });
      res.json({ campaign });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/emails/campaigns/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteEmailCampaign(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Email campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_EMAIL_CAMPAIGN_DELETED', req.originalUrl, { campaignId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/marketing/emails/templates',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_EMAIL_TEMPLATE_CREATED', req.originalUrl, { templateId: template.id });
      res.status(201).json({ template });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/emails/templates/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const template = crmS10Store.updateEmailTemplate(req.crmLocation!.id, req.params.id, req.body || {});
      if (!template) {
        res.status(404).json({ error: 'Email template not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_EMAIL_TEMPLATE_UPDATED', req.originalUrl, { templateId: template.id });
      res.json({ template });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/emails/templates/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteEmailTemplate(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Email template not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_EMAIL_TEMPLATE_DELETED', req.originalUrl, { templateId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_SNIPPET_CREATED', req.originalUrl, { snippetId: snippet.id });
      res.status(201).json({ snippet });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/snippets/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const snippet = crmS10Store.updateSnippet(req.crmLocation!.id, req.params.id, req.body || {});
      if (!snippet) {
        res.status(404).json({ error: 'Snippet not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SNIPPET_UPDATED', req.originalUrl, { snippetId: snippet.id });
      res.json({ snippet });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/snippets/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteSnippet(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Snippet not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_SNIPPET_DELETED', req.originalUrl, { snippetId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_TIMER_CREATED', req.originalUrl, { timerId: timer.id });
      res.status(201).json({ timer });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/timers/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const timer = crmS10Store.updateTimer(req.crmLocation!.id, req.params.id, req.body || {});
      if (!timer) {
        res.status(404).json({ error: 'Timer not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_TIMER_UPDATED', req.originalUrl, { timerId: timer.id });
      res.json({ timer });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/timers/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteTimer(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Timer not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_TIMER_DELETED', req.originalUrl, { timerId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_TRIGGER_LINK_CREATED', req.originalUrl, { linkId: result.link!.id });
      res.status(201).json({ link: result.link });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/trigger-links/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS10Store.updateTriggerLink(req.crmLocation!.id, req.params.id, req.body || {});
      if (result.error === 'not_found') {
        res.status(404).json({ error: 'Trigger link not found' });
        return;
      }
      if (result.error === 'unsafe_url') {
        res.status(400).json({ error: 'Invalid URL protocol' });
        return;
      }
      auditS10(req, start, 'MARKETING_TRIGGER_LINK_UPDATED', req.originalUrl, { linkId: result.link!.id });
      res.json({ link: result.link });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/trigger-links/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteTriggerLink(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Trigger link not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_TRIGGER_LINK_DELETED', req.originalUrl, { linkId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_AFFILIATE_CAMPAIGN_CREATED', req.originalUrl, { campaignId: campaign.id });
      res.status(201).json({ campaign });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/affiliates/campaigns/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const campaign = crmS10Store.updateAffiliateCampaign(req.crmLocation!.id, req.params.id, req.body || {});
      if (!campaign) {
        res.status(404).json({ error: 'Affiliate campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_CAMPAIGN_UPDATED', req.originalUrl, { campaignId: campaign.id });
      res.json({ campaign });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/affiliates/campaigns/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteAffiliateCampaign(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Affiliate campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_CAMPAIGN_DELETED', req.originalUrl, { campaignId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/marketing/affiliates/members',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim();
      if (!name || !email) {
        res.status(400).json({ error: 'name and email are required' });
        return;
      }
      const affiliate = crmS10Store.createAffiliate(req.crmLocation!.id, {
        campaignId: typeof req.body?.campaignId === 'string' ? req.body.campaignId : undefined,
        name,
        email,
        referralCode: typeof req.body?.referralCode === 'string' ? req.body.referralCode : undefined,
      });
      auditS10(req, start, 'MARKETING_AFFILIATE_CREATED', req.originalUrl, { affiliateId: affiliate.id });
      res.status(201).json({ affiliate });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/affiliates/members/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const affiliate = crmS10Store.updateAffiliate(req.crmLocation!.id, req.params.id, req.body || {});
      if (!affiliate) {
        res.status(404).json({ error: 'Affiliate not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_UPDATED', req.originalUrl, { affiliateId: affiliate.id });
      res.json({ affiliate });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/affiliates/members/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteAffiliate(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Affiliate not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_DELETED', req.originalUrl, { affiliateId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/affiliates/payouts/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const payout = crmS10Store.updateAffiliatePayout(req.crmLocation!.id, req.params.id, req.body || {});
      if (!payout) {
        res.status(404).json({ error: 'Affiliate payout not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_PAYOUT_UPDATED', req.originalUrl, {
        payoutId: payout.id,
        status: payout.status,
      });
      res.json({ payout });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/affiliates/payouts/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteAffiliatePayout(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Affiliate payout not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AFFILIATE_PAYOUT_DELETED', req.originalUrl, { payoutId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.put(
    '/locations/:locationId/marketing/affiliates/settings',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const settings = crmS10Store.updateAffiliateSettings(req.crmLocation!.id, req.body || {});
      auditS10(req, start, 'MARKETING_AFFILIATE_SETTINGS_UPDATED', req.originalUrl, {});
      res.json({ settings });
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
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const body = req.body || {};
      if (
        (body.logoLightUrl !== undefined && !isSafeLogoUrl(body.logoLightUrl)) ||
        (body.logoDarkUrl !== undefined && !isSafeLogoUrl(body.logoDarkUrl)) ||
        (body.faviconUrl !== undefined && !isSafeLogoUrl(body.faviconUrl))
      ) {
        res.status(400).json({ error: 'Logo and favicon URLs must be safe http(s) URLs or root-relative paths' });
        return;
      }
      const syncRemote = body.syncTurboStatic !== false;
      const brandBoard = await crmS10Store.updateAndSyncBrandBoard(
        req.crmLocation!.id,
        body,
        syncRemote
      );
      auditS10(req, start, 'MARKETING_BRAND_BOARD_UPDATED', req.originalUrl, {
        turboStaticSynced: brandBoard.turboStaticSynced,
      });
      res.json({ brandBoard });
    })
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_AD_CAMPAIGN_CREATED', req.originalUrl, { campaignId: campaign.id });
      res.status(201).json({ campaign });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/ads/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const campaign = crmS10Store.updateAdCampaign(req.crmLocation!.id, req.params.id, req.body || {});
      if (!campaign) {
        res.status(404).json({ error: 'Ad campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AD_CAMPAIGN_UPDATED', req.originalUrl, { campaignId: campaign.id });
      res.json({ campaign });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/ads/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteAdCampaign(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Ad campaign not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_AD_CAMPAIGN_DELETED', req.originalUrl, { campaignId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'MARKETING_PROSPECT_AUDIT_CREATED', req.originalUrl, { auditId: audit.id });
      res.status(201).json({ audit });
    }
  );

  router.patch(
    '/locations/:locationId/marketing/prospecting/:id',
    requireLocationAccess('marketing', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const audit = crmS10Store.updateProspectAudit(req.crmLocation!.id, req.params.id, req.body || {});
      if (!audit) {
        res.status(404).json({ error: 'Prospect audit not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_PROSPECT_AUDIT_UPDATED', req.originalUrl, { auditId: audit.id });
      res.json({ audit });
    }
  );

  router.delete(
    '/locations/:locationId/marketing/prospecting/:id',
    requireLocationAccess('marketing', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteProspectAudit(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Prospect audit not found' });
        return;
      }
      auditS10(req, start, 'MARKETING_PROSPECT_AUDIT_DELETED', req.originalUrl, { auditId: req.params.id });
      res.json({ deleted: true });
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

  router.delete(
    '/locations/:locationId/sites/list/:siteId',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteSite(req.crmLocation!.id, req.params.siteId)) {
        res.status(404).json({ error: 'Site not found' });
        return;
      }
      auditS10(req, start, 'SITE_DELETED', req.originalUrl, { siteId: req.params.siteId });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/sites/list/:siteId/steps',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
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
      auditS10(req, start, 'SITE_STEP_ADDED', req.originalUrl, { siteId: site.id });
      res.status(201).json({ site });
    }
  );

  router.patch(
    '/locations/:locationId/sites/list/:siteId/steps/:stepId',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const site = crmS10Store.updateFunnelStep(
        req.crmLocation!.id,
        req.params.siteId,
        req.params.stepId,
        req.body || {}
      );
      if (!site) {
        res.status(404).json({ error: 'Funnel or step not found' });
        return;
      }
      auditS10(req, start, 'SITE_STEP_UPDATED', req.originalUrl, {
        siteId: site.id,
        stepId: req.params.stepId,
      });
      res.json({ site });
    }
  );

  router.delete(
    '/locations/:locationId/sites/list/:siteId/steps/:stepId',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const site = crmS10Store.deleteFunnelStep(
        req.crmLocation!.id,
        req.params.siteId,
        req.params.stepId
      );
      if (!site) {
        res.status(404).json({ error: 'Funnel or step not found' });
        return;
      }
      auditS10(req, start, 'SITE_STEP_DELETED', req.originalUrl, {
        siteId: site.id,
        stepId: req.params.stepId,
      });
      res.json({ site });
    }
  );

  router.get(
    '/locations/:locationId/sites/bridge-status',
    requireLocationAccess('sites', 'read'),
    asyncHandler<CrmAuthenticatedRequest>(async (_req, res: Response) => {
      const configured = turboStaticBridge.isConfigured();
      try {
        const health = await turboStaticBridge.healthCheck();
        res.json({ configured, connected: true, health });
      } catch (err) {
        res.json({
          configured,
          connected: false,
          error: err instanceof Error ? err.message : 'Turbo-Static unavailable',
        });
      }
    })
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
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const siteId = String(req.body?.siteId || '').trim();
      if (!siteId) {
        res.status(400).json({ error: 'siteId is required' });
        return;
      }
      // H-01: Prevent cross-tenant IDOR by verifying siteId belongs to this location
      const ownedSites = crmS10Store.listSites(loc.id);
      if (!isSiteOwnedByLocation(loc, siteId, ownedSites)) {
        res.status(403).json({ error: 'Cross-tenant site access is forbidden' });
        return;
      }
      const originCheck = resolveAllowedParentOrigin(req.body?.parentOrigin);
      if (originCheck.ok === false) {
        res.status(400).json({ error: originCheck.error });
        return;
      }
      const locale: Locale = normalizeCrmLocale(String(req.body?.locale || 'pt-BR'));
      const session = await crmS10Store.createEmbedSsoLaunch(loc.id, {
        siteId,
        userEmail: req.auth?.email,
        locale,
        targetView: typeof req.body?.targetView === 'string' ? req.body.targetView : 'funnel-step-editor',
        parentOrigin: originCheck.origin,
      });
      auditS10(req, start, 'TURBO_STATIC_SSO_LAUNCHED', req.originalUrl, {
        siteId,
        remoteSynced: session.remoteSynced,
      });
      res.json({ session });
    })
  );

  router.get(
    '/locations/:locationId/sites/templates',
    requireLocationAccess('sites', 'read'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      try {
        const remote = await turboStaticBridge.listTemplates({ type });
        res.json({ source: 'turbo_static', ...remote });
      } catch {
        const catalog = [
          { id: 'tpl_clinic_funnel', name: 'Dental Clinic Lead Funnel', type: 'funnel', category: 'Health' },
          { id: 'tpl_coaching_funnel', name: 'High-Ticket Coaching Funnel', type: 'funnel', category: 'Coaching' },
          { id: 'tpl_agency_site', name: 'Agency Growth Website', type: 'website', category: 'Agency' },
          { id: 'tpl_law_site', name: 'Law Firm Authority Site', type: 'website', category: 'Services' },
          { id: 'tpl_ecom_store', name: 'Minimalist Storefront', type: 'store', category: 'Ecommerce' },
          { id: 'tpl_webinar_jit', name: 'Evergreen Webinar Room', type: 'webinar', category: 'Events' },
          { id: 'tpl_lead_form', name: 'High-Converting Lead Form', type: 'form', category: 'Capture' },
          { id: 'tpl_qual_survey', name: 'Multi-Step Qualification Survey', type: 'survey', category: 'Capture' },
          { id: 'tpl_readiness_quiz', name: 'Scorecard Readiness Quiz', type: 'quiz', category: 'Capture' },
        ];
        res.json({
          source: 'fallback',
          templates: type ? catalog.filter((item) => item.type === type) : catalog,
        });
      }
    })
  );

  router.post(
    '/locations/:locationId/sites/templates/clone',
    requireLocationAccess('sites', 'write'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const templateId = String(req.body?.templateId || '').trim();
      const name = String(req.body?.name || '').trim();
      const kindRaw = String(req.body?.kind || 'funnel').trim();
      const validKinds = ['funnel', 'website', 'store', 'webinar', 'form', 'survey', 'quiz'];
      if (!templateId || !name || !validKinds.includes(kindRaw)) {
        res.status(400).json({ error: 'templateId, name and valid kind are required' });
        return;
      }
      const result = await crmS10Store.cloneTemplateToLocation(req.crmLocation!.id, {
        templateId,
        name,
        kind: kindRaw as 'funnel' | 'website' | 'store' | 'webinar' | 'form' | 'survey' | 'quiz',
      });
      auditS10(req, start, 'SITE_TEMPLATE_CLONED', req.originalUrl, {
        templateId,
        kind: kindRaw,
        remoteSynced: result.remoteSynced,
      });
      res.status(201).json(result);
    })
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
      const start = Date.now();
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
      auditS10(req, start, 'SITE_BLOG_CREATED', req.originalUrl, { blogId: post.id });
      res.status(201).json({ post });
    }
  );

  router.patch(
    '/locations/:locationId/sites/blogs/:id',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const post = crmS10Store.updateBlogPost(req.crmLocation!.id, req.params.id, req.body || {});
      if (!post) {
        res.status(404).json({ error: 'Blog post not found' });
        return;
      }
      auditS10(req, start, 'SITE_BLOG_UPDATED', req.originalUrl, { blogId: post.id, status: post.status });
      res.json({ post });
    }
  );

  router.delete(
    '/locations/:locationId/sites/blogs/:id',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteBlogPost(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Blog post not found' });
        return;
      }
      auditS10(req, start, 'SITE_BLOG_DELETED', req.originalUrl, { blogId: req.params.id });
      res.json({ deleted: true });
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
      const start = Date.now();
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
      auditS10(req, start, 'SITE_CAPTURE_CREATED', req.originalUrl, { kind, assetId: asset.id });
      res.status(201).json({ asset });
    }
  );

  router.patch(
    '/locations/:locationId/sites/captures/:kind/:id',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kind = req.params.kind;
      if (!['form', 'survey', 'quiz'].includes(kind)) {
        res.status(400).json({ error: 'Invalid capture kind' });
        return;
      }
      const asset = crmS10Store.updateCaptureAsset(
        req.crmLocation!.id,
        kind as 'form' | 'survey' | 'quiz',
        req.params.id,
        req.body || {}
      );
      if (!asset) {
        res.status(404).json({ error: 'Capture asset not found' });
        return;
      }
      auditS10(req, start, 'SITE_CAPTURE_UPDATED', req.originalUrl, { kind, assetId: asset.id });
      res.json({ asset });
    }
  );

  router.delete(
    '/locations/:locationId/sites/captures/:kind/:id',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const kind = req.params.kind;
      if (!['form', 'survey', 'quiz'].includes(kind)) {
        res.status(400).json({ error: 'Invalid capture kind' });
        return;
      }
      if (
        !crmS10Store.deleteCaptureAsset(
          req.crmLocation!.id,
          kind as 'form' | 'survey' | 'quiz',
          req.params.id
        )
      ) {
        res.status(404).json({ error: 'Capture asset not found' });
        return;
      }
      auditS10(req, start, 'SITE_CAPTURE_DELETED', req.originalUrl, { kind, assetId: req.params.id });
      res.json({ deleted: true });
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
      const body = req.body || {};
      const mode = body.mode as ChatWidgetMode | undefined;
      if (mode !== undefined && !CHAT_WIDGET_MODES.includes(mode)) {
        res.status(400).json({ error: 'Invalid chat widget mode' });
        return;
      }
      if (body.brandColor !== undefined && (typeof body.brandColor !== 'string' || !/^#[0-9a-fA-F]{3,6}$/.test(body.brandColor.trim()))) {
        res.status(400).json({ error: 'Invalid brandColor (expected #RGB or #RRGGBB hex)' });
        return;
      }
      if (body.position !== undefined && body.position !== 'bottom_left' && body.position !== 'bottom_right') {
        res.status(400).json({ error: 'Invalid chat widget position (expected bottom_left or bottom_right)' });
        return;
      }
      const widget = crmS10Store.updateChatWidget(req.crmLocation!.id, {
        ...(mode !== undefined ? { mode } : {}),
        ...(typeof body.brandColor === 'string' ? { brandColor: body.brandColor.trim() } : {}),
        ...(body.position === 'bottom_left' || body.position === 'bottom_right'
          ? { position: body.position }
          : {}),
        ...(typeof body.greetingMessage === 'string' ? { greetingMessage: body.greetingMessage } : {}),
        ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
      });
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
      const start = Date.now();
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
      auditS10(req, start, 'SITE_QR_CREATED', req.originalUrl, { qrId: resQr.qr!.id });
      res.status(201).json({ qrCode: resQr.qr });
    }
  );

  router.patch(
    '/locations/:locationId/sites/qr-codes/:id',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const resQr = crmS10Store.updateQrCode(req.crmLocation!.id, req.params.id, req.body || {});
      if (resQr.error === 'not_found') {
        res.status(404).json({ error: 'QR code not found' });
        return;
      }
      if (resQr.error === 'unsafe_url') {
        res.status(400).json({ error: 'Invalid target URL' });
        return;
      }
      auditS10(req, start, 'SITE_QR_UPDATED', req.originalUrl, { qrId: resQr.qr!.id });
      res.json({ qrCode: resQr.qr });
    }
  );

  router.delete(
    '/locations/:locationId/sites/qr-codes/:id',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteQrCode(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'QR code not found' });
        return;
      }
      auditS10(req, start, 'SITE_QR_DELETED', req.originalUrl, { qrId: req.params.id });
      res.json({ deleted: true });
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
    createResourceRateLimitMiddleware('export'),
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

  router.patch(
    '/locations/:locationId/sites/settings/domains/:domainId',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const domain = crmS10Store.updateDomain(req.crmLocation!.id, req.params.domainId, req.body || {});
      if (!domain) {
        res.status(404).json({ error: 'Domain not found' });
        return;
      }
      auditS10(req, start, 'SITE_DOMAIN_UPDATED', req.originalUrl, { hostname: domain.hostname });
      res.json({ domain });
    }
  );

  router.delete(
    '/locations/:locationId/sites/settings/domains/:domainId',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteDomain(req.crmLocation!.id, req.params.domainId)) {
        res.status(404).json({ error: 'Domain not found' });
        return;
      }
      auditS10(req, start, 'SITE_DOMAIN_DELETED', req.originalUrl, { domainId: req.params.domainId });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/sites/settings/redirects',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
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
      auditS10(req, start, 'SITE_REDIRECT_CREATED', req.originalUrl, { redirectId: result.redirect!.id });
      res.status(201).json({ redirect: result.redirect });
    }
  );

  router.patch(
    '/locations/:locationId/sites/settings/redirects/:redirectId',
    requireLocationAccess('sites', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS10Store.updateRedirect(req.crmLocation!.id, req.params.redirectId, req.body || {});
      if (result.error === 'not_found') {
        res.status(404).json({ error: 'Redirect not found' });
        return;
      }
      if (result.error === 'unsafe_url') {
        res.status(400).json({ error: 'Invalid redirect target URL' });
        return;
      }
      auditS10(req, start, 'SITE_REDIRECT_UPDATED', req.originalUrl, { redirectId: result.redirect!.id });
      res.json({ redirect: result.redirect });
    }
  );

  router.delete(
    '/locations/:locationId/sites/settings/redirects/:redirectId',
    requireLocationAccess('sites', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS10Store.deleteRedirect(req.crmLocation!.id, req.params.redirectId)) {
        res.status(404).json({ error: 'Redirect not found' });
        return;
      }
      auditS10(req, start, 'SITE_REDIRECT_DELETED', req.originalUrl, { redirectId: req.params.redirectId });
      res.json({ deleted: true });
    }
  );

  return router;
}
