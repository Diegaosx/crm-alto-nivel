import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import {
  ATTRIBUTION_EVENT_COLUMNS,
  COURSES_SUB_TABS,
  CRM_S11_TRANSLATIONS,
  MARKETPLACE_FILTER_GROUPS,
  MARKETPLACE_TABS,
  MEMBERSHIPS_TABS,
  REPORTING_TABS,
  REPUTATION_SETTINGS_SUB_TABS,
  REPUTATION_TABS,
  REPUTATION_WIDGET_LAYOUTS,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS11Store } from '../db/crm-s11-store';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { createCrmS11Router, createPublicS11Router } from '../routes/crm-s11';
import { signJwt, verifyJwt } from '../security/crypto-shield';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const requireAuth = (req: AuthedReq, res: ExpressResponse, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const claims = verifyJwt(authHeader.slice(7).trim(), env.JWT_SECRET);
    if (!claims) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    req.auth = claims;
    next();
  };

  app.use('/api/public', createPublicS11Router());
  app.use('/api/v1', createCrmS11Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

// Valid 1x1 PNG binary (magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('S11-MEMBERSHIPS-MEDIA-REP-MKT — Memberships, Media Storage, Reputation, Reporting & App Marketplace', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS11Store.resetForTest(true);
  });

  it('enforces exact contract counts and 100% i18n parity across pt-BR, es and en', () => {
    assert.equal(MEMBERSHIPS_TABS.length, 5);
    assert.equal(COURSES_SUB_TABS.length, 5);
    assert.equal(REPUTATION_TABS.length, 8);
    assert.equal(REPUTATION_SETTINGS_SUB_TABS.length, 9);
    assert.equal(REPUTATION_WIDGET_LAYOUTS.length, 5);
    assert.equal(REPORTING_TABS.length, 7);
    assert.equal(ATTRIBUTION_EVENT_COLUMNS.length, 11);
    assert.equal(MARKETPLACE_TABS.length, 7);
    assert.equal(MARKETPLACE_FILTER_GROUPS.length, 7);

    const ptSections = Object.keys(CRM_S11_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S11_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S11_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof (typeof CRM_S11_TRANSLATIONS)['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S11_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S11_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S11_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('covers all 5 S11 modules, magic-bytes upload guard, public verification, CSV export, PKCE OAuth and cross-tenant isolation', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({
        name: 'S11 Test Agency A',
        slug: 's11-test-agency-a',
        ownerUserId: 'usr-alpha',
      });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr-alpha',
        friendlyName: 'Location Alpha',
        timezone: 'UTC',
      });
      const agencyB = crmStore.createAgency({
        name: 'S11 Test Agency B',
        slug: 's11-test-agency-b',
        ownerUserId: 'usr-beta',
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr-beta',
        friendlyName: 'Location Beta',
        timezone: 'UTC',
      });

      const alphaToken = makeToken('usr-alpha', 'alpha@example.com', UserRole.CLIENT);
      const headers = {
        Authorization: `Bearer ${alphaToken}`,
        'Content-Type': 'application/json',
      };

      // Cross-tenant isolation check (Location Alpha member cannot access Location Beta)
      const crossRes = await fetch(`${baseUrl}/api/v1/locations/${locB.id}/memberships/portal`, {
        headers,
      });
      assert.equal(crossRes.status, 403);

      // 1. MEMBERSHIPS
      const portalRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/portal/magic-link`, {
        method: 'POST',
        headers,
      });
      assert.equal(portalRes.status, 200);
      const portalBody = (await portalRes.json()) as { magicLink: string };
      assert.ok(portalBody.magicLink.includes('?magic='));

      const courseRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/courses`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Growth Engineering 101', theme: 'neo' }),
      });
      assert.equal(courseRes.status, 201);

      const clearRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/courses/clear-samples`, {
        method: 'POST',
        headers,
      });
      assert.equal(clearRes.status, 200);

      const grpRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/communities`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Builders Club', privacy: 'private' }),
      });
      assert.equal(grpRes.status, 201);

      const credRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/credentials`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          kind: 'certificate',
          title: 'CRM Architect',
          recipientName: 'Maria Silva',
          recipientEmail: 'maria@example.com',
          courseTitle: 'Growth Engineering 101',
        }),
      });
      assert.equal(credRes.status, 201);
      const credBody = (await credRes.json()) as { credential: { verificationCode: string } };
      const verifyPub = await fetch(
        `${baseUrl}/api/public/verify/certificate/${credBody.credential.verificationCode}`
      );
      assert.equal(verifyPub.status, 200);
      const verifyJson = (await verifyPub.json()) as { valid: boolean };
      assert.equal(verifyJson.valid, true);

      const gokRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/gokollab`, {
        headers,
      });
      assert.equal(gokRes.status, 200);

      // 2. MEDIA STORAGE (magic-bytes guard)
      const folderRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/folders`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Campaign Assets' }),
      });
      assert.equal(folderRes.status, 201);

      const spoofRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/upload`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'evil.png',
          mimeType: 'image/png',
          contentBase64: Buffer.from('not a real png file').toString('base64'),
        }),
      });
      assert.equal(spoofRes.status, 400);

      const uploadRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/upload`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'logo.png',
          mimeType: 'image/png',
          contentBase64: VALID_PNG_BASE64,
        }),
      });
      assert.equal(uploadRes.status, 201);
      const uploaded = (await uploadRes.json()) as { asset: { id: string } };

      const trashRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/media-storage/${uploaded.asset.id}/trash`,
        { method: 'POST', headers }
      );
      assert.equal(trashRes.status, 200);

      const restoreRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/media-storage/${uploaded.asset.id}/restore`,
        { method: 'POST', headers }
      );
      assert.equal(restoreRes.status, 200);

      // 3. REPUTATION
      const ovRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/overview`, { headers });
      assert.equal(ovRes.status, 200);
      const ovJson = (await ovRes.json()) as { checklist: Array<{ key: string }> };
      assert.equal(ovJson.checklist.length, 6);

      const summaryRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/reviews/ai-summary`, {
        method: 'POST',
        headers,
      });
      assert.equal(summaryRes.status, 200);

      const vtRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/video-testimonials`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'ROI Case Study', submitterName: 'Lucas' }),
      });
      assert.equal(vtRes.status, 201);
      const vtJson = (await vtRes.json()) as { testimonial: { shareSlug: string } };
      const vtPub = await fetch(`${baseUrl}/api/public/video-testimonial/${vtJson.testimonial.shareSlug}`);
      assert.equal(vtPub.status, 200);

      const wgtRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/widgets`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Floating Proof', layout: 'floating_badge', minRating: 5 }),
      });
      assert.equal(wgtRes.status, 201);

      const starterRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/settings/starter-agents`,
        { method: 'POST', headers }
      );
      assert.equal(starterRes.status, 200);
      const starterJson = (await starterRes.json()) as { settings: { aiAgents: unknown[] } };
      assert.equal(starterJson.settings.aiAgents.length, 2);

      // 4. REPORTING
      const attrRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reporting/attribution?model=first`,
        { headers }
      );
      assert.equal(attrRes.status, 200);
      const attrJson = (await attrRes.json()) as { model: string; columns: string[] };
      assert.equal(attrJson.model, 'first');
      assert.equal(attrJson.columns.length, 11);

      const csvRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reporting/attribution/export.csv`,
        { headers }
      );
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes('Event type'));
      assert.ok(csvText.includes('UTM medium'));

      const callRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reporting/calls`, { headers });
      assert.equal(callRes.status, 200);
      const apptRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reporting/appointments`, { headers });
      assert.equal(apptRes.status, 200);

      // 5. APP MARKETPLACE (PKCE OAuth 2.0 + revoke)
      const appsRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/marketplace/apps`, { headers });
      assert.equal(appsRes.status, 200);
      const appsJson = (await appsRes.json()) as { apps: Array<{ id: string }> };
      assert.ok(appsJson.apps.length >= 1);

      const targetAppId = appsJson.apps[0].id;
      const installRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/marketplace/apps/${targetAppId}/install`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ resellMarkupPercent: 20 }),
        }
      );
      assert.equal(installRes.status, 201);
      const installJson = (await installRes.json()) as {
        installed: { appId: string; codeChallenge: string };
        pkce: { codeChallenge: string; codeVerifier?: string };
      };
      assert.ok(installJson.pkce.codeChallenge.length > 10);
      assert.equal(installJson.pkce.codeVerifier, undefined);

      const revokeRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/marketplace/apps/${targetAppId}`,
        { method: 'DELETE', headers }
      );
      assert.equal(revokeRes.status, 200);

      const tktRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/marketplace/tickets`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ appName: 'Sample App', subject: 'Webhook question' }),
      });
      assert.equal(tktRes.status, 201);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('QA-07: verifies full PATCH/DELETE CRUD, 404/cross-tenant isolation and audit logs across all S11 resources', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({
        name: 'QA07 S11 Agency A',
        slug: 'qa07-s11-a',
        ownerUserId: 'usr-qa07-a',
      });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr-qa07-a',
        friendlyName: 'QA07 Loc A',
        timezone: 'UTC',
      });
      const agencyB = crmStore.createAgency({
        name: 'QA07 S11 Agency B',
        slug: 'qa07-s11-b',
        ownerUserId: 'usr-qa07-b',
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr-qa07-b',
        friendlyName: 'QA07 Loc B',
        timezone: 'UTC',
      });

      const tokenA = makeToken('usr-qa07-a', 'qa07a@example.com', UserRole.CLIENT);
      const tokenB = makeToken('usr-qa07-b', 'qa07b@example.com', UserRole.CLIENT);
      const headersA = { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' };
      const headersB = { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' };

      // Courses CRUD
      const cCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/courses`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ title: 'Course V1', theme: 'neo' }),
      });
      const { course } = (await cCreate.json()) as { course: { id: string; title: string } };
      const cCross = await fetch(
        `${baseUrl}/api/v1/locations/${locB.id}/memberships/courses/${course.id}`,
        { method: 'PATCH', headers: headersB, body: JSON.stringify({ title: 'Hijack' }) }
      );
      assert.equal(cCross.status, 404);
      const cPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/memberships/courses/${course.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ title: 'Course V2', status: 'published' }) }
      );
      assert.equal(cPatch.status, 200);
      assert.equal(((await cPatch.json()) as { course: { title: string } }).course.title, 'Course V2');
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/courses/${course.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Communities CRUD
      const gCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/communities`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ name: 'Group V1', privacy: 'private' }),
      });
      const { group } = (await gCreate.json()) as { group: { id: string } };
      const gPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/memberships/communities/${group.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ name: 'Group V2', privacy: 'public' }) }
      );
      assert.equal(gPatch.status, 200);
      assert.equal(((await gPatch.json()) as { group: { name: string } }).group.name, 'Group V2');
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/communities/${group.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Credentials CRUD
      const crCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/credentials`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({
          kind: 'certificate',
          title: 'Cert V1',
          recipientName: 'Ana',
          recipientEmail: 'ana@example.com',
          courseTitle: 'Course V2',
        }),
      });
      const { credential } = (await crCreate.json()) as { credential: { id: string } };
      const crPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/memberships/credentials/${credential.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ title: 'Cert V2' }) }
      );
      assert.equal(crPatch.status, 200);
      assert.equal(((await crPatch.json()) as { credential: { title: string } }).credential.title, 'Cert V2');
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/memberships/credentials/${credential.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Media Folders + Asset PATCH (rename + move)
      const fCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/folders`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ name: 'Folder V1' }),
      });
      const { folder } = (await fCreate.json()) as { folder: { id: string } };
      const fPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/media-storage/folders/${folder.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ name: 'Folder V2' }) }
      );
      assert.equal(fPatch.status, 200);
      assert.equal(((await fPatch.json()) as { folder: { name: string } }).folder.name, 'Folder V2');

      const uCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/upload`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ name: 'asset-v1.png', mimeType: 'image/png', contentBase64: VALID_PNG_BASE64 }),
      });
      const { asset } = (await uCreate.json()) as { asset: { id: string } };
      const aPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/media-storage/${asset.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ name: 'asset-v2.png', folderId: folder.id }) }
      );
      assert.equal(aPatch.status, 200);
      const aPatched = (await aPatch.json()) as { asset: { name: string; folderId: string | null } };
      assert.equal(aPatched.asset.name, 'asset-v2.png');
      assert.equal(aPatched.asset.folderId, folder.id);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/media-storage/folders/${folder.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Reputation: requests, review reply PATCH/DELETE, video testimonials PATCH/DELETE, widgets PATCH/DELETE
      const rqCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/requests`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ contactName: 'Pedro', channel: 'whatsapp' }),
      });
      const { request } = (await rqCreate.json()) as { request: { id: string } };
      const rqPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/requests/${request.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ status: 'completed' }) }
      );
      assert.equal(rqPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/requests/${request.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      const reviewsRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/reviews`, { headers: headersA });
      const { reviews } = (await reviewsRes.json()) as { reviews: Array<{ id: string }> };
      assert.ok(reviews.length >= 1);
      const revPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/reviews/${reviews[0].id}/reply`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ replyText: 'Obrigado pela avaliação!' }) }
      );
      assert.equal(revPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/reviews/${reviews[0].id}/reply`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      const vtCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/video-testimonials`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ title: 'Case V1', submitterName: 'João' }),
      });
      const { testimonial } = (await vtCreate.json()) as { testimonial: { id: string } };
      const vtPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/video-testimonials/${testimonial.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ title: 'Case V2', status: 'approved' }) }
      );
      assert.equal(vtPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/video-testimonials/${testimonial.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      const wgCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/widgets`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ name: 'Widget V1', layout: 'grid', minRating: 4 }),
      });
      assert.equal(wgCreate.status, 201);
      const { widget } = (await wgCreate.json()) as { widget: { id: string } };
      const wgBad = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/widgets/${widget.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ layout: 'invalid_layout' }) }
      );
      assert.equal(wgBad.status, 400);
      const wgPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reputation/widgets/${widget.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ name: 'Widget V2', minRating: 5 }) }
      );
      assert.equal(wgPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reputation/widgets/${widget.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Reporting: custom reports PATCH/DELETE
      const rpCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reporting/custom-reports`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ name: 'Report V1', schedule: 'weekly' }),
      });
      const { report } = (await rpCreate.json()) as { report: { id: string } };
      const rpPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/reporting/custom-reports/${report.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ name: 'Report V2', schedule: 'monthly' }) }
      );
      assert.equal(rpPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/reporting/custom-reports/${report.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Marketplace: tickets PATCH/DELETE
      const tkCreate = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/marketplace/tickets`, {
        method: 'POST',
        headers: headersA,
        body: JSON.stringify({ appName: 'App X', subject: 'Issue V1' }),
      });
      const { ticket } = (await tkCreate.json()) as { ticket: { id: string } };
      const tkPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/marketplace/tickets/${ticket.id}`,
        { method: 'PATCH', headers: headersA, body: JSON.stringify({ subject: 'Issue V2', status: 'resolved' }) }
      );
      assert.equal(tkPatch.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/marketplace/tickets/${ticket.id}`, { method: 'DELETE', headers: headersA })).status,
        200
      );

      // Audit logs recorded for QA-07 mutations
      const auditActions = new Set(dbRepo.listAuditLogs({ limit: 100 }).map((l) => l.action));
      for (const expected of [
        'COURSE_UPDATED',
        'COURSE_DELETED',
        'COMMUNITY_UPDATED',
        'COMMUNITY_DELETED',
        'CREDENTIAL_UPDATED',
        'CREDENTIAL_DELETED',
        'MEDIA_FOLDER_UPDATED',
        'MEDIA_FOLDER_DELETED',
        'MEDIA_ASSET_UPDATED',
        'REVIEW_REQUEST_UPDATED',
        'REVIEW_REQUEST_DELETED',
        'REVIEW_REPLY_UPDATED',
        'REVIEW_REPLY_DELETED',
        'VIDEO_TESTIMONIAL_UPDATED',
        'VIDEO_TESTIMONIAL_DELETED',
        'REVIEW_WIDGET_UPDATED',
        'REVIEW_WIDGET_DELETED',
        'CUSTOM_REPORT_UPDATED',
        'CUSTOM_REPORT_DELETED',
        'MARKETPLACE_TICKET_UPDATED',
        'MARKETPLACE_TICKET_DELETED',
      ]) {
        assert.ok(auditActions.has(expected), `Missing audit log action: ${expected}`);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
