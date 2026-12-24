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
});
