import { Request, RequestHandler, Response, Router } from 'express';
import {
  REPUTATION_WIDGET_LAYOUTS,
  ReputationWidgetLayout,
} from '@kore-base/shared';
import {
  crmS11Store,
  toPublicCredentialDto,
  toPublicVideoTestimonialDto,
} from '../db/crm-s11-store';
import { dbRepo } from '../db/repository';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import { validateFileUpload } from '../security/crypto-shield';
import {
  createPublicRouteRateLimitMiddleware,
  createResourceRateLimitMiddleware,
} from '../security/rate-limit-layers';

function auditS11(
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

export function createPublicS11Router(): Router {
  const router = Router();

  // Public certificate authenticity verification
  router.get('/verify/certificate/:code', createPublicRouteRateLimitMiddleware('verify'), (req: Request, res: Response) => {
    const rec = crmS11Store.verifyCredentialPublic(req.params.code);
    if (!rec) {
      res.status(404).json({ valid: false, error: 'Certificate not found' });
      return;
    }
    res.json({ valid: true, credential: toPublicCredentialDto(rec) });
  });

  // Public video testimonial collection/embed metadata
  router.get('/video-testimonial/:slug', createPublicRouteRateLimitMiddleware('video-testimonial'), (req: Request, res: Response) => {
    const vt = crmS11Store.getPublicVideoTestimonial(req.params.slug);
    if (!vt) {
      res.status(404).json({ error: 'Video testimonial not found' });
      return;
    }
    res.json({ testimonial: toPublicVideoTestimonialDto(vt) });
  });

  return router;
}

export function createCrmS11Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/memberships', requireAuth);
  router.use('/locations/:locationId/media-storage', requireAuth);
  router.use('/locations/:locationId/reputation', requireAuth);
  router.use('/locations/:locationId/reporting', requireAuth);
  router.use('/locations/:locationId/marketplace', requireAuth);

  // ==========================================================================
  // 1. MEMBERSHIPS (5 TABS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/memberships/portal',
    requireLocationAccess('memberships', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ portal: crmS11Store.getPortal(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/memberships/portal',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const portal = crmS11Store.updatePortal(req.crmLocation!.id, req.body || {});
      res.json({ portal });
    }
  );

  router.post(
    '/locations/:locationId/memberships/portal/magic-link',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS11Store.generatePortalMagicLink(req.crmLocation!.id);
      auditS11(req, start, 'PORTAL_MAGIC_LINK_GENERATED', req.originalUrl);
      res.json(result);
    }
  );

  router.post(
    '/locations/:locationId/memberships/portal/invite',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const email = String(req.body?.email || '').trim();
      if (!email.includes('@')) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }
      res.json({ portal: crmS11Store.inviteToPortal(req.crmLocation!.id, email) });
    }
  );

  router.get(
    '/locations/:locationId/memberships/courses',
    requireLocationAccess('memberships', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.getCoursesOverview(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/memberships/courses',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      const course = crmS11Store.createCourse(req.crmLocation!.id, {
        title,
        theme: req.body?.theme,
      });
      res.status(201).json({ course });
    }
  );

  router.post(
    '/locations/:locationId/memberships/courses/clear-samples',
    requireLocationAccess('memberships', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.clearSampleCourses(req.crmLocation!.id));
    }
  );

  router.patch(
    '/locations/:locationId/memberships/courses/:id',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const course = crmS11Store.updateCourse(req.crmLocation!.id, req.params.id, req.body || {});
      if (!course) {
        res.status(404).json({ error: 'Course not found' });
        return;
      }
      auditS11(req, start, 'COURSE_UPDATED', req.originalUrl, { courseId: course.id });
      res.json({ course });
    }
  );

  router.delete(
    '/locations/:locationId/memberships/courses/:id',
    requireLocationAccess('memberships', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteCourse(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Course not found' });
        return;
      }
      auditS11(req, start, 'COURSE_DELETED', req.originalUrl, { courseId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/memberships/communities',
    requireLocationAccess('memberships', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ groups: crmS11Store.listCommunities(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/memberships/communities',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const group = crmS11Store.createCommunity(req.crmLocation!.id, {
        name,
        privacy: req.body?.privacy,
      });
      res.status(201).json({ group });
    }
  );

  router.patch(
    '/locations/:locationId/memberships/communities/:id',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const group = crmS11Store.updateCommunity(req.crmLocation!.id, req.params.id, req.body || {});
      if (!group) {
        res.status(404).json({ error: 'Community not found' });
        return;
      }
      auditS11(req, start, 'COMMUNITY_UPDATED', req.originalUrl, { groupId: group.id });
      res.json({ group });
    }
  );

  router.delete(
    '/locations/:locationId/memberships/communities/:id',
    requireLocationAccess('memberships', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteCommunity(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Community not found' });
        return;
      }
      auditS11(req, start, 'COMMUNITY_DELETED', req.originalUrl, { groupId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/memberships/credentials',
    requireLocationAccess('memberships', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ credentials: crmS11Store.listCredentials(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/memberships/credentials',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      const recipientName = String(req.body?.recipientName || '').trim();
      const recipientEmail = String(req.body?.recipientEmail || '').trim();
      const courseTitle = String(req.body?.courseTitle || '').trim();
      if (!title || !recipientName) {
        res.status(400).json({ error: 'title and recipientName are required' });
        return;
      }
      const credential = crmS11Store.issueCredential(req.crmLocation!.id, {
        kind: req.body?.kind === 'badge' ? 'badge' : 'certificate',
        title,
        recipientName,
        recipientEmail: recipientEmail || 'student@example.com',
        courseTitle: courseTitle || title,
      });
      res.status(201).json({ credential });
    }
  );

  router.patch(
    '/locations/:locationId/memberships/credentials/:id',
    requireLocationAccess('memberships', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const credential = crmS11Store.updateCredential(req.crmLocation!.id, req.params.id, req.body || {});
      if (!credential) {
        res.status(404).json({ error: 'Credential not found' });
        return;
      }
      auditS11(req, start, 'CREDENTIAL_UPDATED', req.originalUrl, { credentialId: credential.id });
      res.json({ credential });
    }
  );

  router.delete(
    '/locations/:locationId/memberships/credentials/:id',
    requireLocationAccess('memberships', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteCredential(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Credential not found' });
        return;
      }
      auditS11(req, start, 'CREDENTIAL_DELETED', req.originalUrl, { credentialId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/memberships/gokollab',
    requireLocationAccess('memberships', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ listings: crmS11Store.listGokollab(req.crmLocation!.id) });
    }
  );

  // ==========================================================================
  // 2. MEDIA STORAGE (R2/S3 + Magic Bytes Validation)
  // ==========================================================================
  router.get(
    '/locations/:locationId/media-storage',
    requireLocationAccess('media_storage', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const trashed = req.query.trashed === 'true';
      res.json(crmS11Store.getMediaOverview(req.crmLocation!.id, trashed));
    }
  );

  router.post(
    '/locations/:locationId/media-storage/folders',
    requireLocationAccess('media_storage', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const folder = crmS11Store.createMediaFolder(
        req.crmLocation!.id,
        name,
        typeof req.body?.parentId === 'string' ? req.body.parentId : null
      );
      res.status(201).json({ folder });
    }
  );

  router.patch(
    '/locations/:locationId/media-storage/folders/:id',
    requireLocationAccess('media_storage', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const folder = crmS11Store.updateMediaFolder(req.crmLocation!.id, req.params.id, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        parentId: req.body?.parentId !== undefined ? (req.body.parentId || null) : undefined,
      });
      if (!folder) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS11(req, start, 'MEDIA_FOLDER_UPDATED', req.originalUrl, { folderId: folder.id });
      res.json({ folder });
    }
  );

  router.delete(
    '/locations/:locationId/media-storage/folders/:id',
    requireLocationAccess('media_storage', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteMediaFolder(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Folder not found' });
        return;
      }
      auditS11(req, start, 'MEDIA_FOLDER_DELETED', req.originalUrl, { folderId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/media-storage/:assetId',
    requireLocationAccess('media_storage', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const asset = crmS11Store.updateMediaAsset(req.crmLocation!.id, req.params.assetId, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        folderId: req.body?.folderId !== undefined ? (req.body.folderId || null) : undefined,
      });
      if (!asset) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      auditS11(req, start, 'MEDIA_ASSET_UPDATED', req.originalUrl, { assetId: asset.id });
      res.json({ asset });
    }
  );

  router.post(
    '/locations/:locationId/media-storage/upload',
    requireLocationAccess('media_storage', 'write'),
    createResourceRateLimitMiddleware('upload'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();
      const contentBase64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
      if (!name || !contentBase64) {
        res.status(400).json({ error: 'name and contentBase64 are required' });
        return;
      }
      const buffer = Buffer.from(contentBase64, 'base64');
      const check = validateFileUpload(
        {
          filename: name,
          mimeType,
          sizeBytes: buffer.byteLength,
          magicBytesHex: buffer.subarray(0, 12).toString('hex'),
        },
        10 * 1024 * 1024
      );
      if (!check.valid) {
        res.status(400).json({ error: check.reason || 'File validation failed' });
        return;
      }
      const asset = crmS11Store.addMediaAsset(req.crmLocation!.id, {
        name: check.sanitizedFilename,
        mimeType,
        sizeBytes: buffer.byteLength,
        folderId: typeof req.body?.folderId === 'string' ? req.body.folderId : null,
      });
      auditS11(req, start, 'MEDIA_ASSET_UPLOADED', req.originalUrl, {
        assetId: asset.id,
        mimeType,
        sizeBytes: buffer.byteLength,
      });
      res.status(201).json({ asset });
    }
  );

  router.post(
    '/locations/:locationId/media-storage/:assetId/trash',
    requireLocationAccess('media_storage', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const asset = crmS11Store.setMediaTrashed(req.crmLocation!.id, req.params.assetId, true);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      res.json({ asset });
    }
  );

  router.post(
    '/locations/:locationId/media-storage/:assetId/restore',
    requireLocationAccess('media_storage', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const asset = crmS11Store.setMediaTrashed(req.crmLocation!.id, req.params.assetId, false);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      res.json({ asset });
    }
  );

  router.delete(
    '/locations/:locationId/media-storage/:assetId',
    requireLocationAccess('media_storage', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (!crmS11Store.deleteMediaPermanently(req.crmLocation!.id, req.params.assetId)) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // 3. REPUTATION (8 TABS + 9 SETTINGS SUB-TABS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/reputation/overview',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.getReputationOverview(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/reputation/checklist/:key/toggle',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ checklist: crmS11Store.toggleChecklistItem(req.crmLocation!.id, req.params.key) });
    }
  );

  router.get(
    '/locations/:locationId/reputation/requests',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ requests: crmS11Store.listReviewRequests(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/requests',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const contactName = String(req.body?.contactName || '').trim();
      if (!contactName) {
        res.status(400).json({ error: 'contactName is required' });
        return;
      }
      const channel =
        req.body?.channel === 'email' || req.body?.channel === 'whatsapp'
          ? req.body.channel
          : 'sms';
      const request = crmS11Store.createReviewRequest(req.crmLocation!.id, {
        contactName,
        contactEmail: req.body?.contactEmail,
        contactPhone: req.body?.contactPhone,
        channel,
      });
      res.status(201).json({ request });
    }
  );

  router.patch(
    '/locations/:locationId/reputation/requests/:id',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const request = crmS11Store.updateReviewRequest(req.crmLocation!.id, req.params.id, req.body || {});
      if (!request) {
        res.status(404).json({ error: 'Review request not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_REQUEST_UPDATED', req.originalUrl, { requestId: request.id });
      res.json({ request });
    }
  );

  router.delete(
    '/locations/:locationId/reputation/requests/:id',
    requireLocationAccess('reputation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteReviewRequest(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Review request not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_REQUEST_DELETED', req.originalUrl, { requestId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/reputation/reviews',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ reviews: crmS11Store.listReviews(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/reviews/ai-summary',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.generateReviewAiSummary(req.crmLocation!.id));
    }
  );

  router.post(
    '/locations/:locationId/reputation/reviews/:reviewId/reply',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const replyText = String(req.body?.replyText || '').trim();
      if (!replyText) {
        res.status(400).json({ error: 'replyText is required' });
        return;
      }
      const review = crmS11Store.replyToReview(req.crmLocation!.id, req.params.reviewId, replyText);
      if (!review) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      res.json({ review });
    }
  );

  router.patch(
    '/locations/:locationId/reputation/reviews/:reviewId/reply',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const replyText = String(req.body?.replyText || '').trim();
      if (!replyText) {
        res.status(400).json({ error: 'replyText is required' });
        return;
      }
      const review = crmS11Store.replyToReview(req.crmLocation!.id, req.params.reviewId, replyText);
      if (!review) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_REPLY_UPDATED', req.originalUrl, { reviewId: review.id });
      res.json({ review });
    }
  );

  router.delete(
    '/locations/:locationId/reputation/reviews/:reviewId/reply',
    requireLocationAccess('reputation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const review = crmS11Store.deleteReviewReply(req.crmLocation!.id, req.params.reviewId);
      if (!review) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_REPLY_DELETED', req.originalUrl, { reviewId: review.id });
      res.json({ review, deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/reputation/video-testimonials',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ testimonials: crmS11Store.listVideoTestimonials(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/video-testimonials',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      const submitterName = String(req.body?.submitterName || 'Customer').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      res.status(201).json({
        testimonial: crmS11Store.createVideoTestimonial(req.crmLocation!.id, { title, submitterName }),
      });
    }
  );

  router.patch(
    '/locations/:locationId/reputation/video-testimonials/:id',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const status = req.body?.status;
      if (status !== undefined && !['pending', 'approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Invalid status' });
        return;
      }
      const testimonial = crmS11Store.updateVideoTestimonialStatus(
        req.crmLocation!.id,
        req.params.id,
        status,
        {
          title: typeof req.body?.title === 'string' ? req.body.title : undefined,
          submitterName: typeof req.body?.submitterName === 'string' ? req.body.submitterName : undefined,
        }
      );
      if (!testimonial) {
        res.status(404).json({ error: 'Video testimonial not found' });
        return;
      }
      auditS11(req, start, 'VIDEO_TESTIMONIAL_UPDATED', req.originalUrl, { testimonialId: testimonial.id });
      res.json({ testimonial });
    }
  );

  router.delete(
    '/locations/:locationId/reputation/video-testimonials/:id',
    requireLocationAccess('reputation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteVideoTestimonial(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Video testimonial not found' });
        return;
      }
      auditS11(req, start, 'VIDEO_TESTIMONIAL_DELETED', req.originalUrl, { testimonialId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/reputation/widgets',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ widgets: crmS11Store.listReviewWidgets(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/widgets',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const layout = req.body?.layout as ReputationWidgetLayout;
      if (!name || !REPUTATION_WIDGET_LAYOUTS.includes(layout)) {
        res.status(400).json({ error: 'Valid name and layout are required' });
        return;
      }
      const widget = crmS11Store.createReviewWidget(req.crmLocation!.id, {
        name,
        layout,
        minRating: req.body?.minRating,
        accentColor: req.body?.accentColor,
      });
      res.status(201).json({ widget });
    }
  );

  router.patch(
    '/locations/:locationId/reputation/widgets/:id',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const layout = req.body?.layout as ReputationWidgetLayout | undefined;
      if (layout !== undefined && !REPUTATION_WIDGET_LAYOUTS.includes(layout)) {
        res.status(400).json({ error: 'Invalid layout' });
        return;
      }
      const widget = crmS11Store.updateReviewWidget(req.crmLocation!.id, req.params.id, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        layout,
        minRating: req.body?.minRating !== undefined ? Number(req.body.minRating) : undefined,
        accentColor: typeof req.body?.accentColor === 'string' ? req.body.accentColor : undefined,
      });
      if (!widget) {
        res.status(404).json({ error: 'Widget not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_WIDGET_UPDATED', req.originalUrl, { widgetId: widget.id });
      res.json({ widget });
    }
  );

  router.delete(
    '/locations/:locationId/reputation/widgets/:id',
    requireLocationAccess('reputation', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteReviewWidget(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Widget not found' });
        return;
      }
      auditS11(req, start, 'REVIEW_WIDGET_DELETED', req.originalUrl, { widgetId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/reputation/listings',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ listings: crmS11Store.listListings(req.crmLocation!.id) });
    }
  );

  router.get(
    '/locations/:locationId/reputation/gbp',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ checklist: crmS11Store.getGbpChecklist(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/gbp/:itemId/toggle',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ checklist: crmS11Store.toggleGbpItem(req.crmLocation!.id, req.params.itemId) });
    }
  );

  router.get(
    '/locations/:locationId/reputation/settings',
    requireLocationAccess('reputation', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS11Store.getReputationSettings(req.crmLocation!.id) });
    }
  );

  router.put(
    '/locations/:locationId/reputation/settings',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS11Store.updateReputationSettings(req.crmLocation!.id, req.body || {}) });
    }
  );

  router.post(
    '/locations/:locationId/reputation/settings/starter-agents',
    requireLocationAccess('reputation', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS11Store.createStarterReviewAgents(req.crmLocation!.id) });
    }
  );

  // ==========================================================================
  // 4. REPORTING (7 TABS)
  // ==========================================================================
  router.get(
    '/locations/:locationId/reporting/custom-reports',
    requireLocationAccess('reporting', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ reports: crmS11Store.listCustomReports(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/reporting/custom-reports',
    requireLocationAccess('reporting', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      res.status(201).json({
        report: crmS11Store.createCustomReport(req.crmLocation!.id, { name, schedule: req.body?.schedule }),
      });
    }
  );

  router.patch(
    '/locations/:locationId/reporting/custom-reports/:id',
    requireLocationAccess('reporting', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const report = crmS11Store.updateCustomReport(req.crmLocation!.id, req.params.id, req.body || {});
      if (!report) {
        res.status(404).json({ error: 'Report not found' });
        return;
      }
      auditS11(req, start, 'CUSTOM_REPORT_UPDATED', req.originalUrl, { reportId: report.id });
      res.json({ report });
    }
  );

  router.delete(
    '/locations/:locationId/reporting/custom-reports/:id',
    requireLocationAccess('reporting', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteCustomReport(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Report not found' });
        return;
      }
      auditS11(req, start, 'CUSTOM_REPORT_DELETED', req.originalUrl, { reportId: req.params.id });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/reporting/ads/:platform',
    requireLocationAccess('reporting', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const platform = req.params.platform === 'meta' ? 'meta' : 'google';
      res.json({ report: crmS11Store.getAdsReport(req.crmLocation!.id, platform) });
    }
  );

  router.get(
    '/locations/:locationId/reporting/attribution',
    requireLocationAccess('reporting', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const model = req.query.model === 'first' ? 'first' : 'last';
      res.json(crmS11Store.getAttributionReport(req.crmLocation!.id, model));
    }
  );

  router.get(
    '/locations/:locationId/reporting/attribution/export.csv',
    requireLocationAccess('reporting', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="attribution-events.csv"');
      res.send(crmS11Store.exportAttributionCsv(req.crmLocation!.id));
    }
  );

  router.get(
    '/locations/:locationId/reporting/calls',
    requireLocationAccess('reporting', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.getCallReport(req.crmLocation!.id));
    }
  );

  router.get(
    '/locations/:locationId/reporting/appointments',
    requireLocationAccess('reporting', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json(crmS11Store.getAppointmentReport(req.crmLocation!.id));
    }
  );

  // ==========================================================================
  // 5. APP MARKETPLACE (7 TABS + PKCE OAUTH 2.0)
  // ==========================================================================
  router.get(
    '/locations/:locationId/marketplace/apps',
    requireLocationAccess('app_marketplace', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const apps = crmS11Store.listMarketplaceApps({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        appType: typeof req.query.appType === 'string' ? req.query.appType : undefined,
        pricing: typeof req.query.pricing === 'string' ? req.query.pricing : undefined,
      });
      res.json({ apps });
    }
  );

  router.get(
    '/locations/:locationId/marketplace/installed',
    requireLocationAccess('app_marketplace', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ installed: crmS11Store.listInstalledApps(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketplace/apps/:appId/install',
    requireLocationAccess('app_marketplace', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const markup = Number(req.body?.resellMarkupPercent ?? 0);
      const result = crmS11Store.installMarketplaceApp(
        req.crmLocation!.id,
        req.params.appId,
        Number.isFinite(markup) ? markup : 0
      );
      if (result.error) {
        res.status(404).json({ error: 'App not found' });
        return;
      }
      auditS11(req, start, 'MARKETPLACE_APP_INSTALLED', req.originalUrl, {
        appId: req.params.appId,
      });
      res.status(201).json(result);
    }
  );

  router.delete(
    '/locations/:locationId/marketplace/apps/:appId',
    requireLocationAccess('app_marketplace', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.revokeMarketplaceApp(req.crmLocation!.id, req.params.appId)) {
        res.status(404).json({ error: 'Installed app not found' });
        return;
      }
      auditS11(req, start, 'MARKETPLACE_APP_REVOKED', req.originalUrl, {
        appId: req.params.appId,
      });
      res.json({ revoked: true });
    }
  );

  router.get(
    '/locations/:locationId/marketplace/tickets',
    requireLocationAccess('app_marketplace', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ tickets: crmS11Store.listMarketplaceTickets(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/marketplace/tickets',
    requireLocationAccess('app_marketplace', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const appName = String(req.body?.appName || '').trim();
      const subject = String(req.body?.subject || '').trim();
      if (!appName || !subject) {
        res.status(400).json({ error: 'appName and subject are required' });
        return;
      }
      res.status(201).json({
        ticket: crmS11Store.createMarketplaceTicket(req.crmLocation!.id, { appName, subject }),
      });
    }
  );

  router.patch(
    '/locations/:locationId/marketplace/tickets/:id',
    requireLocationAccess('app_marketplace', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ticket = crmS11Store.updateMarketplaceTicket(req.crmLocation!.id, req.params.id, req.body || {});
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      auditS11(req, start, 'MARKETPLACE_TICKET_UPDATED', req.originalUrl, { ticketId: ticket.id });
      res.json({ ticket });
    }
  );

  router.delete(
    '/locations/:locationId/marketplace/tickets/:id',
    requireLocationAccess('app_marketplace', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS11Store.deleteMarketplaceTicket(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      auditS11(req, start, 'MARKETPLACE_TICKET_DELETED', req.originalUrl, { ticketId: req.params.id });
      res.json({ deleted: true });
    }
  );

  return router;
}
